import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');

test('manifest version is semver and documented in CHANGELOG', () => {
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.ok(
    changelog.includes(`[${manifest.version}]`),
    `CHANGELOG.md must contain [${manifest.version}]`
  );
  assert.equal(manifest.manifest_version, 3);
});

test('manifest keeps host permissions optional and least-privilege defaults', () => {
  assert.deepEqual(manifest.host_permissions, []);
  assert.ok(Array.isArray(manifest.optional_host_permissions));
  assert.ok(manifest.optional_host_permissions.includes('https://*/*'));
  assert.ok(Array.isArray(manifest.permissions));
  for (const permission of ['storage', 'sidePanel', 'activeTab', 'scripting', 'declarativeNetRequest']) {
    assert.ok(manifest.permissions.includes(permission), `missing ${permission}`);
  }
  assert.ok(!manifest.permissions.includes('<all_urls>'));
});

test('removed hover-tip artifacts are not packaged as runtime files', () => {
  assert.equal(existsSync(join(root, 'content', 'link-guard.js')), false);
  assert.equal(existsSync(join(root, 'content', 'warning.js')), true);
});
