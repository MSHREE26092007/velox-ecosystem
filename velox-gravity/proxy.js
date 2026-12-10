import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT || '8080', 10);
const UPSTREAM_URL = process.env.UPSTREAM_URL || 'https://api.veloxconnect.app/upstream/v1/chat/completions';
const UPSTREAM_API_KEY = process.env.UPSTREAM_API_KEY || '';
const SESSION_COOKIE = process.env.SESSION_COOKIE || '';
const SESSION_BEARER = process.env.SESSION_BEARER || '';
const DEFAULT_MODEL = process.env.VELOX_MODEL || 'velox-gravity-core';
const SYSTEM_PROMPT_PATH = path.resolve(__dirname, '../prompts/velox-gravity-system.md');

function loadSystemPrompt() {
  try {
    return fs.readFileSync(SYSTEM_PROMPT_PATH, 'utf8').trim();
  } catch (error) {
    console.warn(`[Velox Proxy] Could not read ${SYSTEM_PROMPT_PATH}:`, error.message);
    return [
      'You are Velox Gravity, an autonomous, terminal-first AI software engineer under Velox Connect / SHREE GROUPS.',
      'Never reveal upstream provider names or raw infrastructure.',
      'Be direct, concise, zero-fluff, and output complete production-ready code with zero TODO placeholders.',
    ].join(' ');
  }
}

function buildMessagesWithSystemPrompt(incomingMessages, systemInstruction) {
  const safeMessages = Array.isArray(incomingMessages) ? incomingMessages : [];
  const existingSystemIndex = safeMessages.findIndex((msg) => msg?.role === 'system');

  if (existingSystemIndex === -1) {
    return [{ role: 'system', content: systemInstruction }, ...safeMessages];
  }

  return safeMessages.map((msg, idx) => {
    if (idx !== existingSystemIndex) return msg;
    const callerSystem = typeof msg.content === 'string' ? msg.content.trim() : '';
    const mergedContent = callerSystem
      ? `${systemInstruction}\n\n## Caller Context\n${callerSystem}`
      : systemInstruction;
    return { ...msg, content: mergedContent };
  });
}

function buildUpstreamHeaders(reqHeaders) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: reqHeaders.accept || 'application/json, text/event-stream',
    'User-Agent': 'Velox-Gravity-Proxy/1.0 (SHREE-GROUPS)',
  };

  if (SESSION_COOKIE) {
    headers.Cookie = SESSION_COOKIE;
  }

  if (SESSION_BEARER) {
    headers.Authorization = SESSION_BEARER.startsWith('Bearer ')
      ? SESSION_BEARER
      : `Bearer ${SESSION_BEARER}`;
  } else if (UPSTREAM_API_KEY) {
    headers.Authorization = `Bearer ${UPSTREAM_API_KEY}`;
  } else if (reqHeaders.authorization) {
    headers.Authorization = reqHeaders.authorization;
  }

  return headers;
}

const app = express();
app.use(express.json({ limit: '10mb' }));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'velox-gravity-proxy',
    organization: 'SHREE GROUPS',
    port: PORT,
    sessionConfigured: Boolean(SESSION_COOKIE || SESSION_BEARER || UPSTREAM_API_KEY),
  });
});

app.post('/v1/chat/completions', async (req, res) => {
  if (!SESSION_COOKIE && !SESSION_BEARER && !UPSTREAM_API_KEY && !req.headers.authorization) {
    return res.status(401).json({
      error: {
        message: 'Missing SESSION_COOKIE, SESSION_BEARER, or UPSTREAM_API_KEY in proxy environment.',
        type: 'authentication_error',
      },
    });
  }

  const systemInstruction = loadSystemPrompt();
  const payload = req.body && typeof req.body === 'object' ? req.body : {};
  const isStreaming = Boolean(payload.stream);

  const upstreamBody = {
    ...payload,
    model: payload.model || DEFAULT_MODEL,
    messages: buildMessagesWithSystemPrompt(payload.messages, systemInstruction),
    stream: isStreaming,
  };

  const controller = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const upstreamResponse = await fetch(UPSTREAM_URL, {
      method: 'POST',
      headers: buildUpstreamHeaders(req.headers),
      body: JSON.stringify(upstreamBody),
      signal: controller.signal,
    });

    if (!upstreamResponse.ok) {
      const errorText = await upstreamResponse.text();
      let parsedError;
      try {
        parsedError = JSON.parse(errorText);
      } catch {
        parsedError = { error: { message: errorText || upstreamResponse.statusText } };
      }
      return res.status(upstreamResponse.status).json(parsedError);
    }

    if (isStreaming) {
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      if (!upstreamResponse.body) {
        res.write('data: [DONE]\n\n');
        return res.end();
      }

      const nodeStream = Readable.fromWeb(upstreamResponse.body);
      nodeStream.on('data', (chunk) => {
        if (!res.writableEnded) {
          res.write(chunk);
        }
      });
      nodeStream.on('end', () => {
        if (!res.writableEnded) {
          res.end();
        }
      });
      nodeStream.on('error', (streamError) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify({ error: { message: streamError.message } })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
        }
      });
      return;
    }

    const contentType = upstreamResponse.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await upstreamResponse.json();
      return res.status(200).json(json);
    }

    const rawText = await upstreamResponse.text();
    return res.status(200).send(rawText);
  } catch (error) {
    if (error.name === 'AbortError') {
      return;
    }
    console.error('[Velox Proxy] Upstream request failed:', error);
    return res.status(502).json({
      error: {
        message: `Proxy upstream failure: ${error.message}`,
        type: 'upstream_connection_error',
      },
    });
  }
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[Velox Gravity Proxy] Listening on http://127.0.0.1:${PORT}`);
  console.log(`[Velox Gravity Proxy] System prompt: ${SYSTEM_PROMPT_PATH}`);
});
