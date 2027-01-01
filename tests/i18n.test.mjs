import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLanguage, localizeFinding } from '../i18n.js';

test('resolveLanguage falls back to navigator language', () => {
  assert.equal(resolveLanguage('en', 'zh-CN'), 'en');
  assert.equal(resolveLanguage('zh-CN', 'en-US'), 'zh-CN');
  assert.equal(resolveLanguage('auto', 'zh-CN'), 'zh-CN');
  assert.equal(resolveLanguage('auto', 'en-US'), 'en');
});

test('localizeFinding translates known findings and keeps unknown findings intact', () => {
  const finding = {
    id: 'email-form',
    severity: 'low',
    severityLabel: '提示',
    title: '页面包含邮箱输入框',
    evidence: '中文证据',
    advice: '中文建议'
  };
  const en = localizeFinding('en', finding);
  assert.equal(en.title, 'Email input field present');
  assert.equal(en.severityLabel, 'Info');
  assert.ok(en.advice.length > 0);
  assert.equal(localizeFinding('zh-CN', finding).title, finding.title);
  const unknown = { id: 'unknown-test', title: '保留' };
  assert.equal(localizeFinding('en', unknown).title, '保留');
});

test('automatic defaults use explicit region, then timezone, with saved choice first', () => {
  assert.equal(resolveLanguage('auto', 'en-CN', 'Europe/London'), 'zh-CN');
  assert.equal(resolveLanguage('auto', 'zh-Hans-CN', 'UTC'), 'zh-CN');
  assert.equal(resolveLanguage('auto', 'zh-US', 'Asia/Shanghai'), 'en');
  assert.equal(resolveLanguage('auto', 'de-DE', 'Europe/Berlin'), 'en');
  assert.equal(resolveLanguage('auto', 'en', 'Asia/Shanghai'), 'zh-CN');
  assert.equal(resolveLanguage('auto', 'zh', 'America/Toronto'), 'en');
  assert.equal(resolveLanguage('en', 'zh-CN', 'Asia/Shanghai'), 'en');
  assert.equal(resolveLanguage('zh-CN', 'en-US', 'America/New_York'), 'zh-CN');
});
