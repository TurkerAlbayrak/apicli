#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { readFile } from 'node:fs/promises';
import { executeRequest, parseHeaders, applyAuth } from '../src/http-client.js';
import { buildReport, buildReportJson } from '../src/analyzer.js';
import { resolveBody, loadRequestFile } from '../src/utils.js';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const VERSION = '1.0.0';

const program = new Command();

program
  .name('apicli')
  .description('Professional API testing CLI with APICHECK diagnostic reports')
  .version(VERSION);

function collect(value, previous) {
  return previous.concat([value]);
}

function addRequestOptions(cmd) {
  return cmd
    .option('-H, --header <header>', 'Request header (Key: Value), repeatable', collect, [])
    .option('-d, --data <body>', 'Request body (JSON string or @file)')
    .option('-b, --body-file <path>', 'Read request body from file')
    .option('--bearer <token>', 'Bearer token authentication')
    .option('--api-key <key>', 'API key value')
    .option('--api-key-header <name>', 'API key header name', 'X-API-Key')
    .option('--basic <credentials>', 'Basic auth (user:password)')
    .option('-t, --timeout <ms>', 'Request timeout in ms', '30000')
    .option('--no-follow', 'Do not follow redirects')
    .option('-j, --json', 'Output report as JSON')
    .option('--raw', 'Print raw response body only')
    .option('--no-report', 'Skip APICHECK report')
    .option('-v, --verbose', 'Show response headers')
    .option('-f, --file <path>', 'Load request from JSON file');
}

async function runRequest(method, url, opts) {
  let config = {
    method: method.toUpperCase(),
    url,
    timeout: parseInt(opts.timeout, 10),
    followRedirects: opts.follow !== false,
  };

  if (opts.file) {
    const fromFile = await loadRequestFile(opts.file);
    config = {
      ...config,
      ...fromFile,
      method: fromFile.method || config.method,
      url: fromFile.url || url,
    };
  }

  const headers = applyAuth(parseHeaders((opts.header || []).join('\n')), {
    bearer: opts.bearer || config.bearer,
    apiKey: opts.apiKey || config.apiKey,
    apiKeyHeader: opts.apiKeyHeader || config.apiKeyHeader,
    basic: opts.basic || config.basic,
  });

  let body = config.body;
  if (opts.bodyFile) {
    body = await readFile(opts.bodyFile, 'utf8');
    body = (await resolveBody(body)) ?? body;
  } else if (opts.data) {
    body = await resolveBody(opts.data);
  }

  const result = await executeRequest({
    method: config.method,
    url: config.url,
    headers,
    body,
    timeout: config.timeout,
    followRedirects: config.followRedirects,
  });

  if (opts.raw) {
    process.stdout.write(result.rawBody);
    if (!result.rawBody.endsWith('\n') && result.rawBody) process.stdout.write('\n');
    process.exitCode = result.ok ? 0 : 1;
    return;
  }

  if (opts.verbose) {
    console.log(chalk.dim('--- Response Headers ---'));
    for (const [k, v] of Object.entries(result.headers)) {
      console.log(chalk.cyan(`${k}: ${v}`));
    }
    console.log('');
  }

  if (opts.report !== false) {
    const reportData = {
      method: config.method,
      url: config.url,
      result,
      requestHeaders: headers,
      requestBody: body,
      options: { timeout: config.timeout },
    };

    if (opts.json) {
      console.log(JSON.stringify(buildReportJson(reportData), null, 2));
    } else {
      console.log(buildReport(reportData));
    }
  } else {
    if (result.jsonValid) {
      console.log(JSON.stringify(result.parsedBody, null, 2));
    } else {
      console.log(result.rawBody || chalk.yellow('(empty response)'));
    }
    console.log(chalk.dim(`\n[${result.status}] ${result.responseTimeMs}ms`));
  }

  process.exitCode = result.ok ? 0 : 1;
}

function createRequestCommand(name, description, extra = {}) {
  const cmd = addRequestOptions(
    new Command(name)
      .description(description)
      .enablePositionalOptions()
      .argument('<method>', `HTTP method (${METHODS.join(', ')})`)
      .argument('<url>', 'Request URL')
  );

  cmd.action(async function (method, url) {
    if (!METHODS.includes(method.toUpperCase())) {
      console.error(chalk.red(`Invalid method: ${method}. Use: ${METHODS.join(', ')}`));
      process.exitCode = 1;
      return;
    }

    const opts = { ...this.opts(), ...extra };
    await runRequest(method, url, opts);
  });

  return cmd;
}

program.addCommand(createRequestCommand('request', 'Send an HTTP request and get APICHECK report'));
program.addCommand(createRequestCommand('check', 'Alias for request — focused diagnostic check', { report: true }));

// Shorthand: apicli GET https://example.com
const argv = process.argv.slice(2);
const isShorthand =
  argv.length >= 2 &&
  METHODS.includes(argv[0]?.toUpperCase()) &&
  !['request', 'check', 'help', '--help', '-h', '--version', '-V'].includes(argv[0]);

if (isShorthand) {
  // Delegate shorthand to the request subcommand for consistent option parsing
  program.parseAsync(['request', ...argv], { from: 'user' }).catch((err) => {
    console.error(chalk.red(err.message));
    process.exitCode = 1;
  });
} else {
  program.parseAsync(process.argv).catch((err) => {
    console.error(chalk.red(err.message));
    process.exitCode = 1;
  });
}
