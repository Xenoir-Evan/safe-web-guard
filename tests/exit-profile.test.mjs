import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIpProfileUrl, classifyExitType, isIpProfileOk } from '../exit-profile.js';

test('buildIpProfileUrl requests only the exit profile fields', () => {
  const url = buildIpProfileUrl('140.238.50.134');
  assert.match(url, /^http:\/\/ip-api\.com\/json\/140\.238\.50\.134\?fields=/);
  assert.match(url, /hosting/);
  assert.match(url, /proxy/);
  assert.match(url, /as/);
});

test('classifyExitType labels hosting and proxy exits', () => {
  assert.equal(classifyExitType({ status: 'success', query: '140.238.50.134', hosting: true, proxy: true }), '机房 IP / 代理/VPN');
  assert.equal(classifyExitType({ status: 'success', query: '1.2.3.4', hosting: false, proxy: false, mobile: false }), '普通/住宅网络');
  assert.equal(classifyExitType({ status: 'fail' }), '未知');
});

test('isIpProfileOk rejects failed profile lookups', () => {
  assert.equal(isIpProfileOk({ status: 'fail' }), false);
  assert.equal(isIpProfileOk({ status: 'success', query: '1.2.3.4' }), true);
});
