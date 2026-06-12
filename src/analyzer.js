/**
 * APICHECK diagnostic report generator.
 */

const STATUS_EXPLANATIONS = {
  200: '200 OK — Request succeeded',
  201: '201 Created — Resource created successfully',
  204: '204 No Content — Success with empty body',
  301: '301 Moved Permanently — Resource permanently redirected',
  302: '302 Found — Temporary redirect',
  304: '304 Not Modified — Cached version is valid',
  400: '400 Bad Request — Invalid request syntax or parameters',
  401: '401 Unauthorized — Authentication required or invalid',
  403: '403 Forbidden — Authenticated but not permitted',
  404: '404 Not Found — Endpoint or resource does not exist',
  405: '405 Method Not Allowed — HTTP method not supported',
  408: '408 Request Timeout — Server timed out waiting',
  409: '409 Conflict — Request conflicts with current state',
  422: '422 Unprocessable Entity — Validation failed',
  429: '429 Too Many Requests — Rate limit exceeded',
  500: '500 Internal Server Error — Server-side failure',
  502: '502 Bad Gateway — Upstream server error',
  503: '503 Service Unavailable — Server temporarily down',
  504: '504 Gateway Timeout — Upstream server timeout',
};

/**
 * Classify response time performance.
 * @param {number} ms
 */
export function classifyPerformance(ms) {
  if (ms < 200) return { label: 'Excellent', detail: `${ms}ms — Excellent (<200ms)` };
  if (ms < 800) return { label: 'Normal', detail: `${ms}ms — Normal (200–800ms)` };
  if (ms < 2000) return { label: 'Slow', detail: `${ms}ms — Slow (800–2000ms)` };
  return { label: 'Critical', detail: `${ms}ms — Critical (>2000ms)` };
}

/**
 * Detect endpoint type from URL and method.
 * @param {string} method
 * @param {string} url
 */
export function detectEndpointType(method, url) {
  const lower = url.toLowerCase();
  const m = method.toUpperCase();

  if (/auth|login|token|oauth|signin|signup/.test(lower)) return 'Authentication';
  if (/health|ping|ready|live|healthcheck/.test(lower)) return 'Health Check';
  if (/\/status\/?$|\/status\/(?:ok|health)/.test(lower)) return 'Health Check';
  if (/search|query/.test(lower)) return 'Search / Query';
  if (/upload|download|file|media/.test(lower)) return 'File / Media';
  if (/webhook|callback|notify/.test(lower)) return 'Webhook / Callback';
  if (m === 'GET') return 'Data Fetch (REST)';
  if (m === 'POST') return 'Resource Create / Action (REST)';
  if (m === 'PUT' || m === 'PATCH') return 'Resource Update (REST)';
  if (m === 'DELETE') return 'Resource Delete (REST)';
  return 'REST API';
}

/**
 * Analyze authentication from request headers and response.
 * @param {Record<string,string>} requestHeaders
 * @param {import('./types.js').HttpResult} result
 */
export function analyzeAuth(requestHeaders, result) {
  const findings = [];
  const authHeader = requestHeaders.Authorization || requestHeaders.authorization;
  const apiKeyHeaders = ['X-API-Key', 'x-api-key', 'Api-Key', 'api-key'];
  const apiKey = apiKeyHeaders.map((h) => requestHeaders[h]).find(Boolean);

  if (!authHeader && !apiKey) {
    findings.push('No authentication headers sent');
  }

  if (authHeader) {
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      if (!token || token === 'null' || token === 'undefined') {
        findings.push('Bearer token is empty or invalid');
      } else if (token.length < 10) {
        findings.push('Bearer token appears too short');
      } else {
        findings.push(`Bearer token present (${token.slice(0, 8)}…)`);
      }
    } else if (authHeader.startsWith('Basic ')) {
      findings.push('Basic authentication header present');
    } else {
      findings.push('Custom Authorization header present');
    }
  }

  if (apiKey) {
    findings.push(`API key header present (${String(apiKey).slice(0, 6)}…)`);
  }

  if (result.status === 401) {
    findings.push('Server returned 401 — credentials missing, expired, or invalid');
  }

  if (result.status === 403) {
    findings.push('Server returned 403 — authenticated but insufficient permissions');
  }

  if (findings.length === 0) {
    return 'Not provided';
  }

  return findings.join('; ');
}

/**
 * Validate JSON response structure.
 * @param {import('./types.js').HttpResult} result
 */
export function validateResponse(result) {
  const lines = [];

  if (result.error) {
    lines.push(`Network error: ${result.error}`);
    return lines.join('\n');
  }

  if (!result.rawBody || result.rawBody.trim() === '') {
    lines.push('Empty response body');
    return lines.join('\n');
  }

  if (result.jsonValid && result.parsedBody !== null) {
    lines.push('JSON: Valid');
    lines.push('');
    lines.push(JSON.stringify(result.parsedBody, null, 2));

    const issues = findJsonIssues(result.parsedBody);
    if (issues.length > 0) {
      lines.push('');
      lines.push('Structure notes:');
      for (const issue of issues) {
        lines.push(`  - ${issue}`);
      }
    }
  } else if (looksLikeJson(result.rawBody)) {
    lines.push('JSON: Invalid — malformed structure');
    lines.push('');
    lines.push(result.rawBody.slice(0, 2000));
  } else {
    lines.push(`Non-JSON response (${result.contentType || 'unknown content-type'})`);
    lines.push('');
    const preview = result.rawBody.length > 2000
      ? result.rawBody.slice(0, 2000) + '\n… (truncated)'
      : result.rawBody;
    lines.push(preview);
  }

  return lines.join('\n');
}

function looksLikeJson(text) {
  const trimmed = text.trim();
  return (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  );
}

/**
 * @param {unknown} data
 * @param {string} [path]
 * @returns {string[]}
 */
function findJsonIssues(data, path = 'root') {
  const issues = [];

  if (data === null) {
    issues.push(`${path}: null value`);
    return issues;
  }

  if (Array.isArray(data)) {
    if (data.length === 0) issues.push(`${path}: empty array`);
    data.forEach((item, i) => {
      issues.push(...findJsonIssues(item, `${path}[${i}]`));
    });
    return issues;
  }

  if (typeof data === 'object') {
    const keys = Object.keys(data);
    if (keys.length === 0) issues.push(`${path}: empty object`);

    for (const key of keys) {
      const value = data[key];
      if (value === null) {
        issues.push(`${path}.${key}: null`);
      } else if (value === '') {
        issues.push(`${path}.${key}: empty string`);
      } else if (typeof value === 'object') {
        issues.push(...findJsonIssues(value, `${path}.${key}`));
      }
    }
  }

  return issues.slice(0, 10);
}

/**
 * Collect issues from request/response.
 */
export function detectIssues(result, requestHeaders, requestBody) {
  const issues = [];

  if (result.error) {
    issues.push(`Request failed: ${result.error}`);
  }

  if (result.status === 0) {
    issues.push('No HTTP response received');
  }

  if (result.status >= 400) {
    issues.push(`HTTP error status: ${result.status} ${result.statusText}`);
  }

  const perf = classifyPerformance(result.responseTimeMs);
  if (perf.label === 'Slow' || perf.label === 'Critical') {
    issues.push(`Slow response: ${result.responseTimeMs}ms`);
  }

  if (result.rawBody && looksLikeJson(result.rawBody) && !result.jsonValid) {
    issues.push('Response looks like JSON but failed to parse');
  }

  const authHeader = requestHeaders.Authorization || requestHeaders.authorization;
  const hasApiKey = ['X-API-Key', 'x-api-key', 'Api-Key'].some((h) => requestHeaders[h]);

  if ((result.status === 401 || result.status === 403) && !authHeader && !hasApiKey) {
    issues.push('Auth-related error but no credentials were sent');
  }

  if (result.status === 404) {
    issues.push('Endpoint not found — verify URL path and API version');
  }

  if (result.status >= 500) {
    issues.push('Server-side error — retry later or check server logs');
  }

  if (['POST', 'PUT', 'PATCH'].includes(result.method) && !requestBody) {
    issues.push(`${result.method} request sent without body`);
  }

  if (result.redirected && result.status >= 300 && result.status < 400) {
    issues.push(`Request was redirected to: ${result.url}`);
  }

  return issues;
}

/**
 * Generate smart suggestions.
 */
export function generateSuggestions(result, requestHeaders, options = {}) {
  const suggestions = [];

  if (result.error?.includes('timed out')) {
    suggestions.push(`Increase timeout with --timeout (current: ${options.timeout || 30000}ms)`);
    suggestions.push('Check if the server is reachable and not overloaded');
  }

  if (result.error && !result.error.includes('timed out')) {
    suggestions.push('Verify URL, DNS, SSL certificate, and network connectivity');
    suggestions.push('Try curl or browser to compare behavior');
  }

  if (result.status === 401) {
    suggestions.push('Add --bearer <token> or --api-key <key>');
    suggestions.push('Check if token is expired or scoped correctly');
  }

  if (result.status === 403) {
    suggestions.push('Verify API key permissions and account role');
  }

  if (result.status === 404) {
    suggestions.push('Double-check base URL, path, and API version prefix');
    suggestions.push('Confirm the HTTP method matches API documentation');
  }

  if (result.status === 400 || result.status === 422) {
    suggestions.push('Validate request body schema against API docs');
    suggestions.push('Ensure Content-Type header matches body format');
  }

  if (result.status === 429) {
    suggestions.push('Implement rate limiting / backoff before retrying');
  }

  if (result.status >= 500) {
    suggestions.push('Retry with exponential backoff');
    suggestions.push('Check server status page or contact API provider');
  }

  const perf = classifyPerformance(result.responseTimeMs);
  if (perf.label === 'Slow' || perf.label === 'Critical') {
    suggestions.push('Profile server-side latency or add caching');
    suggestions.push('Check payload size and pagination parameters');
  }

  if (result.rawBody && looksLikeJson(result.rawBody) && !result.jsonValid) {
    suggestions.push('Response may be truncated or contain invalid JSON — inspect raw output');
  }

  const contentType = requestHeaders['Content-Type'] || requestHeaders['content-type'];
  if (options.body && !contentType) {
    suggestions.push('Set Content-Type explicitly: --header "Content-Type: application/json"');
  }

  if (suggestions.length === 0 && result.ok) {
    suggestions.push('Request completed successfully — no action needed');
  }

  return suggestions;
}

/**
 * Build full APICHECK report.
 */
export function buildReport({
  method,
  url,
  result,
  requestHeaders = {},
  requestBody,
  options = {},
}) {
  const statusExplanation =
    STATUS_EXPLANATIONS[result.status] ||
    (result.status
      ? `${result.status} ${result.statusText}`
      : `${result.statusText || 'No response'}`);

  const perf = classifyPerformance(result.responseTimeMs);
  const endpointType = detectEndpointType(method, url);
  const issues = detectIssues(result, requestHeaders, requestBody);
  const suggestions = generateSuggestions(result, requestHeaders, options);

  const lines = [
    '### 🧪 API CHECK REPORT',
    '',
    '**Endpoint:**',
    `${method.toUpperCase()} ${url}`,
    `Type: ${endpointType}`,
    '',
    '**Status:**',
    statusExplanation,
    '',
    '**Response Time:**',
    perf.detail,
    '',
    '**Response Validation:**',
    validateResponse(result),
    '',
    '**Authentication:**',
    analyzeAuth(requestHeaders, result),
    '',
    '**Issues Detected:**',
    ...(issues.length ? issues.map((i) => `- ${i}`) : ['- None']),
    '',
    '**Suggestions:**',
    ...suggestions.map((s) => `- ${s}`),
    '',
    '---',
  ];

  return lines.join('\n');
}

/**
 * JSON output for scripting.
 */
export function buildReportJson({ method, url, result, requestHeaders, requestBody, options }) {
  return {
    endpoint: { method: method.toUpperCase(), url, type: detectEndpointType(method, url) },
    status: {
      code: result.status,
      text: result.statusText,
      explanation:
        STATUS_EXPLANATIONS[result.status] || `${result.status} ${result.statusText}`,
      ok: result.ok,
    },
    responseTime: {
      ms: result.responseTimeMs,
      ...classifyPerformance(result.responseTimeMs),
    },
    response: {
      headers: result.headers,
      body: result.parsedBody ?? result.rawBody,
      jsonValid: result.jsonValid,
      contentType: result.contentType,
    },
    authentication: analyzeAuth(requestHeaders, result),
    issues: detectIssues(result, requestHeaders, requestBody),
    suggestions: generateSuggestions(result, requestHeaders, options),
    error: result.error || null,
  };
}
