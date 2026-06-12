import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyPerformance,
  detectEndpointType,
  buildReport,
  detectIssues,
} from '../src/analyzer.js';

describe('classifyPerformance', () => {
  it('classifies excellent', () => {
    assert.equal(classifyPerformance(100).label, 'Excellent');
  });

  it('classifies normal', () => {
    assert.equal(classifyPerformance(500).label, 'Normal');
  });

  it('classifies slow', () => {
    assert.equal(classifyPerformance(1500).label, 'Slow');
  });

  it('classifies critical', () => {
    assert.equal(classifyPerformance(3000).label, 'Critical');
  });
});

describe('detectEndpointType', () => {
  it('detects auth endpoints', () => {
    assert.equal(detectEndpointType('POST', 'https://api.example.com/auth/login'), 'Authentication');
  });

  it('detects GET fetch', () => {
    assert.equal(detectEndpointType('GET', 'https://api.example.com/users'), 'Data Fetch (REST)');
  });
});

describe('buildReport', () => {
  it('generates report structure', () => {
    const report = buildReport({
      method: 'GET',
      url: 'https://api.example.com/users',
      result: {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: {},
        rawBody: '{"id":1}',
        parsedBody: { id: 1 },
        jsonValid: true,
        contentType: 'application/json',
        responseTimeMs: 150,
        url: 'https://api.example.com/users',
        method: 'GET',
      },
      requestHeaders: {},
    });

    assert.match(report, /API CHECK REPORT/);
    assert.match(report, /200 OK/);
    assert.match(report, /Excellent/);
  });
});

describe('detectIssues', () => {
  it('flags 401 without auth', () => {
    const issues = detectIssues(
      {
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        rawBody: '',
        parsedBody: null,
        jsonValid: false,
        contentType: '',
        responseTimeMs: 100,
        url: 'https://api.example.com',
        method: 'GET',
      },
      {},
      undefined
    );

    assert.ok(issues.some((i) => i.includes('401')));
  });
});
