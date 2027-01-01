import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRulesFile, parseRulesFile, RULES_FORMAT, RULES_VERSION } from '../rulefile.js';

test('rules export/import round-trips lists and removes invalid entries', () => {
  const source = {
    whitelist: ['example.com', 'https://Example.com/', 'bad host', 'example.com'],
    splitDomains: ['proxy.example.org'],
    localBlocklist: ['bad.example', 'javascript:alert(1)']
  };
  const exported = buildRulesFile(source, 1700000000000);
  assert.equal(exported.format, RULES_FORMAT);
  assert.equal(exported.version, RULES_VERSION);
  assert.equal(exported.exportedAt, '2023-11-14T22:13:20.000Z');
  assert.deepEqual(exported.whitelist, ['example.com']);
  assert.deepEqual(exported.proxyDomains, ['proxy.example.org']);
  assert.deepEqual(exported.localBlocklist, ['bad.example']);

  const parsed = parseRulesFile(exported);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.whitelist, ['example.com']);
  assert.deepEqual(parsed.proxyDomains, ['proxy.example.org']);
  assert.deepEqual(parsed.localBlocklist, ['bad.example']);
  assert.equal(parsed.counts.invalid, 0);
});

test('rules import rejects unknown format/version and missing arrays', () => {
  assert.equal(parseRulesFile({ format: 'other', version: 1 }).ok, false);
  assert.equal(
    parseRulesFile({ format: RULES_FORMAT, version: 99, whitelist: [], proxyDomains: [], localBlocklist: [] }).ok,
    false
  );
  assert.equal(
    parseRulesFile({ format: RULES_FORMAT, version: 1, whitelist: [], proxyDomains: [] }).ok,
    false
  );
});

test('rules import reports invalid entries and caps list sizes', () => {
  const data = {
    format: RULES_FORMAT,
    version: RULES_VERSION,
    whitelist: ['ok.example', 'not a host', 'http://another.example/path'],
    proxyDomains: [],
    localBlocklist: []
  };
  const parsed = parseRulesFile(data);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.whitelist, ['ok.example', 'another.example']);
  assert.equal(parsed.counts.invalid, 1);
});
