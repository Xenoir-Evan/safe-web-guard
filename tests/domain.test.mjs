import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTarget, buildDomainReport } from '../domain.js';

const settings = { enhancedQuery: false, localBlocklist: [] };

test('normalizeTarget detects userinfo, unusual port, shortener and punycode', () => {
  const userInfo = normalizeTarget('https://paypal.com@evil.example/path');
  assert.equal(userInfo.ok, true);
  assert.equal(userInfo.host, 'evil.example');
  assert.equal(userInfo.hasUserInfo, true);

  const port = normalizeTarget('http://192.168.1.10:8080/login');
  assert.equal(port.isIp, true);
  assert.equal(port.unusualPort, true);
  assert.equal(port.port, '8080');

  const short = normalizeTarget('https://bit.ly/abc');
  assert.equal(short.shortener, true);

  const idn = normalizeTarget('https://xn--pypal-4ve.com/');
  assert.equal(idn.isPunycode, true);
});

test('local domain precheck explains offline URL heuristics', async () => {
  const report = await buildDomainReport('https://paypal.com@evil.example/', settings, {
    network: false
  });
  assert.equal(report.ok, true);
  assert.equal(report.enhancedUsed, false);
  const ids = report.findings.map((finding) => finding.id);
  assert.ok(ids.includes('domain-userinfo-obfuscation'));
});

test('shortener and unusual port are local findings', async () => {
  const short = await buildDomainReport('https://bit.ly/abc', settings, { network: false });
  assert.ok(short.findings.some((finding) => finding.id === 'domain-shortener'));

  const port = await buildDomainReport('http://192.168.1.10:8080/', settings, { network: false });
  assert.ok(port.findings.some((finding) => finding.id === 'domain-unusual-port'));
  assert.ok(port.findings.some((finding) => finding.id === 'domain-ip-literal'));
});

test('brand spoof remains local and explainable', async () => {
  const report = await buildDomainReport('https://paypal-login.example/', settings, {
    network: false
  });
  assert.ok(report.findings.some((finding) => finding.id === 'domain-brand-spoof'));
  assert.ok(report.findings.every((finding) => finding.advice));
});
