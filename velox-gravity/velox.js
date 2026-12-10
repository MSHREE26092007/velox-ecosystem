import 'dotenv/config';
import { exec } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

const PROXY_URL = process.env.VELOX_PROXY_URL || 'http://127.0.0.1:8080/v1/chat/completions';
const WORKSPACE_ROOT = path.resolve(process.env.VELOX_WORKSPACE || process.cwd());
const MAX_REACT_STEPS = Number.parseInt(process.env.VELOX_MAX_STEPS || '12', 10);
const MODEL_NAME = process.env.VELOX_MODEL || 'velox-gravity-core';

const DESTRUCTIVE_PATTERNS = [
  /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f/i,
  /\brm\s+-[a-zA-Z]*f[a-zA-Z]*r/i,
  /\bgit\s+reset\s+--hard\b/i,
  /\bgit\s+clean\s+-[a-zA-Z]*f/i,
  /\bgit\s+push\s+.*--force\b/i,
  /\bRemove-Item\b.*-Recurse.*-Force/i,
  /\bdel\s+\/[a-zA-Z]*[fsq]/i,
  /\brmdir\s+\/s/i,
  /\bDROP\s+(DATABASE|TABLE|SCHEMA)\b/i,
  /\bTRUNCATE\s+TABLE\b/i,
];

function resolveSafePath(targetPath) {
  const cleaned = targetPath.trim().replace(/^["']|["']$/g, '');
  const resolved = path.resolve(WORKSPACE_ROOT, cleaned);
  const relative = path.relative(WORKSPACE_ROOT, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Path escapes workspace root (${WORKSPACE_ROOT}): ${targetPath}`);
  }
  return resolved;
}

function unescapeInlineContent(raw) {
  if (!raw.includes('\\n') && !raw.includes('\\t') && !raw.includes('\\"')) {
    return raw;
  }
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"');
}

function splitUnescapedPipes(text, expectedParts) {
  const parts = [];
  let current = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '\\' && next === '|') {
      current += '|';
      i += 1;
      continue;
    }
    if (ch === '|' && parts.length < expectedParts - 1) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts;
}

/**
 * Parses tool calls from model output.
 * Supports single-line `TOOL: arg1 | arg2` as well as multi-line heredoc blocks
 * delimited by `<<<VELOX_EOF ... VELOX_EOF`.
 */
function parseToolCalls(text) {
  const lines = text.split(/\r?\n/);
  const calls = [];
  const toolPrefixes = ['EXEC_BASH:', 'READ_FILE:', 'WRITE_FILE:', 'EDIT_FILE:', 'LIST_DIR:'];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trimStart();
    const matchedPrefix = toolPrefixes.find((prefix) => line.startsWith(prefix));
    if (!matchedPrefix) continue;

    const tool = matchedPrefix.slice(0, -1);
    let body = line.slice(matchedPrefix.length).trim();

    if (body.includes('<<<VELOX_EOF')) {
      const collected = [body.replace('<<<VELOX_EOF', '').trimEnd()];
      while (i + 1 < lines.length) {
        i += 1;
        if (lines[i].trim() === 'VELOX_EOF') {
          break;
        }
        collected.push(lines[i]);
      }
      body = collected.join('\n');
    }

    if (tool === 'EXEC_BASH') {
      calls.push({ tool, command: body });
    } else if (tool === 'LIST_DIR') {
      calls.push({ tool, dirPath: body || '.' });
    } else if (tool === 'READ_FILE') {
      const [filePath, range = '1-150'] = splitUnescapedPipes(body, 2).map((s) => s.trim());
      const match = /^(\d+)-(\d+)$/.exec(range);
      calls.push({
        tool,
        filePath,
        startLine: match ? Number.parseInt(match[1], 10) : 1,
        endLine: match ? Number.parseInt(match[2], 10) : 150,
      });
    } else if (tool === 'WRITE_FILE') {
      const [rawPath, rawContent = ''] = splitUnescapedPipes(body, 2);
      const content = rawContent.startsWith('\n')
        ? rawContent.slice(1)
        : unescapeInlineContent(rawContent.trimStart());
      calls.push({ tool, filePath: rawPath.trim(), content });
    } else if (tool === 'EDIT_FILE') {
      const [rawPath, rawFind = '', rawReplace = ''] = splitUnescapedPipes(body, 3);
      calls.push({
        tool,
        filePath: rawPath.trim(),
        findText: unescapeInlineContent(rawFind.trim()),
        replaceText: unescapeInlineContent(rawReplace.trim()),
      });
    }
  }

  return calls;
}

async function executeToolCall(call, rl) {
  try {
    if (call.tool === 'EXEC_BASH') {
      const isDestructive = DESTRUCTIVE_PATTERNS.some((pattern) => pattern.test(call.command));
      if (isDestructive) {
        const answer = await rl.question(
          `\n[SAFETY GATE] Confirm destructive command:\n  ${call.command}\nType "yes" to execute: `
        );
        if (answer.trim().toLowerCase() !== 'yes') {
          return `[TOOL_RESULT EXEC_BASH]\nBLOCKED_BY_USER: Destructive command cancelled.`;
        }
      }

      const { stdout, stderr } = await execAsync(call.command, {
        cwd: WORKSPACE_ROOT,
        timeout: 60_000,
        maxBuffer: 2 * 1024 * 1024,
      });
      return `[TOOL_RESULT EXEC_BASH]\nEXIT_CODE: 0\nSTDOUT:\n${stdout || '(empty)'}\nSTDERR:\n${stderr || '(empty)'}`;
    }

    if (call.tool === 'LIST_DIR') {
      const resolved = resolveSafePath(call.dirPath);
      const entries = await fs.readdir(resolved, { withFileTypes: true });
      const formatted = entries
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((entry) => `${entry.isDirectory() ? '[DIR] ' : '[FILE]'} ${entry.name}`)
        .join('\n');
      return `[TOOL_RESULT LIST_DIR ${call.dirPath}]\n${formatted || '(empty directory)'}`;
    }

    if (call.tool === 'READ_FILE') {
      const resolved = resolveSafePath(call.filePath);
      const raw = await fs.readFile(resolved, 'utf8');
      const allLines = raw.split(/\r?\n/);
      const start = Math.max(1, call.startLine);
      const end = Math.min(allLines.length, Math.max(start, call.endLine));
      const slice = allLines
        .slice(start - 1, end)
        .map((line, idx) => `${start + idx}: ${line}`)
        .join('\n');
      return `[TOOL_RESULT READ_FILE ${call.filePath} (${start}-${end} of ${allLines.length})]\n${slice}`;
    }

    if (call.tool === 'WRITE_FILE') {
      const resolved = resolveSafePath(call.filePath);
      await fs.mkdir(path.dirname(resolved), { recursive: true });
      await fs.writeFile(resolved, call.content, 'utf8');
      return `[TOOL_RESULT WRITE_FILE ${call.filePath}]\nOK: Wrote ${Buffer.byteLength(call.content, 'utf8')} bytes.`;
    }

    if (call.tool === 'EDIT_FILE') {
      const resolved = resolveSafePath(call.filePath);
      const current = await fs.readFile(resolved, 'utf8');
      if (!current.includes(call.findText)) {
        return `[TOOL_RESULT EDIT_FILE ${call.filePath}]\nERROR: Target string not found in file.`;
      }
      const updated = current.replace(call.findText, call.replaceText);
      await fs.writeFile(resolved, updated, 'utf8');
      return `[TOOL_RESULT EDIT_FILE ${call.filePath}]\nOK: Applied replacement.`;
    }

    return `[TOOL_RESULT ERROR]\nUnknown tool: ${call.tool}`;
  } catch (error) {
    const stdout = error.stdout ? `\nSTDOUT:\n${error.stdout}` : '';
    const stderr = error.stderr ? `\nSTDERR:\n${error.stderr}` : '';
    return `[TOOL_RESULT ${call.tool} ERROR]\n${error.message}${stdout}${stderr}`;
  }
}

async function queryProxyStreaming(messages) {
  const response = await fetch(PROXY_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({
      model: MODEL_NAME,
      messages,
      stream: true,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Proxy HTTP ${response.status}: ${errorBody}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !response.body) {
    const json = await response.json();
    const content = json?.choices?.[0]?.message?.content || '';
    process.stdout.write(`${content}\n`);
    return content;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let sseBuffer = '';
  let fullReply = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    sseBuffer += decoder.decode(value, { stream: true });

    const lines = sseBuffer.split(/\r?\n/);
    sseBuffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;

      try {
        const parsed = JSON.parse(dataStr);
        const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content ?? '';
        if (delta) {
          fullReply += delta;
          process.stdout.write(delta);
        }
      } catch {
        // Ignore partial non-JSON keepalive frames.
      }
    }
  }

  process.stdout.write('\n');
  return fullReply;
}

async function main() {
  const rl = readline.createInterface({ input, output });
  const history = [];

  console.log('====================================================');
  console.log(' VELOX GRAVITY CLI | SHREE GROUPS');
  console.log(` Proxy: ${PROXY_URL}`);
  console.log(` Workspace: ${WORKSPACE_ROOT}`);
  console.log(' Commands: /clear (reset history), /exit (quit)');
  console.log('====================================================\n');

  try {
    while (true) {
      const userPrompt = await rl.question('velox> ');
      const trimmed = userPrompt.trim();
      if (!trimmed) continue;
      if (trimmed === '/exit' || trimmed === 'exit' || trimmed === 'quit') break;
      if (trimmed === '/clear') {
        history.length = 0;
        console.log('[Velox Gravity] Conversation history cleared.\n');
        continue;
      }

      history.push({ role: 'user', content: trimmed });

      for (let step = 0; step < MAX_REACT_STEPS; step += 1) {
        process.stdout.write('\n[Velox Gravity]\n');
        let assistantOutput;
        try {
          assistantOutput = await queryProxyStreaming(history);
        } catch (err) {
          console.error(`\n[Proxy Error] ${err.message}\n`);
          history.pop();
          break;
        }

        history.push({ role: 'assistant', content: assistantOutput });
        const toolCalls = parseToolCalls(assistantOutput);

        if (toolCalls.length === 0) {
          break;
        }

        const results = [];
        for (const call of toolCalls) {
          console.log(`\n-> Executing ${call.tool}...`);
          const resultText = await executeToolCall(call, rl);
          results.push(resultText);
          console.log(resultText.slice(0, 600) + (resultText.length > 600 ? '\n...(truncated)' : ''));
        }

        history.push({
          role: 'user',
          content: `${results.join('\n\n')}\n\nContinue until the task is complete.`,
        });
      }

      console.log('');
    }
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error('[Velox Gravity Fatal]', err);
  process.exit(1);
});
