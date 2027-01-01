// Local stand-in for the Supabase platform, for end-to-end tests of Velox Connect.
//
// It speaks the parts of these APIs that the app's real supabase-js code uses:
//   /cp/rest/v1, /t/{ref}/rest/v1        PostgREST (tables, filters, upserts, RPC, counts)
//   /cp/auth/v1                          GoTrue (sign-up, password, refresh, user, logout, recovery + PKCE)
//   /t/{ref}/storage/v1, /cp/storage/v1  Storage (signed uploads, signed URLs, public objects, delete)
//   /v1/...                              Management API (projects, API keys, migrations, SQL)
//   /__mock/...                          test helpers (SQL as superuser, project state, fault injection, outbox)
//
// Every project is a real Postgres (PGlite) with a stub of Supabase's roles, auth and storage
// schemas, running the repository's real migrations. Requests run as anon / authenticated /
// service_role exactly like PostgREST does (SET LOCAL ROLE + request.jwt.claims), so grants and
// row level security are enforced by Postgres itself.

import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const REPO = process.argv[2];
if (!REPO) {
  console.error('usage: node e2e/mock-supabase.mjs <repository folder>   (e2e/run.sh starts it for you)');
  process.exit(1);
}

const PORT = Number(process.env.MOCK_PORT ?? 54321);
const BASE = `http://localhost:${PORT}`;
// Test-only keys come from e2e/run.sh, which makes them once per checkout; none are stored in the repository.
function requiredEnv(name) {
  if (!process.env[name]) {
    console.error(`${name} is not set. Start the stand-in with e2e/run.sh, which makes the test-only keys.`);
    process.exit(1);
  }
  return process.env[name];
}
const MGMT_TOKEN = requiredEnv('MOCK_MGMT_TOKEN');
const ORG_SLUG = process.env.MOCK_ORG_SLUG ?? 'velox-mock-org';
const BOOT_MS = Number(process.env.MOCK_PROJECT_BOOT_MS ?? 3000);
const JWT_TTL = Number(process.env.MOCK_JWT_TTL ?? 3600);
const CP_PUBLISHABLE = requiredEnv('MOCK_CP_ANON_KEY');
const CP_SECRET = requiredEnv('MOCK_CP_SERVICE_KEY');
const VALID_REGIONS = new Set(['ap-south-1', 'ap-southeast-1', 'us-east-1', 'eu-central-1', 'eu-west-2']);

const SUPABASE_STUB = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    encrypted_password text,
    raw_user_meta_data jsonb not null default '{}',
    email_confirmed_at timestamptz,
    last_sign_in_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    )::uuid
  $$;
  create function auth.role() returns text language sql stable as $$
    select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  $$;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant execute on function auth.role() to anon, authenticated, service_role;

  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean default false,
    file_size_limit bigint,
    allowed_mime_types text[],
    created_at timestamptz default now(),
    updated_at timestamptz default now()
  );
`;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, apikey, x-client-info, content-type, x-upsert, cache-control, prefer, accept, accept-profile, content-profile, range, x-supabase-api-version, x-metadata',
  'Access-Control-Expose-Headers': 'Content-Range, X-Supabase-Api-Version, Content-Location',
  'Access-Control-Max-Age': '600',
};

const uuid = () => crypto.randomUUID();
const now = () => Math.floor(Date.now() / 1000);
const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString('base64url');
const randomRef = () => Array.from({ length: 20 }, () => String.fromCharCode(97 + crypto.randomInt(26))).join('');

class HttpError extends Error {
  constructor(status, body, headers = {}) {
    super(typeof body === 'object' ? body.message ?? body.msg ?? 'error' : String(body));
    this.status = status;
    this.body = body;
    this.headers = headers;
  }
}

const pgrst = (status, code, message, details = null, hint = null) =>
  new HttpError(status, { code, details, hint, message });

function safeDecode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function send(res, status, body, headers = {}) {
  let payload = '';
  const outHeaders = { ...CORS, ...headers };
  if (Buffer.isBuffer(body)) payload = body;
  else if (typeof body === 'string') payload = body;
  else if (body !== undefined && body !== null) payload = JSON.stringify(body);
  if (payload !== '' && !Buffer.isBuffer(body) && !Object.keys(outHeaders).some((h) => h.toLowerCase() === 'content-type')) {
    outHeaders['Content-Type'] = 'application/json; charset=utf-8';
  }
  if (status === 204 || status === 304) payload = '';
  res.writeHead(status, outHeaders);
  res.end(payload);
}

function readBody(req) {
  if (req.bufferedBody !== undefined) return Promise.resolve(req.bufferedBody);
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req);
  if (!buf.length) return undefined;
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw new HttpError(400, { message: 'Invalid JSON body' });
  }
}

function ident(name) {
  if (typeof name !== 'string' || !/^[a-z_][a-z0-9_]*$/.test(name)) {
    throw pgrst(400, 'PGRST100', `"failed to parse identifier ${JSON.stringify(name)}"`);
  }
  return `"${name}"`;
}

function timingSafeEqualStr(a, b) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------
const projects = new Map();
const faults = [];
// Held requests: a matching request waits `ms` before it is handled (to test overlapping actions).
const delays = [];
const outbox = [];
let controlPlane = null;

function signJwt(project, payload, ttl) {
  const iat = now();
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ iat, exp: iat + ttl, ...payload })).toString('base64url');
  const sig = crypto.createHmac('sha256', project.jwtSecret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyJwt(project, token) {
  const parts = token.split('.');
  if (parts.length !== 3) return { error: 'malformed' };
  const expected = crypto.createHmac('sha256', project.jwtSecret).update(`${parts[0]}.${parts[1]}`).digest('base64url');
  if (!timingSafeEqualStr(expected, parts[2])) return { error: 'signature' };
  let claims;
  try {
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return { error: 'malformed' };
  }
  if (typeof claims.exp === 'number' && claims.exp < now()) return { error: 'expired' };
  return { claims };
}

async function createProject({ ref = randomRef(), name, kind, region = 'ap-south-1', keys = {} }) {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const project = {
    ref,
    name,
    kind,
    region,
    db,
    jwtSecret: crypto.randomBytes(32),
    status: kind === 'control' ? 'ACTIVE_HEALTHY' : 'COMING_UP',
    created_at: new Date().toISOString(),
    keys: [],
    migrations: [],
    objects: new Map(),
    uploadTokens: new Map(),
    downloadTokens: new Map(),
    refreshTokens: new Map(),
    sessions: new Set(),
    recoveries: new Map(),
    authCodes: new Map(),
    requests: 0,
  };
  const longLived = 10 * 365 * 86400;
  project.keys.push(
    { id: 'anon', name: 'anon', type: 'legacy', role: 'anon', api_key: signJwt(project, { iss: 'supabase', ref, role: 'anon' }, longLived) },
    {
      id: 'service_role',
      name: 'service_role',
      type: 'legacy',
      role: 'service_role',
      api_key: signJwt(project, { iss: 'supabase', ref, role: 'service_role' }, longLived),
    },
    { id: uuid(), name: 'default', type: 'publishable', role: 'anon', api_key: keys.publishable ?? `sb_publishable_${randomToken(18)}` },
    { id: uuid(), name: 'default', type: 'secret', role: 'service_role', api_key: keys.secret ?? `sb_secret_${randomToken(18)}` }
  );
  projects.set(ref, project);
  if (kind !== 'control') {
    setTimeout(() => {
      if (project.status === 'COMING_UP') project.status = 'ACTIVE_HEALTHY';
    }, BOOT_MS).unref();
  }
  return project;
}

function projectJson(project) {
  return {
    id: project.ref,
    ref: project.ref,
    organization_id: 'mockorganizationid0001',
    organization_slug: ORG_SLUG,
    name: project.name,
    region: project.region,
    created_at: project.created_at,
    status: project.status,
  };
}

// The API gateway: a valid project API key is required; the Authorization header
// (a user JWT, or an API key) decides the Postgres role.
function gatewayAuth(project, req) {
  const apikey = req.headers['apikey'];
  const keyEntry = project.keys.find((key) => key.api_key === apikey);
  if (!keyEntry) {
    throw new HttpError(401, { message: 'Invalid API key', hint: 'Double check your Supabase `anon` or `service_role` API key.' });
  }
  let role = keyEntry.role;
  let claims = { role };
  const authz = req.headers['authorization'];
  if (typeof authz === 'string' && authz.startsWith('Bearer ')) {
    const token = authz.slice(7).trim();
    const asKey = project.keys.find((key) => key.api_key === token);
    if (asKey) {
      role = asKey.role;
      claims = { role };
    } else {
      const verified = verifyJwt(project, token);
      if (verified.error === 'expired') throw pgrst(401, 'PGRST303', 'JWT expired');
      if (verified.error) throw pgrst(401, 'PGRST301', 'No suitable key or wrong key type');
      claims = verified.claims;
      role = claims.role ?? 'anon';
    }
  }
  if (!['anon', 'authenticated', 'service_role'].includes(role)) throw pgrst(401, 'PGRST301', `role "${role}" is not allowed`);
  return { role, claims };
}

function requireActive(project) {
  if (!project) throw new HttpError(404, { message: 'Project not found' });
  if (project.status !== 'ACTIVE_HEALTHY') throw new HttpError(503, { message: `Project is ${project.status}` });
}

// ---------------------------------------------------------------------------
// PostgREST
// ---------------------------------------------------------------------------
const RESERVED_PARAMS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function parsePrefer(header) {
  const prefer = {};
  for (const part of String(header ?? '').split(',')) {
    const [key, value] = part.trim().split('=');
    if (key) prefer[key] = value ?? true;
  }
  return prefer;
}

function parseList(operand) {
  const inner = operand.replace(/^\(/, '').replace(/\)$/, '');
  const values = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (ch === '"') quoted = !quoted;
    else if (ch === '\\' && quoted && i + 1 < inner.length) current += inner[++i];
    else if (ch === ',' && !quoted) {
      values.push(current);
      current = '';
    } else current += ch;
  }
  if (inner.length) values.push(current);
  return values;
}

function buildCondition(column, raw, params) {
  let negate = false;
  let value = raw;
  if (value.startsWith('not.')) {
    negate = true;
    value = value.slice(4);
  }
  const dot = value.indexOf('.');
  if (dot < 0) throw pgrst(400, 'PGRST100', `"failed to parse filter (${raw})"`);
  const op = value.slice(0, dot);
  const operand = value.slice(dot + 1);
  const p = (v) => {
    params.push(v);
    return `$${params.length}`;
  };
  const comparisons = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
  let sql;
  if (comparisons[op]) sql = `${column} ${comparisons[op]} ${p(operand)}`;
  else if (op === 'like' || op === 'ilike') sql = `${column}::text ${op} ${p(operand.replace(/\*/g, '%'))}`;
  else if (op === 'is') {
    const allowed = { null: 'null', true: 'true', false: 'false', unknown: 'unknown' };
    if (!allowed[operand]) throw pgrst(400, 'PGRST100', `"failed to parse filter (${raw})"`);
    sql = `${column} is ${allowed[operand]}`;
  } else if (op === 'in') {
    const values = parseList(operand);
    sql = values.length ? `${column} in (${values.map(p).join(', ')})` : 'false';
  } else {
    throw pgrst(400, 'PGRST100', `mock: unsupported filter operator "${op}"`);
  }
  return negate ? `not (${sql})` : sql;
}

function buildWhere(url, alias, params, skip = new Set()) {
  const clauses = [];
  for (const [key, raw] of url.searchParams) {
    if (RESERVED_PARAMS.has(key) || skip.has(key)) continue;
    if (key === 'or' || key === 'and' || key.startsWith('not.')) {
      throw pgrst(400, 'PGRST100', `mock: logical filter "${key}" is not supported`);
    }
    clauses.push(buildCondition(`${alias ? `${alias}.` : ''}${ident(key)}`, raw, params));
  }
  return clauses.length ? ` where ${clauses.join(' and ')}` : '';
}

function buildOrder(url, alias) {
  const order = url.searchParams.get('order');
  if (!order) return '';
  const terms = order.split(',').map((term) => {
    const [column, ...modifiers] = term.split('.');
    let direction = '';
    let nulls = '';
    for (const modifier of modifiers) {
      if (modifier === 'asc' || modifier === 'desc') direction = ` ${modifier}`;
      else if (modifier === 'nullsfirst') nulls = ' nulls first';
      else if (modifier === 'nullslast') nulls = ' nulls last';
      else throw pgrst(400, 'PGRST100', `"failed to parse order (${order})"`);
    }
    return `${alias ? `${alias}.` : ''}${ident(column)}${direction}${nulls}`;
  });
  return ` order by ${terms.join(', ')}`;
}

function buildRange(url) {
  let sql = '';
  const limit = url.searchParams.get('limit');
  const offset = url.searchParams.get('offset');
  if (limit !== null) {
    if (!/^\d+$/.test(limit)) throw pgrst(400, 'PGRST100', '"failed to parse limit"');
    sql += ` limit ${Number(limit)}`;
  }
  if (offset !== null) {
    if (!/^\d+$/.test(offset)) throw pgrst(400, 'PGRST100', '"failed to parse offset"');
    sql += ` offset ${Number(offset)}`;
  }
  return sql;
}

function buildSelect(raw) {
  if (!raw || raw === '*') return '*';
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      if (item === '*') return '*';
      if (item.includes('(') || item.includes('::') || item.includes('->')) {
        throw pgrst(400, 'PGRST100', `mock: select item "${item}" is not supported`);
      }
      const colon = item.indexOf(':');
      if (colon > 0) return `${ident(item.slice(colon + 1))} as ${ident(item.slice(0, colon))}`;
      return ident(item);
    })
    .join(', ');
}

const AGG = (inner) => `select coalesce(json_agg(_t), '[]'::json)::text as body from (${inner}) _t`;

function toPgParam(value, type) {
  if (value === null || value === undefined) return null;
  if (type.endsWith('[]')) {
    if (!Array.isArray(value)) return String(value);
    return `{${value
      .map((item) => (item === null ? 'NULL' : `"${String(item).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`))
      .join(',')}}`;
  }
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function postgresError(err, role) {
  const code = typeof err.code === 'string' ? err.code : 'XX000';
  let status = 400;
  if (code === '42501') status = role === 'anon' ? 401 : 403;
  else if (code === '23503' || code === '23505') status = 409;
  else if (code === '42883' || code === '42P01') status = 404;
  else if (code === 'P0001') status = 400;
  else if (code.startsWith('08') || code.startsWith('53')) status = 503;
  else if (code.startsWith('0L') || code.startsWith('0P') || code.startsWith('28')) status = 403;
  else if (code.startsWith('P0') || code.startsWith('XX') || code.startsWith('25') || code.startsWith('40')) status = 500;
  return new HttpError(status, { code, details: err.detail ?? null, hint: err.hint ?? null, message: err.message });
}

async function primaryKey(tx, table) {
  const { rows } = await tx.query(
    `select a.attname as name
       from pg_index i
       join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
      where i.indrelid = ('public.' || quote_ident($1))::regclass and i.indisprimary`,
    [table]
  );
  return rows.map((row) => ident(row.name));
}

async function handleRest(project, rest, req, res, url) {
  const auth = gatewayAuth(project, req);
  const prefer = parsePrefer(req.headers['prefer']);
  const wantsObject = String(req.headers['accept'] ?? '').includes('application/vnd.pgrst.object+json');
  const method = req.method;
  const payload = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method) ? await readJson(req) : undefined;
  const representation = prefer.return === 'representation';
  const isRpc = rest.startsWith('rpc/');
  const name = isRpc ? rest.slice(4) : rest;
  ident(name);

  let rows;
  let count = null;
  let status = 200;
  try {
    await project.db.transaction(async (tx) => {
      await tx.query(
        `select set_config('role', $1, true), set_config('request.jwt.claims', $2, true),
                set_config('request.jwt.claim.sub', $3, true), set_config('request.jwt.claim.role', $1, true)`,
        [auth.role, JSON.stringify(auth.claims), auth.claims.sub ?? '']
      );
      const table = `public.${ident(name)}`;
      const select = buildSelect(url.searchParams.get('select'));

      if (isRpc) {
        if (!['POST', 'GET', 'HEAD'].includes(method)) throw pgrst(405, 'PGRST101', 'Only GET and POST are allowed for functions');
        const args = method === 'POST' ? payload ?? {} : Object.fromEntries([...url.searchParams].filter(([key]) => !RESERVED_PARAMS.has(key)));
        const { rows: candidates } = await tx.query(
          `select p.proretset as retset, t.typtype as typtype,
                  coalesce(p.proargnames, '{}'::text[]) as argnames,
                  array(select format_type(a.x, null) from unnest(p.proargtypes) with ordinality a(x, i) order by a.i) as argtypes
             from pg_proc p
             join pg_namespace n on n.oid = p.pronamespace
             join pg_type t on t.oid = p.prorettype
            where n.nspname = 'public' and p.proname = $1`,
          [name]
        );
        const keys = Object.keys(args);
        const fn = candidates.find((candidate) => keys.every((key) => candidate.argnames.includes(key)));
        if (!fn) {
          throw pgrst(404, 'PGRST202', `Could not find the function public.${name}(${keys.join(', ')}) in the schema cache`);
        }
        const params = [];
        const callArgs = keys.map((key) => {
          const type = fn.argtypes[fn.argnames.indexOf(key)];
          params.push(toPgParam(args[key], type));
          return `${ident(key)} => $${params.length}::${type}`;
        });
        const call = `public.${ident(name)}(${callArgs.join(', ')})`;
        const skip = method === 'POST' ? new Set() : new Set(keys);
        let sql;
        if (fn.retset) {
          sql = AGG(`select ${select} from ${call} _f${buildWhere(url, '_f', params, skip)}${buildOrder(url, '_f')}${buildRange(url)}`);
        } else if (fn.typtype === 'c') {
          sql = `select coalesce(json_agg(_t) -> 0, 'null'::json)::text as body from (select ${select} from ${call} _f) _t`;
        } else {
          sql = `select coalesce(to_json(${call}), 'null'::json)::text as body`;
        }
        rows = JSON.parse((await tx.query(sql, params)).rows[0].body);
        if (wantsObject && Array.isArray(rows)) {
          if (rows.length !== 1) {
            throw pgrst(406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned', `The result contains ${rows.length} rows`);
          }
          rows = rows[0];
        }
        return;
      }

      if (method === 'GET' || method === 'HEAD') {
        const params = [];
        const where = buildWhere(url, null, params);
        if (method === 'GET') {
          rows = JSON.parse((await tx.query(AGG(`select ${select} from ${table}${where}${buildOrder(url)}${buildRange(url)}`), params)).rows[0].body);
        }
        if (prefer.count) {
          count = Number((await tx.query(`select count(*)::int as n from ${table}${where}`, params)).rows[0].n);
        }
      } else if (method === 'POST') {
        const input = Array.isArray(payload) ? payload : [payload];
        if (!input.length || !input.every((row) => row && typeof row === 'object' && !Array.isArray(row))) {
          throw pgrst(400, 'PGRST102', 'Empty or invalid json');
        }
        const columnsParam = url.searchParams.get('columns');
        const columns = columnsParam
          ? columnsParam.split(',').map((column) => column.trim().replace(/^"|"$/g, ''))
          : [...new Set(input.flatMap((row) => Object.keys(row)))];
        const columnList = columns.map(ident).join(', ');
        let conflict = '';
        if (prefer.resolution) {
          const target = url.searchParams.get('on_conflict')
            ? url.searchParams.get('on_conflict').split(',').map((column) => ident(column.trim()))
            : await primaryKey(tx, name);
          conflict =
            prefer.resolution === 'ignore-duplicates'
              ? ` on conflict (${target.join(', ')}) do nothing`
              : ` on conflict (${target.join(', ')}) do update set ${columns.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(', ')}`;
        }
        const sql =
          `with _src as (insert into ${table} (${columnList}) select ${columnList} from json_populate_recordset(null::${table}, $1::json)` +
          `${conflict} returning *) ${AGG(`select ${select} from _src`)}`;
        rows = JSON.parse((await tx.query(sql, [JSON.stringify(input)])).rows[0].body);
        status = 201;
      } else if (method === 'PATCH') {
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw pgrst(400, 'PGRST102', 'Empty or invalid json');
        const columns = Object.keys(payload);
        const params = [JSON.stringify(payload)];
        const where = buildWhere(url, '_u', params);
        if (!columns.length) {
          rows = [];
        } else {
          const sets = columns.map((column) => `${ident(column)} = _r.${ident(column)}`).join(', ');
          const sql =
            `with _src as (update ${table} as _u set ${sets} from (select * from json_populate_record(null::${table}, $1::json)) _r` +
            `${where} returning _u.*) ${AGG(`select ${select} from _src`)}`;
          rows = JSON.parse((await tx.query(sql, params)).rows[0].body);
        }
      } else if (method === 'DELETE') {
        const params = [];
        const where = buildWhere(url, '_u', params);
        rows = JSON.parse((await tx.query(`with _src as (delete from ${table} as _u${where} returning _u.*) ${AGG(`select ${select} from _src`)}`, params)).rows[0].body);
      } else {
        throw pgrst(405, 'PGRST117', `Unsupported HTTP method: ${method}`);
      }

      if (wantsObject && rows) {
        if (rows.length !== 1) {
          // PostgREST rolls the whole request back when a single object was required.
          throw pgrst(406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned', `The result contains ${rows.length} rows`);
        }
      }
    });
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if (err && typeof err.code === 'string') throw postgresError(err, auth.role);
    throw err;
  }

  const headers = {};
  if (!isRpc) {
    const length = Array.isArray(rows) ? rows.length : 0;
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const total = count === null ? '*' : String(count);
    headers['Content-Range'] = length ? `${offset}-${offset + length - 1}/${total}` : `*/${total}`;
  }
  if (method === 'HEAD') return send(res, 200, null, headers);
  if (isRpc || method === 'GET') {
    const value = wantsObject && Array.isArray(rows) ? rows[0] : rows;
    // Like PostgREST, a function that returns text answers with a JSON string ("claimed").
    return send(res, 200, typeof value === 'string' ? JSON.stringify(value) : value, headers);
  }
  if (!representation) return send(res, status === 201 ? 201 : 204, null, headers);
  return send(res, status, wantsObject ? rows[0] : rows, headers);
}

// ---------------------------------------------------------------------------
// GoTrue (control plane accounts)
// ---------------------------------------------------------------------------
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function checkPassword(password, stored) {
  if (!stored) return false;
  const [, salt, hash] = stored.split('$');
  const candidate = crypto.scryptSync(password, Buffer.from(salt, 'base64'), 32);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'base64'));
}

function authError(status, errorCode, msg) {
  return new HttpError(status, { code: status, error_code: errorCode, msg });
}

function userJson(user) {
  const iso = (value) => (value ? new Date(value).toISOString() : null);
  return {
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: iso(user.email_confirmed_at),
    phone: '',
    confirmed_at: iso(user.email_confirmed_at),
    last_sign_in_at: iso(user.last_sign_in_at),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { ...(user.raw_user_meta_data ?? {}), email: user.email, email_verified: Boolean(user.email_confirmed_at), sub: user.id },
    identities: [],
    created_at: iso(user.created_at),
    updated_at: iso(user.updated_at),
    is_anonymous: false,
  };
}

async function findUser(project, { id, email }) {
  const { rows } = id
    ? await project.db.query('select * from auth.users where id = $1', [id])
    : await project.db.query('select * from auth.users where lower(email) = lower($1)', [email]);
  return rows[0] ?? null;
}

async function issueSession(project, user, method = 'password', existingSessionId = null) {
  await project.db.query('update auth.users set last_sign_in_at = now() where id = $1', [user.id]);
  const fresh = await findUser(project, { id: user.id });
  const sessionId = existingSessionId ?? uuid();
  const refreshToken = randomToken(16);
  project.sessions.add(sessionId);
  project.refreshTokens.set(refreshToken, { userId: user.id, sessionId, revoked: false });
  const json = userJson(fresh);
  const accessToken = signJwt(
    project,
    {
      iss: `${BASE}/cp/auth/v1`,
      sub: user.id,
      aud: 'authenticated',
      email: user.email,
      phone: '',
      app_metadata: json.app_metadata,
      user_metadata: json.user_metadata,
      role: 'authenticated',
      aal: 'aal1',
      amr: [{ method, timestamp: now() }],
      session_id: sessionId,
      is_anonymous: false,
    },
    JWT_TTL
  );
  return { access_token: accessToken, token_type: 'bearer', expires_in: JWT_TTL, expires_at: now() + JWT_TTL, refresh_token: refreshToken, user: json };
}

async function bearerUser(project, req) {
  const authz = req.headers['authorization'];
  if (typeof authz !== 'string' || !authz.startsWith('Bearer ')) throw authError(401, 'no_authorization', 'This endpoint requires a Bearer token');
  const verified = verifyJwt(project, authz.slice(7).trim());
  if (verified.error) {
    throw authError(403, 'bad_jwt', `invalid JWT: unable to parse or verify signature, ${verified.error === 'expired' ? 'token is expired' : verified.error}`);
  }
  const { claims } = verified;
  if (!claims.session_id || !project.sessions.has(claims.session_id)) {
    throw authError(403, 'session_not_found', 'Session from session_id claim in JWT does not exist');
  }
  const user = await findUser(project, { id: claims.sub });
  if (!user) throw authError(403, 'user_not_found', 'User from sub claim in JWT does not exist');
  return { user, claims };
}

function pkceMatches(challenge, method, verifier) {
  if (!challenge) return false;
  if (String(method).toLowerCase() === 'plain') return challenge === verifier;
  return crypto.createHash('sha256').update(verifier).digest('base64url') === challenge;
}

async function handleAuth(project, rest, req, res, url) {
  // Links in emails are opened in a browser without an API key.
  if (req.method === 'GET' && rest === 'verify') {
    const recovery = project.recoveries.get(url.searchParams.get('token') ?? '');
    const redirectTo = url.searchParams.get('redirect_to') ?? recovery?.redirectTo ?? `${BASE}/`;
    if (!recovery || recovery.expires < Date.now()) {
      return send(res, 303, null, { Location: `${redirectTo}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired` });
    }
    project.recoveries.delete(url.searchParams.get('token'));
    const code = uuid();
    project.authCodes.set(code, { ...recovery, expires: Date.now() + 5 * 60_000 });
    return send(res, 303, null, { Location: `${redirectTo}${redirectTo.includes('?') ? '&' : '?'}code=${code}` });
  }

  // "Continue with Google" (browser navigation, no API key). With MOCK_GOOGLE=1 this stands in for
  // Google's account chooser and always signs in the same test Google account.
  if (req.method === 'GET' && rest === 'authorize') {
    const redirectTo = url.searchParams.get('redirect_to') ?? `${BASE}/`;
    if (url.searchParams.get('provider') !== 'google' || process.env.MOCK_GOOGLE !== '1') {
      return send(res, 400, { code: 400, error_code: 'validation_failed', msg: 'Unsupported provider: provider is not enabled' });
    }
    const email = (process.env.MOCK_GOOGLE_EMAIL ?? 'meera.google@nair.example').toLowerCase();
    let user = await findUser(project, { email });
    if (!user) {
      const { rows } = await project.db.query(
        `insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ($1, $2::jsonb, now()) returning *`,
        [email, JSON.stringify({ full_name: 'Meera Nair', name: 'Meera Nair', email_verified: true })]
      );
      user = rows[0];
    }
    const code = uuid();
    project.authCodes.set(code, {
      userId: user.id,
      type: 'oauth',
      codeChallenge: url.searchParams.get('code_challenge'),
      codeChallengeMethod: url.searchParams.get('code_challenge_method') ?? 's256',
      expires: Date.now() + 5 * 60_000,
    });
    return send(res, 303, null, { Location: `${redirectTo}${redirectTo.includes('?') ? '&' : '?'}code=${code}` });
  }

  gatewayAuth(project, req);
  const body = req.method === 'GET' ? undefined : (await readJson(req)) ?? {};

  if (req.method === 'GET' && (rest === 'health' || rest === 'settings')) {
    return send(res, 200, rest === 'health' ? { name: 'GoTrue', version: 'mock' } : { external: { email: true, google: process.env.MOCK_GOOGLE === '1' }, disable_signup: false, mailer_autoconfirm: true });
  }

  if (req.method === 'POST' && rest === 'signup') {
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw authError(400, 'validation_failed', 'Unable to validate email address: invalid format');
    if (password.length < 6) throw authError(422, 'weak_password', 'Password should be at least 6 characters.');
    if (await findUser(project, { email })) throw authError(422, 'user_already_exists', 'User already registered');
    const { rows } = await project.db.query(
      `insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at)
       values ($1, $2, $3::jsonb, now()) returning *`,
      [email, hashPassword(password), JSON.stringify(body.data ?? {})]
    );
    outbox.push({ to: email, kind: 'welcome', at: new Date().toISOString() });
    return send(res, 200, await issueSession(project, rows[0], 'password'));
  }

  if (req.method === 'POST' && rest === 'token') {
    const grant = url.searchParams.get('grant_type');
    if (grant === 'password') {
      const user = await findUser(project, { email: String(body.email ?? '') });
      if (!user || !checkPassword(String(body.password ?? ''), user.encrypted_password)) {
        throw authError(400, 'invalid_credentials', 'Invalid login credentials');
      }
      return send(res, 200, await issueSession(project, user, 'password'));
    }
    if (grant === 'refresh_token') {
      const entry = project.refreshTokens.get(String(body.refresh_token ?? ''));
      if (!entry || entry.revoked || !project.sessions.has(entry.sessionId)) {
        throw authError(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      }
      const user = await findUser(project, { id: entry.userId });
      // Same session, new tokens. Old refresh tokens stay usable until logout, which is
      // close enough to GoTrue's reuse window for parallel refreshes.
      return send(res, 200, await issueSession(project, user, 'password', entry.sessionId));
    }
    if (grant === 'pkce') {
      const entry = project.authCodes.get(String(body.auth_code ?? ''));
      if (!entry || entry.expires < Date.now() || !pkceMatches(entry.codeChallenge, entry.codeChallengeMethod, String(body.code_verifier ?? ''))) {
        throw authError(400, 'flow_state_not_found', 'invalid flow state, no valid flow state found');
      }
      project.authCodes.delete(String(body.auth_code));
      const user = await findUser(project, { id: entry.userId });
      return send(res, 200, await issueSession(project, user, entry.type === 'recovery' ? 'recovery' : 'otp'));
    }
    throw authError(400, 'unsupported_grant_type', `unsupported grant type ${grant}`);
  }

  if (req.method === 'GET' && rest === 'admin/users') {
    if (gatewayAuth(project, req).role !== 'service_role') throw authError(403, 'not_admin', 'Admin access required');
    const [page, perPage] = [Number(url.searchParams.get('page')) || 1, Number(url.searchParams.get('per_page')) || 50];
    const { rows } = await project.db.query('select * from auth.users order by created_at desc limit $1 offset $2', [perPage, (page - 1) * perPage]);
    return send(res, 200, { users: rows.map(userJson), aud: 'authenticated' });
  }

  if (req.method === 'GET' && rest.startsWith('admin/users/')) {
    if (gatewayAuth(project, req).role !== 'service_role') throw authError(403, 'not_admin', 'Admin access required');
    const user = await findUser(project, { id: rest.slice('admin/users/'.length) });
    if (!user) throw authError(404, 'user_not_found', 'User not found');
    return send(res, 200, userJson(user));
  }

  if (req.method === 'GET' && rest === 'user') {
    const { user } = await bearerUser(project, req);
    return send(res, 200, userJson(user));
  }

  if (req.method === 'PUT' && rest === 'user') {
    const { user } = await bearerUser(project, req);
    if (body.password !== undefined) {
      if (String(body.password).length < 6) throw authError(422, 'weak_password', 'Password should be at least 6 characters.');
      if (checkPassword(String(body.password), user.encrypted_password)) {
        throw authError(422, 'same_password', 'New password should be different from the old password.');
      }
      await project.db.query('update auth.users set encrypted_password = $2, updated_at = now() where id = $1', [user.id, hashPassword(String(body.password))]);
    }
    if (body.data) {
      await project.db.query(`update auth.users set raw_user_meta_data = raw_user_meta_data || $2::jsonb, updated_at = now() where id = $1`, [user.id, JSON.stringify(body.data)]);
    }
    return send(res, 200, userJson(await findUser(project, { id: user.id })));
  }

  if (req.method === 'POST' && rest === 'logout') {
    const { user, claims } = await bearerUser(project, req);
    const scope = url.searchParams.get('scope') ?? 'global';
    for (const [, entry] of project.refreshTokens) {
      if (entry.userId === user.id && (scope === 'global' || entry.sessionId === claims.session_id)) {
        entry.revoked = true;
        project.sessions.delete(entry.sessionId);
      }
    }
    project.sessions.delete(claims.session_id);
    return send(res, 204, null);
  }

  // verifyOtp({ type, token_hash }): an email link that carries {{ .TokenHash }} straight to the
  // site works in any browser, because it needs no PKCE verifier from the browser that asked.
  if (req.method === 'POST' && rest === 'verify') {
    const tokenHash = String(body.token_hash ?? '');
    const found = tokenHash ? [...project.recoveries].find(([, entry]) => entry.tokenHash === tokenHash) : undefined;
    if (!found || body.type !== 'recovery' || found[1].expires < Date.now()) {
      throw authError(403, 'otp_expired', 'Email link is invalid or has expired');
    }
    project.recoveries.delete(found[0]);
    const user = await findUser(project, { id: found[1].userId });
    return send(res, 200, await issueSession(project, user, 'recovery'));
  }

  // Emails the signed-in person, and only at their own address. Here the site uses it to confirm a card request.
  if (req.method === 'GET' && rest === 'reauthenticate') {
    const { user } = await bearerUser(project, req);
    outbox.push({ to: user.email, kind: 'reauthentication', at: new Date().toISOString() });
    return send(res, 200, {});
  }

  if (req.method === 'POST' && rest === 'recover') {
    const email = String(body.email ?? '').trim().toLowerCase();
    const user = await findUser(project, { email });
    if (user) {
      const token = randomToken(16);
      const redirectTo = url.searchParams.get('redirect_to') ?? `${BASE}/`;
      project.recoveries.set(token, {
        userId: user.id,
        type: 'recovery',
        // GoTrue's {{ .TokenHash }}: sha224 of email + token, hex.
        tokenHash: crypto.createHash('sha224').update(email + token).digest('hex'),
        redirectTo,
        codeChallenge: body.code_challenge ?? null,
        codeChallengeMethod: body.code_challenge_method ?? 's256',
        expires: Date.now() + 60 * 60_000,
      });
      const link = `${BASE}/cp/auth/v1/verify?token=${token}&type=recovery&redirect_to=${encodeURIComponent(redirectTo)}`;
      outbox.push({ to: email, kind: 'recovery', link, tokenHash: project.recoveries.get(token).tokenHash, at: new Date().toISOString() });
      console.log(`[mock-mail] password reset for ${email}: ${link}`);
    }
    return send(res, 200, {});
  }

  throw new HttpError(404, { code: 404, error_code: 'not_found', msg: `mock: auth route ${req.method} /${rest} is not implemented` });
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------
function storageError(status, statusCode, error, message) {
  return new HttpError(status, { statusCode: String(statusCode), error, message });
}

async function bucketRow(project, bucket) {
  const { rows } = await project.db.query('select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = $1', [bucket]);
  return rows[0] ?? null;
}

function mimeAllowed(allowed, type) {
  if (!allowed || !allowed.length) return true;
  return allowed.some((pattern) => pattern === type || (pattern.endsWith('/*') && type.startsWith(pattern.slice(0, -1))));
}

function objectPathFrom(raw) {
  return raw
    .split('/')
    .map((part) => decodeURIComponent(part))
    .join('/');
}

async function handleStorage(project, rest, req, res, url) {
  let match;

  if (req.method === 'GET' && (match = rest.match(/^object\/public\/([^/]+)\/(.+)$/))) {
    const [, bucket, raw] = match;
    const row = await bucketRow(project, bucket);
    const object = project.objects.get(`${bucket}/${objectPathFrom(raw)}`);
    if (!row || !row.public || !object) throw storageError(400, 404, 'not_found', 'Object not found');
    return send(res, 200, object.bytes, { 'Content-Type': object.contentType, 'Cache-Control': 'max-age=3600' });
  }

  if (req.method === 'GET' && (match = rest.match(/^object\/sign\/([^/]+)\/(.+)$/))) {
    const [, bucket, raw] = match;
    const key = `${bucket}/${objectPathFrom(raw)}`;
    const grant = project.downloadTokens.get(url.searchParams.get('token') ?? '');
    if (!grant || grant.key !== key || grant.expires < Date.now()) throw storageError(400, 400, 'InvalidJWT', 'jwt expired');
    const object = project.objects.get(key);
    if (!object) throw storageError(400, 404, 'not_found', 'Object not found');
    return send(res, 200, object.bytes, { 'Content-Type': object.contentType });
  }

  if (req.method === 'PUT' && (match = rest.match(/^object\/upload\/sign\/([^/]+)\/(.+)$/))) {
    const [, bucket, raw] = match;
    const objectPath = objectPathFrom(raw);
    const key = `${bucket}/${objectPath}`;
    const grant = project.uploadTokens.get(url.searchParams.get('token') ?? '');
    if (!grant || grant.key !== key || grant.expires < Date.now()) throw storageError(400, 403, 'Unauthorized', 'invalid signature');
    const body = await readBody(req);
    const contentTypeHeader = String(req.headers['content-type'] ?? '');
    let bytes = null;
    let contentType = 'application/octet-stream';
    if (contentTypeHeader.startsWith('multipart/form-data')) {
      const form = await new Request('http://mock.local/', { method: 'POST', headers: { 'content-type': contentTypeHeader }, body }).formData();
      for (const [, value] of form) {
        if (typeof value !== 'string') {
          bytes = Buffer.from(await value.arrayBuffer());
          contentType = value.type || 'application/octet-stream';
        }
      }
    } else {
      bytes = body;
      contentType = contentTypeHeader || contentType;
    }
    if (!bytes) throw storageError(400, 400, 'InvalidRequest', 'No file was sent');
    const row = await bucketRow(project, bucket);
    if (!row) throw storageError(400, 404, 'Bucket not found', 'Bucket not found');
    if (row.file_size_limit && bytes.length > Number(row.file_size_limit)) {
      throw storageError(400, 413, 'Payload too large', 'The object exceeded the maximum allowed size');
    }
    if (!mimeAllowed(row.allowed_mime_types, contentType)) {
      throw storageError(400, 415, 'invalid_mime_type', `mime type ${contentType} is not supported`);
    }
    if (project.objects.has(key) && !grant.upsert && req.headers['x-upsert'] !== 'true') {
      throw storageError(400, 409, 'Duplicate', 'The resource already exists');
    }
    project.objects.set(key, { bytes, contentType, created_at: new Date().toISOString(), id: uuid() });
    return send(res, 200, { Key: key, Id: project.objects.get(key).id });
  }

  const auth = gatewayAuth(project, req);
  const serviceOnly = () => {
    // The customer databases have no storage policies: only the server's secret key may act.
    if (auth.role !== 'service_role') throw storageError(400, 403, 'Unauthorized', 'new row violates row-level security policy');
  };

  if (req.method === 'POST' && (match = rest.match(/^object\/upload\/sign\/([^/]+)\/(.+)$/))) {
    serviceOnly();
    const [, bucket, raw] = match;
    if (!(await bucketRow(project, bucket))) throw storageError(400, 404, 'Bucket not found', 'Bucket not found');
    const objectPath = objectPathFrom(raw);
    const token = randomToken(24);
    project.uploadTokens.set(token, { key: `${bucket}/${objectPath}`, expires: Date.now() + 2 * 3600_000, upsert: req.headers['x-upsert'] === 'true' });
    await readBody(req);
    return send(res, 200, { url: `/object/upload/sign/${bucket}/${raw}?token=${token}` });
  }

  if (req.method === 'POST' && (match = rest.match(/^object\/sign\/([^/]+)\/(.+)$/))) {
    serviceOnly();
    const [, bucket, raw] = match;
    const key = `${bucket}/${objectPathFrom(raw)}`;
    const body = (await readJson(req)) ?? {};
    if (!project.objects.has(key)) throw storageError(400, 404, 'not_found', 'Object not found');
    const token = randomToken(24);
    project.downloadTokens.set(token, { key, expires: Date.now() + Number(body.expiresIn ?? 60) * 1000 });
    return send(res, 200, { signedURL: `/object/sign/${bucket}/${raw}?token=${token}` });
  }

  if (req.method === 'DELETE' && (match = rest.match(/^object\/([^/]+)$/))) {
    serviceOnly();
    const [, bucket] = match;
    const body = (await readJson(req)) ?? {};
    const removed = [];
    for (const prefix of body.prefixes ?? []) {
      const objectPath = typeof prefix === 'string' ? prefix : prefix?.path;
      const key = `${bucket}/${objectPath}`;
      const object = project.objects.get(key);
      if (object) {
        project.objects.delete(key);
        removed.push({ name: objectPath, bucket_id: bucket, id: object.id, created_at: object.created_at, metadata: { size: object.bytes.length, mimetype: object.contentType } });
      }
    }
    return send(res, 200, removed);
  }

  throw storageError(404, 404, 'not_found', `mock: storage route ${req.method} /${rest} is not implemented`);
}

// ---------------------------------------------------------------------------
// Management API
// ---------------------------------------------------------------------------
function migrationVersion() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}${String(d.getUTCMilliseconds()).padStart(3, '0')}`;
}

function tenantProject(ref) {
  const project = projects.get(ref);
  // 'customer' projects live in someone else's Supabase account: the owner's token cannot see them.
  if (!project || project.kind === 'control' || project.kind === 'customer') throw new HttpError(404, { message: 'Project not found' });
  return project;
}

function keyJson(key, reveal) {
  const masked = key.type === 'secret' || key.role === 'service_role' ? `${key.api_key.slice(0, 14)}••••••••••••` : key.api_key;
  return { id: key.id, name: key.name, type: key.type, api_key: reveal ? key.api_key : masked, description: key.description ?? null };
}

async function routeManagement(req, url) {
  const p = url.pathname;
  let match;

  if (req.method === 'POST' && p === '/v1/projects') {
    const body = (await readJson(req)) ?? {};
    if (!body.name || typeof body.name !== 'string') return [400, { message: 'name is required' }];
    if (body.organization_slug !== ORG_SLUG) return [404, { message: 'Organization not found' }];
    if (!body.db_pass || String(body.db_pass).length < 12) return [400, { message: 'db_pass must be a strong password' }];
    if (body.region && body.region_selection) return [400, { message: 'Only one of region or region_selection may be specified' }];
    const region = body.region_selection?.code ?? body.region;
    if (body.region_selection && body.region_selection.type !== 'specific') return [400, { message: 'region_selection.type must be specific' }];
    if (!VALID_REGIONS.has(region)) return [400, { message: `Invalid region ${region}` }];
    const project = await createProject({ name: body.name, kind: 'tenant', region });
    console.log(`[mock] created project ${project.ref} (${project.name})`);
    return [201, projectJson(project)];
  }

  if (req.method === 'GET' && (match = p.match(/^\/v1\/projects\/([a-z]{20})$/))) {
    return [200, projectJson(tenantProject(match[1]))];
  }

  if (req.method === 'GET' && (match = p.match(/^\/v1\/organizations\/([^/]+)\/projects$/))) {
    if (decodeURIComponent(match[1]) !== ORG_SLUG) return [404, { message: 'Organization not found' }];
    const search = (url.searchParams.get('search') ?? '').toLowerCase();
    const limit = Math.min(Number(url.searchParams.get('limit') ?? 100), 100);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const all = [...projects.values()].filter((project) => project.kind === 'tenant' && project.name.toLowerCase().includes(search));
    return [200, { projects: all.slice(offset, offset + limit).map(projectJson), pagination: { count: all.length, limit, offset } }];
  }

  if ((match = p.match(/^\/v1\/projects\/([a-z]{20})\/api-keys$/))) {
    const project = tenantProject(match[1]);
    const reveal = url.searchParams.get('reveal') === 'true';
    if (req.method === 'GET') return [200, project.keys.map((key) => keyJson(key, reveal))];
    if (req.method === 'POST') {
      const body = (await readJson(req)) ?? {};
      if (!['secret', 'publishable'].includes(body.type)) return [400, { message: 'type must be secret or publishable' }];
      const key = {
        id: uuid(),
        name: String(body.name ?? 'key'),
        type: body.type,
        role: body.type === 'secret' ? 'service_role' : 'anon',
        description: body.description ?? null,
        api_key: `${body.type === 'secret' ? 'sb_secret_' : 'sb_publishable_'}${randomToken(18)}`,
      };
      project.keys.push(key);
      return [201, keyJson(key, reveal)];
    }
  }

  if ((match = p.match(/^\/v1\/projects\/([a-z]{20})\/database\/migrations$/))) {
    const project = tenantProject(match[1]);
    if (project.status !== 'ACTIVE_HEALTHY') return [400, { message: `Project is ${project.status}` }];
    if (req.method === 'GET') return [200, project.migrations.map(({ version, name }) => ({ version, name }))];
    if (req.method === 'POST') {
      const body = (await readJson(req)) ?? {};
      if (typeof body.query !== 'string' || !body.query.trim()) return [400, { message: 'query is required' }];
      try {
        await project.db.exec(body.query);
      } catch (err) {
        return [400, { message: `Failed to run sql query: ERROR:  ${err.code ?? ''}: ${err.message}` }];
      }
      project.migrations.push({ version: migrationVersion(), name: body.name ?? null });
      return [200, {}];
    }
  }

  if (req.method === 'POST' && (match = p.match(/^\/v1\/projects\/([a-z]{20})\/database\/query$/))) {
    const project = tenantProject(match[1]);
    if (project.status !== 'ACTIVE_HEALTHY') return [400, { message: `Project is ${project.status}` }];
    const body = (await readJson(req)) ?? {};
    try {
      const results = await project.db.exec(String(body.query ?? ''));
      return [201, results.length ? results[results.length - 1].rows : []];
    } catch (err) {
      return [400, { message: `Failed to run sql query: ERROR:  ${err.code ?? ''}: ${err.message}` }];
    }
  }

  return [404, { message: `mock: management route ${req.method} ${p} is not implemented` }];
}

async function handleManagement(req, res, url) {
  if (req.headers['authorization'] !== `Bearer ${MGMT_TOKEN}`) return send(res, 401, { message: 'Unauthorized' });
  const fault = faults.find((f) => f.remaining > 0 && f.method === req.method && new RegExp(f.pattern).test(url.pathname));
  if (fault && fault.mode === 'before') {
    fault.remaining -= 1;
    return send(res, fault.status, { message: fault.message ?? 'injected failure' });
  }
  const [status, body] = await routeManagement(req, url);
  if (fault && fault.mode === 'after') {
    // The request did its work, but the caller never hears back (like a timeout).
    fault.remaining -= 1;
    return send(res, fault.status, { message: fault.message ?? 'injected failure after success' });
  }
  return send(res, status, body);
}

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------
async function handleMock(req, res, url) {
  const p = url.pathname;
  if (req.method === 'GET' && p === '/__mock/state') {
    return send(res, 200, {
      controlPlane: controlPlane.ref,
      projects: [...projects.values()].map((project) => ({
        ref: project.ref,
        name: project.name,
        kind: project.kind,
        status: project.status,
        migrations: project.migrations,
        objects: [...project.objects.keys()],
        keys: project.keys.map((key) => ({ type: key.type, name: key.name, api_key: key.api_key })),
      })),
    });
  }
  if (req.method === 'POST' && p === '/__mock/sql') {
    const body = (await readJson(req)) ?? {};
    const project = body.project === 'cp' || !body.project ? controlPlane : projects.get(body.project);
    if (!project) return send(res, 404, { message: 'no such project' });
    try {
      if (body.exec) {
        // Several statements at once, like pasting a file into the SQL Editor.
        const results = await project.db.exec(String(body.query));
        return send(res, 200, results.length ? results[results.length - 1].rows : []);
      }
      const result = await project.db.query(String(body.query), body.params ?? []);
      return send(res, 200, result.rows);
    } catch (err) {
      return send(res, 400, { code: err.code, message: err.message });
    }
  }
  if (req.method === 'POST' && p.match(/^\/__mock\/projects\/([a-z]{20})\/keys$/)) {
    // A member creates a new secret key in their dashboard, optionally deleting the old ones.
    const project = projects.get(p.split('/')[3]);
    if (!project) return send(res, 404, { message: 'no such project' });
    const body = (await readJson(req)) ?? {};
    if (body.revoke) project.keys = project.keys.filter((key) => key.type !== 'secret');
    const key = { id: uuid(), name: 'rotated', type: 'secret', role: 'service_role', api_key: `sb_secret_${randomToken(18)}` };
    project.keys.push(key);
    return send(res, 201, { secret: key.api_key });
  }
  if (req.method === 'POST' && p.match(/^\/__mock\/projects\/([a-z]{20})\/forget-migration$/)) {
    const project = projects.get(p.split('/')[3]);
    if (!project) return send(res, 404, { message: 'no such project' });
    const name = String(((await readJson(req)) ?? {}).name ?? '');
    project.migrations = project.migrations.filter((migration) => migration.name !== name);
    return send(res, 200, project.migrations);
  }
  if (req.method === 'POST' && p === '/__mock/projects') {
    // A project the test makes by hand, as a member would in their own Supabase account.
    // kind 'customer': the owner's access token cannot see it; kind 'tenant': it can (owner invited as Developer).
    const body = (await readJson(req)) ?? {};
    const project = await createProject({ name: String(body.name ?? 'member-project'), kind: body.kind === 'tenant' ? 'tenant' : 'customer' });
    project.status = 'ACTIVE_HEALTHY';
    const key = (type) => project.keys.find((entry) => entry.type === type).api_key;
    return send(res, 201, {
      ref: project.ref,
      keys: { publishable: key('publishable'), secret: key('secret'), anon: project.keys[0].api_key, service_role: project.keys[1].api_key },
    });
  }
  if (req.method === 'POST' && (p.match(/^\/__mock\/projects\/([a-z]{20})\/status$/))) {
    const ref = p.split('/')[3];
    const project = projects.get(ref);
    if (!project) return send(res, 404, { message: 'no such project' });
    project.status = String(((await readJson(req)) ?? {}).status ?? project.status);
    return send(res, 200, projectJson(project));
  }
  if (req.method === 'POST' && p === '/__mock/faults') {
    const body = (await readJson(req)) ?? {};
    faults.push({ method: body.method ?? 'POST', pattern: body.pattern, status: body.status ?? 504, message: body.message, mode: body.mode ?? 'before', remaining: body.times ?? 1 });
    return send(res, 200, faults);
  }
  if (req.method === 'POST' && p === '/__mock/delays') {
    const body = (await readJson(req)) ?? {};
    // `status`: after the wait, answer with that error instead of handling the request.
    delays.push({ method: body.method, pattern: body.pattern, ms: body.ms ?? 3000, remaining: body.times ?? 1, arrived: 0, done: 0, status: body.status, after: Boolean(body.after), query: body.query, released: 0 });
    return send(res, 200, delays);
  }
  if (req.method === 'GET' && p === '/__mock/delays') return send(res, 200, delays);
  if (req.method === 'DELETE' && p === '/__mock/delays') {
    delays.length = 0;
    return send(res, 200, delays);
  }
  if (req.method === 'DELETE' && p === '/__mock/faults') {
    faults.length = 0;
    return send(res, 200, faults);
  }
  if (req.method === 'GET' && p === '/__mock/outbox') return send(res, 200, outbox);
  if (req.method === 'GET' && p === '/__mock/mail') return send(res, 200, mail);
  // As if the app password was deleted in the Google account: every later sign-in is refused.
  if (req.method === 'DELETE' && p === '/__mock/mail') {
    mailPassword = null;
    return send(res, 200, {});
  }
  return send(res, 404, { message: 'unknown mock route' });
}

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------
async function dispatch(req, res) {
  const url = new URL(req.url, BASE);
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (url.pathname.startsWith('/__mock/')) return handleMock(req, res, url);
  if (url.pathname.startsWith('/v1/')) return handleManagement(req, res, url);

  let project;
  let sub;
  let match;
  if ((match = url.pathname.match(/^\/cp(\/.*)$/))) {
    project = controlPlane;
    sub = match[1];
  } else if ((match = url.pathname.match(/^\/t\/([a-z]{20})(\/.*)$/))) {
    project = projects.get(match[1]);
    sub = match[2];
  } else {
    return send(res, 404, { message: 'Not found' });
  }
  requireActive(project);
  project.requests += 1;
  if (sub.startsWith('/rest/v1/')) return handleRest(project, sub.slice('/rest/v1/'.length), req, res, url);
  if (sub.startsWith('/storage/v1/')) return handleStorage(project, sub.slice('/storage/v1/'.length), req, res, url);
  if (sub.startsWith('/auth/v1/')) {
    if (project.kind !== 'control' && sub === '/auth/v1/settings' && req.method === 'GET') {
      gatewayAuth(project, req);
      return send(res, 200, { external: { email: true, phone: false }, disable_signup: false, mailer_autoconfirm: false });
    }
    if (project.kind !== 'control') throw new HttpError(404, { message: 'Auth is not used on customer projects' });
    return handleAuth(project, sub.slice('/auth/v1/'.length), req, res, url);
  }
  return send(res, 404, { message: 'Not found' });
}

// A stand-in for Gmail's mail server, for the owner's email alerts. It takes any sender whose app password is
// `mailPassword`, and keeps what it gets in `mail` (GET /__mock/mail).
let mailPassword = 'abcdefghijklmnop';
const mail = [];
net
  .createServer((socket) => {
    let [buffer, from, to, inData] = ['', '', [], false];
    const say = (line) => socket.write(`${line}\r\n`);
    socket.on('error', () => undefined);
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      for (;;) {
        const end = buffer.indexOf(inData ? '\r\n.\r\n' : '\r\n');
        if (end < 0) return;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + (inData ? 5 : 2));
        if (inData) {
          mail.push({ from, to, raw: line });
          [from, to, inData] = ['', [], false];
          say('250 OK');
        } else if (/^EHLO/i.test(line)) socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');
        else if (/^AUTH PLAIN /i.test(line)) {
          const [, , password] = Buffer.from(line.slice(11), 'base64').toString('utf8').split('\0');
          say(password === mailPassword ? '235 Accepted' : '535 5.7.8 Username and Password not accepted');
        } else if (/^MAIL FROM:/i.test(line)) {
          from = line.match(/<([^>]*)>/)?.[1] ?? '';
          say('250 OK');
        } else if (/^RCPT TO:/i.test(line)) {
          to.push(line.match(/<([^>]*)>/)?.[1] ?? '');
          say('250 OK');
        } else if (/^DATA/i.test(line)) {
          inData = true;
          say('354 Go ahead');
        } else if (/^QUIT/i.test(line)) {
          say('221 Bye');
          socket.end();
        } else say('250 OK');
      }
    });
    say('220 localhost');
  })
  .listen(Number(process.env.MOCK_SMTP_PORT ?? 54325), 'localhost');

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  res.on('finish', () => {
    if (!req.url.startsWith('/__mock/')) {
      const shown = req.url.replace(/token=[^&]+/g, 'token=…');
      console.log(`[mock] ${req.method} ${shown} -> ${res.statusCode} (${Date.now() - started}ms)`);
    }
  });
  try {
    const delay = delays.find(
      (d) =>
        d.remaining > 0 &&
        (!d.method || d.method === req.method) &&
        new RegExp(d.pattern).test(req.url.split('?')[0]) &&
        (!d.query || new RegExp(d.query).test(safeDecode(req.url.split('?')[1] ?? '')))
    );
    if (delay) {
      delay.remaining -= 1;
      delay.arrived += 1;
      // Like a real server, take the whole request in now: its client may stop waiting during the hold.
      req.bufferedBody = await readBody(req);
      if (delay.after) {
        // Runs the request at once and holds back only its answer, like a reply slowed on its way back.
        const queued = [];
        const writeHead = res.writeHead.bind(res);
        const end = res.end.bind(res);
        res.writeHead = (...args) => { queued.push([writeHead, args]); return res; };
        res.end = (...args) => { queued.push([end, args]); return res; };
        try {
          await dispatch(req, res);
        } catch (err) {
          if (err instanceof HttpError) send(res, err.status, err.body, err.headers);
          else send(res, 500, { message: err.message });
        } finally {
          delay.done += 1;
        }
        await new Promise((resolve) => setTimeout(resolve, delay.ms));
        res.writeHead = writeHead;
        res.end = end;
        for (const [fn, args] of queued) fn(...args);
        delay.released += 1; // the answer has now been sent
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, delay.ms));
      if (delay.status) return send(res, delay.status, { code: 'XX000', message: 'mock: this request failed on purpose' });
      try {
        await dispatch(req, res);
      } finally {
        delay.done += 1; // the held request has now run (its client may have stopped waiting)
      }
      return;
    }
    await dispatch(req, res);
  } catch (err) {
    if (err instanceof HttpError) {
      if (!res.headersSent) send(res, err.status, err.body, err.headers);
      return;
    }
    console.error('[mock] unhandled error', err);
    if (!res.headersSent) send(res, 500, { message: err.message });
  }
});

controlPlane = await createProject({
  ref: 'controlplanemockref',
  name: 'velox-control-plane',
  kind: 'control',
  keys: { publishable: CP_PUBLISHABLE, secret: CP_SECRET },
});
// 'controlplanemockref' is 19 letters; the /cp alias is how it is reached.
const migrationsDir = path.join(REPO, 'supabase', 'migrations');
for (const file of fs.readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
  await controlPlane.db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
  controlPlane.migrations.push({ version: file.split('_')[0], name: file.replace(/\.sql$/, '') });
  console.log(`[mock] control plane: applied ${file}`);
}

server.listen(PORT, () => {
  console.log(`[mock] Supabase stand-in listening on ${BASE}`);
  console.log(`[mock] control plane: ${BASE}/cp  publishable=${CP_PUBLISHABLE.slice(0, 18)}…`);
});
