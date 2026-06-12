import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseHeaders, applyAuth } from '../src/http-client.js';

describe('parseHeaders', () => {
  it('parses multiline headers', () => {
    const headers = parseHeaders('Content-Type: application/json\nAccept: */*');
    assert.equal(headers['Content-Type'], 'application/json');
    assert.equal(headers.Accept, '*/*');
  });

  it('returns empty for undefined', () => {
    assert.deepEqual(parseHeaders(undefined), {});
  });
});

describe('applyAuth', () => {
  it('applies bearer token', () => {
    const headers = applyAuth({}, { bearer: 'secret-token' });
    assert.equal(headers.Authorization, 'Bearer secret-token');
  });

  it('applies api key', () => {
    const headers = applyAuth({}, { apiKey: 'key123', apiKeyHeader: 'X-API-Key' });
    assert.equal(headers['X-API-Key'], 'key123');
  });

  it('applies basic auth', () => {
    const headers = applyAuth({}, { basic: 'user:pass' });
    assert.match(headers.Authorization, /^Basic /);
  });
});
