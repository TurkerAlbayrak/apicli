/**
 * HTTP client with timing, header parsing, and error handling.
 */

const DEFAULT_TIMEOUT = 30_000;

/**
 * Parse header string "Key: Value" or JSON object into headers map.
 * @param {string|Record<string,string>|undefined} input
 * @returns {Record<string,string>}
 */
export function parseHeaders(input) {
  if (!input) return {};

  if (typeof input === 'object') {
    return Object.fromEntries(
      Object.entries(input).map(([k, v]) => [k, String(v)])
    );
  }

  const headers = {};
  const lines = String(input).split(/[\r\n]+/).filter(Boolean);

  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key) headers[key] = value;
  }

  return headers;
}

/**
 * Apply auth options to headers.
 * @param {Record<string,string>} headers
 * @param {{ bearer?: string, apiKey?: string, apiKeyHeader?: string, basic?: string }} auth
 */
export function applyAuth(headers, auth = {}) {
  const result = { ...headers };

  if (auth.bearer) {
    result.Authorization = `Bearer ${auth.bearer}`;
  }

  if (auth.apiKey) {
    const headerName = auth.apiKeyHeader || 'X-API-Key';
    result[headerName] = auth.apiKey;
  }

  if (auth.basic) {
    const encoded = Buffer.from(auth.basic, 'utf8').toString('base64');
    result.Authorization = `Basic ${encoded}`;
  }

  return result;
}

/**
 * Execute an HTTP request.
 * @param {object} options
 * @returns {Promise<import('./types.js').HttpResult>}
 */
export async function executeRequest(options) {
  const {
    method = 'GET',
    url,
    headers = {},
    body,
    timeout = DEFAULT_TIMEOUT,
    followRedirects = true,
  } = options;

  if (!url) {
    throw new Error('URL is required');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  const fetchOptions = {
    method: method.toUpperCase(),
    headers: { ...headers },
    signal: controller.signal,
    redirect: followRedirects ? 'follow' : 'manual',
  };

  if (body !== undefined && body !== null && body !== '') {
    const upperMethod = fetchOptions.method;
    if (!['GET', 'HEAD'].includes(upperMethod)) {
      if (typeof body === 'object') {
        fetchOptions.body = JSON.stringify(body);
        if (!fetchOptions.headers['Content-Type'] && !fetchOptions.headers['content-type']) {
          fetchOptions.headers['Content-Type'] = 'application/json';
        }
      } else {
        fetchOptions.body = String(body);
      }
    }
  }

  const start = performance.now();

  try {
    const response = await fetch(url, fetchOptions);
    const elapsed = Math.round(performance.now() - start);

    const responseHeaders = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    const contentType = response.headers.get('content-type') || '';
    let rawBody = await response.text();

    let parsedBody = null;
    let jsonValid = false;

    if (rawBody) {
      if (contentType.includes('application/json') || looksLikeJson(rawBody)) {
        try {
          parsedBody = JSON.parse(rawBody);
          jsonValid = true;
        } catch {
          jsonValid = false;
        }
      }
    }

    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
      rawBody,
      parsedBody,
      jsonValid,
      contentType,
      responseTimeMs: elapsed,
      url: response.url,
      method: fetchOptions.method,
      redirected: response.redirected,
    };
  } catch (error) {
    const elapsed = Math.round(performance.now() - start);

    if (error.name === 'AbortError') {
      return {
        ok: false,
        status: 0,
        statusText: 'Timeout',
        headers: {},
        rawBody: '',
        parsedBody: null,
        jsonValid: false,
        contentType: '',
        responseTimeMs: elapsed,
        url,
        method: fetchOptions.method,
        error: `Request timed out after ${timeout}ms`,
      };
    }

    return {
      ok: false,
      status: 0,
      statusText: 'Network Error',
      headers: {},
      rawBody: '',
      parsedBody: null,
      jsonValid: false,
      contentType: '',
      responseTimeMs: elapsed,
      url,
      method: fetchOptions.method,
      error: error.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

function looksLikeJson(text) {
  const trimmed = text.trim();
  return (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  );
}
