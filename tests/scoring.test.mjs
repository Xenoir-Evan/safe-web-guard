import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateScan, isLikelyProxiedSite } from '../scoring.js';

const baseScan = {
  host: 'example.com',
  protocol: 'https:',
  counts: { email: 0, phone: 0, code: 0, password: 0, username: 0 },
  forms: [],
  thirdPartyHosts: [],
  thirdPartyResourceCount: 0,
  mixedContent: { count: 0, samples: [] },
  thirdPartyLogin: [],
  ime: { used: false }
};

test('auto proxy mode uses only user-provided domains', () => {
  assert.equal(isLikelyProxiedSite('google.com', { proxyMode: 'auto', splitDomains: [] }), false);
  assert.equal(
    isLikelyProxiedSite('www.example.com', { proxyMode: 'auto', splitDomains: ['example.com'] }),
    true
  );
  assert.equal(
    isLikelyProxiedSite('x.com', { proxyMode: 'split', splitDomains: ['example.com'] }),
    false
  );
  assert.equal(isLikelyProxiedSite('x.com', { proxyMode: 'global' }), true);
  assert.equal(isLikelyProxiedSite('x.com', { proxyMode: 'direct' }), false);
});

test('normal form fields are low-weight privacy hints, not medium/high risk', () => {
  const scan = {
    ...baseScan,
    counts: { email: 1, phone: 1, code: 1, password: 1, username: 1 }
  };
  const report = evaluateScan(scan, null, null, { proxyMode: 'auto', splitDomains: [] });
  assert.equal(report.level, 'low');
  assert.ok(report.score < 20, `score should stay below medium: ${report.score}`);
  assert.ok(report.scores.security.score < 20);
  assert.ok(report.scores.privacy.score < 20);
  assert.ok(report.findings.every((finding) => finding.severity === 'low'));
});

test('HTTPS page with sensitive form on HTTP is critical and security-scored', () => {
  const scan = {
    ...baseScan,
    protocol: 'http:',
    counts: { email: 1, phone: 0, code: 0, password: 1, username: 0 }
  };
  const report = evaluateScan(scan, null, null, { proxyMode: 'auto', splitDomains: [] });
  assert.equal(report.level, 'critical');
  assert.ok(report.scores.security.score >= 70);
  assert.ok(report.findings.some((finding) => finding.id === 'insecure-http-sensitive'));
});

test('WebRTC mismatch is not scored as a proxy leak without a proxy-marked site', () => {
  const env = {
    checkedAt: Date.now(),
    exitIp: '203.0.113.10',
    webrtcIps: ['198.51.100.7'],
    leak: true,
    latencyMs: 100,
    jitterMs: 10,
    failCount: 0
  };
  const noProxy = evaluateScan(baseScan, null, env, { proxyMode: 'auto', splitDomains: [] });
  assert.equal(noProxy.stats.webrtcLeakRelevant, false);
  assert.equal(noProxy.stats.webrtcIpMismatch, true);
  assert.equal(noProxy.findings.some((finding) => finding.id === 'webrtc-leak'), false);

  const withProxy = evaluateScan(baseScan, null, env, {
    proxyMode: 'split',
    splitDomains: ['example.com']
  });
  assert.equal(withProxy.stats.webrtcLeakRelevant, true);
  assert.ok(withProxy.findings.some((finding) => finding.id === 'webrtc-leak'));
});

test('tracker stats include category, hosts and request count', () => {
  const scan = {
    ...baseScan,
    thirdPartyHosts: [
      { host: 'www.google-analytics.com', count: 3 },
      { host: 'doubleclick.net', count: 2 }
    ]
  };
  const report = evaluateScan(scan, null, null, { proxyMode: 'auto', splitDomains: [] });
  const names = report.stats.trackers.map((tracker) => tracker.name);
  assert.deepEqual(names.sort(), ['Google Analytics', 'Google DoubleClick'].sort());
  assert.ok(report.stats.trackers.every((tracker) => tracker.category));
});
