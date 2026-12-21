import type { ProvisioningEnv } from '@/lib/platform/env';

// Minimal client for the Supabase Management API (https://api.supabase.com/api/v1),
// used to create and set up one Supabase project per Velox Connect customer.

export type ProjectStatus =
  | 'INACTIVE'
  | 'ACTIVE_HEALTHY'
  | 'ACTIVE_UNHEALTHY'
  | 'COMING_UP'
  | 'UNKNOWN'
  | 'GOING_DOWN'
  | 'INIT_FAILED'
  | 'REMOVED'
  | 'RESTORING'
  | 'UPGRADING'
  | 'PAUSING'
  | 'RESTORE_FAILED'
  | 'RESTARTING'
  | 'PAUSE_FAILED'
  | 'RESIZING';

export interface ManagementProject {
  ref: string;
  name: string;
  region: string;
  status: ProjectStatus | string;
  created_at?: string;
}

export interface ManagementApiKey {
  api_key?: string | null;
  id?: string | null;
  type?: 'legacy' | 'publishable' | 'secret' | null;
  name: string;
  description?: string | null;
}

export interface ManagementMigration {
  version: string;
  name?: string;
}

export class ManagementApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ManagementApiError';
    this.status = status;
  }
}

const REQUEST_TIMEOUT_MS = 25_000;

function describeFailure(status: number, bodyText: string): string {
  let detail = bodyText;
  try {
    const parsed = JSON.parse(bodyText) as { message?: unknown; error?: unknown };
    const message = parsed.message ?? parsed.error;
    if (typeof message === 'string') detail = message;
  } catch {
    // Not JSON: keep the raw text.
  }
  detail = detail.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (status === 401 || status === 403) {
    return `Supabase rejected the access token (${status}). Check SUPABASE_ACCESS_TOKEN.${detail ? ` ${detail}` : ''}`;
  }
  if (status === 429) {
    return 'Supabase API rate limit reached. Setup will continue on the next attempt.';
  }
  return `Supabase API error ${status}${detail ? `: ${detail}` : ''}`;
}

export function createManagementClient(env: ProvisioningEnv) {
  async function request<T>(
    method: 'GET' | 'POST',
    path: string,
    options: { body?: unknown; query?: Record<string, string> } = {}
  ): Promise<T> {
    const url = new URL(`${env.managementApiUrl}${path}`);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      url.searchParams.set(key, value);
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${env.accessToken}`,
          Accept: 'application/json',
          ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        cache: 'no-store',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new ManagementApiError(0, `Could not reach the Supabase API (${reason}).`);
    }

    const text = await response.text();
    if (!response.ok) {
      throw new ManagementApiError(response.status, describeFailure(response.status, text));
    }
    return (text ? JSON.parse(text) : null) as T;
  }

  const projectPath = (ref: string) => `/v1/projects/${encodeURIComponent(ref)}`;

  return {
    async createProject(input: { name: string; dbPass: string; region: string }) {
      try {
        return await request<ManagementProject>('POST', '/v1/projects', {
          body: {
            name: input.name,
            organization_slug: env.orgSlug,
            db_pass: input.dbPass,
            region_selection: { type: 'specific', code: input.region },
          },
        });
      } catch (error) {
        // Supabase answers a full plan with a bare 400 "Failed to insert project".
        if (error instanceof ManagementApiError && error.status === 400 && /failed to insert project|limit/i.test(error.message)) {
          throw new ManagementApiError(
            400,
            'Supabase would not create another project, usually because the plan limit is reached (the free plan ' +
              'allows 2 active projects). Upgrade the Supabase organization to Pro or remove an unused project, ' +
              'then press Try again.'
          );
        }
        throw error;
      }
    },

    getProject(ref: string) {
      return request<ManagementProject>('GET', projectPath(ref));
    },

    /** Finds a project in the organization by its exact name (used to make retries idempotent). */
    async findProjectByName(name: string): Promise<ManagementProject | null> {
      const result = await request<{ projects?: ManagementProject[] }>(
        'GET',
        `/v1/organizations/${encodeURIComponent(env.orgSlug)}/projects`,
        { query: { search: name, limit: '100' } }
      );
      return result?.projects?.find((project) => project.name === name) ?? null;
    },

    listApiKeys(ref: string) {
      return request<ManagementApiKey[]>('GET', `${projectPath(ref)}/api-keys`, { query: { reveal: 'true' } });
    },

    createApiKey(ref: string, input: { type: 'secret' | 'publishable'; name: string; description?: string }) {
      return request<ManagementApiKey>('POST', `${projectPath(ref)}/api-keys`, {
        query: { reveal: 'true' },
        body: input,
      });
    },

    listMigrations(ref: string) {
      return request<ManagementMigration[]>('GET', `${projectPath(ref)}/database/migrations`);
    },

    applyMigration(ref: string, migration: { name: string; query: string }) {
      return request<unknown>('POST', `${projectPath(ref)}/database/migrations`, { body: migration });
    },

    /** Runs SQL directly; used only if the migrations endpoint is unavailable. */
    runSql(ref: string, query: string) {
      return request<unknown>('POST', `${projectPath(ref)}/database/query`, { body: { query } });
    },
  };
}

export type ManagementClient = ReturnType<typeof createManagementClient>;
