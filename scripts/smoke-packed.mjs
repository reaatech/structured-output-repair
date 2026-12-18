import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { packageManager } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const temporary = await mkdtemp(path.join(tmpdir(), 'structured-repair-packed-'));

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: 'utf8', ...options });
}

function runPnpm(args, options = {}) {
  return run('npx', ['--yes', packageManager, ...args], options);
}

async function checkCli(consumer) {
  const executable = path.join(consumer, 'node_modules', '.bin', 'structured-repair');
  const child = spawn(executable, [], { cwd: consumer, stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });

  function waitForResponse(id) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        child.kill();
        reject(
          new Error(`Timed out waiting for MCP response ${id}. stdout=${stdout} stderr=${stderr}`),
        );
      }, 10_000);
      const onData = (chunk) => {
        stdout += chunk;
        for (const line of stdout.split('\n')) {
          try {
            const message = JSON.parse(line);
            if (message.id === id) {
              cleanup();
              resolve(message);
              return;
            }
          } catch {
            // Wait for a complete JSON-RPC line.
          }
        }
      };
      const onError = (error) => {
        cleanup();
        reject(error);
      };
      const cleanup = () => {
        clearTimeout(timeout);
        child.stdout.off('data', onData);
        child.off('error', onError);
      };
      child.stdout.on('data', onData);
      child.once('error', onError);
    });
  }

  const initialized = waitForResponse(1);
  child.stdin.write(
    `${JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'packed-smoke', version: '1.0.0' },
      },
    })}\n`,
  );
  const initialize = await initialized;
  assert.equal(initialize.result.serverInfo.name, 'structured-output-repair');
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);

  const listed = waitForResponse(2);
  child.stdin.write(
    `${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })}\n`,
  );
  const tools = await listed;
  assert.deepEqual(tools.result.tools.map((tool) => tool.name).sort(), [
    'structured.analyze',
    'structured.repair',
  ]);
  child.stdin.end();
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', resolve);
  });
  assert.equal(code, 0, stderr);
}

try {
  runPnpm(
    ['--filter', '@reaatech/structured-repair-core', 'pack', '--pack-destination', temporary],
    {
      cwd: root,
      stdio: 'inherit',
    },
  );
  runPnpm(
    ['--filter', '@reaatech/structured-repair-mcp', 'pack', '--pack-destination', temporary],
    {
      cwd: root,
      stdio: 'inherit',
    },
  );
  const archives = await readdir(temporary);
  const coreArchive = path.join(
    temporary,
    archives.find((name) => name.includes('structured-repair-core') && name.endsWith('.tgz')),
  );
  const mcpArchive = path.join(
    temporary,
    archives.find((name) => name.includes('structured-repair-mcp') && name.endsWith('.tgz')),
  );

  const archiveFiles = run('tar', ['-tf', mcpArchive]).split('\n');
  for (const file of ['index.js', 'index.cjs', 'index.d.ts', 'cli.js']) {
    assert(archiveFiles.includes(`package/dist/${file}`), `Missing dist/${file}`);
  }
  const cli = run('tar', ['-xOf', mcpArchive, 'package/dist/cli.js']);
  assert(cli.startsWith('#!/usr/bin/env node\n'));
  const declarations = run('tar', ['-xOf', mcpArchive, 'package/dist/index.d.ts']);
  assert(declarations.includes('createStructuredRepairServer'));
  assert(declarations.includes('jsonSchemaToZod'));
  assert(declarations.includes('startServer'));

  const consumer = path.join(temporary, 'consumer');
  await mkdir(consumer);
  await writeFile(
    path.join(consumer, 'package.json'),
    JSON.stringify({ private: true, type: 'module' }),
    { flag: 'wx' },
  );
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', coreArchive, mcpArchive], {
    cwd: consumer,
    stdio: 'inherit',
  });

  await writeFile(
    path.join(consumer, 'esm.mjs'),
    `import assert from 'node:assert/strict';
import { z } from 'zod';
import { repair } from '@reaatech/structured-repair-core';
import { createStructuredRepairServer, jsonSchemaToZod, startServer } from '@reaatech/structured-repair-mcp';
for (const fn of [createStructuredRepairServer, jsonSchemaToZod, startServer]) assert.equal(typeof fn, 'function');
assert.equal(jsonSchemaToZod({ type: 'string' }).safeParse('ok').success, true);
const url = 'https://example.com/a//b';
assert.deepEqual(await repair(z.object({ url: z.string() }), JSON.stringify({ url })), { url });
await createStructuredRepairServer().close();
console.log('esm-ok');
`,
  );
  await writeFile(
    path.join(consumer, 'cjs.cjs'),
    `const assert = require('node:assert/strict');
const { z } = require('zod');
const { repair } = require('@reaatech/structured-repair-core');
const { createStructuredRepairServer, jsonSchemaToZod, startServer } = require('@reaatech/structured-repair-mcp');
(async () => {
  for (const fn of [createStructuredRepairServer, jsonSchemaToZod, startServer]) assert.equal(typeof fn, 'function');
  assert.equal(jsonSchemaToZod({ type: 'string' }).safeParse('ok').success, true);
  const url = '//cdn.example.com/a.js';
  assert.deepEqual(await repair(z.object({ url: z.string() }), JSON.stringify({ url })), { url });
  await createStructuredRepairServer().close();
  console.log('cjs-ok');
})().catch((error) => { console.error(error); process.exitCode = 1; });
`,
  );
  for (const [file, expected] of [
    ['esm.mjs', 'esm-ok'],
    ['cjs.cjs', 'cjs-ok'],
  ]) {
    const output = run(process.execPath, [file], { cwd: consumer });
    assert(output.includes(expected));
    assert(!output.includes('MCP server started'));
  }

  await writeFile(
    path.join(consumer, 'types.ts'),
    `import { createStructuredRepairServer, jsonSchemaToZod, startServer } from '@reaatech/structured-repair-mcp';
const schema = jsonSchemaToZod({ type: 'string' });
schema.parse('ok');
const server = createStructuredRepairServer();
await server.close();
void startServer;
`,
  );
  runPnpm(
    [
      'exec',
      'tsc',
      '--ignoreConfig',
      '--noEmit',
      '--strict',
      '--skipLibCheck',
      '--target',
      'ES2022',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
      path.join(consumer, 'types.ts'),
    ],
    { cwd: root, stdio: 'inherit' },
  );

  await checkCli(consumer);
  console.log('Packed ESM/CJS, declarations, URL repair, and MCP CLI handshake passed.');
} finally {
  await rm(temporary, { recursive: true, force: true });
}
