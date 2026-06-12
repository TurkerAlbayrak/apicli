import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI = join(__dirname, '..', 'bin', 'apicli.js');

function runCli(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', [CLI, ...args], { cwd: join(__dirname, '..') });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.on('error', reject);
  });
}

describe('CLI parsing', () => {
  it('request subcommand passes --json flag', async () => {
    const { stdout } = await runCli([
      'request', 'GET', 'https://jsonplaceholder.typicode.com/posts/1', '--json',
    ]);
    assert.ok(stdout.trim().startsWith('{'), 'expected JSON output');
    assert.match(stdout, /"endpoint"/);
  });

  it('shorthand passes --json flag', async () => {
    const { stdout } = await runCli([
      'GET', 'https://jsonplaceholder.typicode.com/posts/1', '--json',
    ]);
    assert.ok(stdout.trim().startsWith('{'));
  });
});
