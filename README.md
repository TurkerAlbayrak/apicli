# APICLI — Professional API Testing CLI

HTTP API testing tool with built-in **APICHECK** diagnostic reports. Analyze requests, validate JSON, check auth, measure performance, and get actionable suggestions.

## Requirements

- Node.js 18+

## Install

```bash
cd apicli
npm install
npm link
```

After `npm link`, use `apicli` or `apicheck` globally.

Or run without linking:

```bash
node bin/apicli.js GET https://jsonplaceholder.typicode.com/posts/1
```

## Quick Start

```bash
# Basic GET request with APICHECK report
apicli GET https://jsonplaceholder.typicode.com/posts/1

# POST with JSON body (use --data on Windows PowerShell; -d may conflict)
apicli POST https://jsonplaceholder.typicode.com/posts --data "@examples/post-body.json"

# Bearer token auth
apicli GET https://api.example.com/me --bearer YOUR_TOKEN

# API key
apicli GET https://api.example.com/data --api-key YOUR_KEY

# Custom header
apicli GET https://api.example.com/users -H "Accept: application/json"

# JSON report output (for scripts/CI)
apicli GET https://jsonplaceholder.typicode.com/posts/1 --json

# Raw body only
apicli GET https://jsonplaceholder.typicode.com/posts/1 --raw

# Load request from file
apicli request GET https://example.com -f examples/sample-request.json
```

## Commands

| Command | Description |
|---------|-------------|
| `apicli <METHOD> <URL>` | Shorthand — send request + report |
| `apicli request <METHOD> <URL>` | Send HTTP request |
| `apicli check <METHOD> <URL>` | Diagnostic check (same as request) |

## Options

| Option | Description |
|--------|-------------|
| `-H, --header` | Request header (`Key: Value`), repeatable |
| `-d, --data` | Request body (JSON or `@file.json`) |
| `-b, --body-file` | Read body from file |
| `--bearer` | Bearer token |
| `--api-key` | API key value |
| `--api-key-header` | API key header name (default: `X-API-Key`) |
| `--basic` | Basic auth (`user:password`) |
| `-t, --timeout` | Timeout in ms (default: 30000) |
| `--no-follow` | Do not follow redirects |
| `-j, --json` | JSON report output |
| `--raw` | Raw response body only |
| `--no-report` | Skip report, show response only |
| `-v, --verbose` | Show response headers |
| `-f, --file` | Load request from JSON file |

## APICHECK Report

Every request produces a structured diagnostic report:

- **Request analysis** — endpoint type detection
- **Performance** — Excellent / Normal / Slow / Critical
- **Status code** — human-readable explanation
- **JSON validation** — parse check + pretty format
- **Authentication** — Bearer / API key analysis
- **Issues** — detected problems
- **Suggestions** — actionable fixes

## Request File Format

```json
{
  "method": "POST",
  "url": "https://api.example.com/users",
  "headers": { "Content-Type": "application/json" },
  "body": { "name": "Alice" },
  "bearer": "optional-token",
  "timeout": 15000
}
```

## Exit Codes

- `0` — Success (2xx response)
- `1` — Error (4xx, 5xx, network, timeout)

## Tests

```bash
npm test
```

## License

MIT
