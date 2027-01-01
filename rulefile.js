export const RULES_FORMAT = 'safe-web-guard-rules';
export const RULES_VERSION = 1;

function cleanHost(value) {
  const host = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (!host || host.length > 253) return '';
  if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host)) return '';
  return host;
}

function cleanList(value, max) {
  if (!Array.isArray(value)) return [];
  const result = [];
  const seen = new Set();
  for (const item of value) {
    const host = cleanHost(item);
    if (!host || seen.has(host)) continue;
    seen.add(host);
    result.push(host);
    if (result.length >= max) break;
  }
  return result;
}

export function buildRulesFile(settings = {}, now = Date.now()) {
  return {
    format: RULES_FORMAT,
    version: RULES_VERSION,
    exportedAt: new Date(now).toISOString(),
    whitelist: cleanList(settings.whitelist, 500),
    proxyDomains: cleanList(settings.splitDomains, 200),
    localBlocklist: cleanList(settings.localBlocklist, 500)
  };
}

export function parseRulesFile(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: '规则文件不是 JSON 对象' };
  if (data.format !== RULES_FORMAT) return { ok: false, error: `无法识别的规则格式：${String(data.format || '')}` };
  if (Number(data.version) !== RULES_VERSION) {
    return { ok: false, error: `不支持的规则版本：${String(data.version || '')}` };
  }
  if (!Array.isArray(data.whitelist) || !Array.isArray(data.proxyDomains) || !Array.isArray(data.localBlocklist)) {
    return { ok: false, error: '规则文件缺少 whitelist / proxyDomains / localBlocklist 数组' };
  }
  const whitelist = cleanList(data.whitelist, 500);
  const proxyDomains = cleanList(data.proxyDomains, 200);
  const localBlocklist = cleanList(data.localBlocklist, 500);
  const invalidCount =
    data.whitelist.length - whitelist.length +
    data.proxyDomains.length - proxyDomains.length +
    data.localBlocklist.length - localBlocklist.length;
  return {
    ok: true,
    whitelist,
    proxyDomains,
    localBlocklist,
    counts: {
      whitelist: whitelist.length,
      proxyDomains: proxyDomains.length,
      localBlocklist: localBlocklist.length,
      invalid: invalidCount
    }
  };
}
