import { readFile } from 'node:fs/promises';

/**
 * Read and parse body from string, @file, or JSON.
 * @param {string|undefined} body
 */
export async function resolveBody(body) {
  if (body === undefined || body === null || body === '') {
    return undefined;
  }

  const trimmed = String(body).trim();

  if (trimmed.startsWith('@')) {
    const filePath = trimmed.slice(1);
    const content = await readFile(filePath, 'utf8');
    return tryParseJson(content.trim()) ?? content;
  }

  return tryParseJson(trimmed) ?? trimmed;
}

/**
 * @param {string} text
 */
function tryParseJson(text) {
  if (
    (text.startsWith('{') && text.endsWith('}')) ||
    (text.startsWith('[') && text.endsWith(']'))
  ) {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Load request definition from JSON file.
 * @param {string} filePath
 */
export async function loadRequestFile(filePath) {
  const content = await readFile(filePath, 'utf8');
  const data = JSON.parse(content);

  if (!data.url) {
    throw new Error('Request file must include "url" field');
  }

  return {
    method: data.method || 'GET',
    url: data.url,
    headers: data.headers || {},
    body: data.body,
    timeout: data.timeout,
    bearer: data.bearer,
    apiKey: data.apiKey,
    apiKeyHeader: data.apiKeyHeader,
    basic: data.basic,
  };
}
