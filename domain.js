const MULTI_LABEL_SUFFIXES = [
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
  'com.cn', 'net.cn', 'org.cn', 'gov.cn',
  'com.au', 'net.au', 'org.au',
  'co.jp', 'ne.jp', 'or.jp',
  'com.br', 'com.tw', 'com.hk', 'co.kr',
  'com.sg', 'co.in'
];

const FREE_TLDS = new Set(['tk', 'ml', 'ga', 'cf', 'gq']);
const RISKY_TLDS = new Set([
  'top', 'xyz', 'club', 'work', 'click', 'link', 'buzz', 'loan', 'rest',
  'cam', 'sbs', 'cyou', 'monster', 'lol', 'icu', 'vip', 'win', 'bid',
  'stream', 'download', 'men', 'date', 'review', 'faith', 'party',
  'science', 'racing', 'accountant', 'trade', 'webcam', 'zip', 'mov'
]);

const SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'ow.ly', 'cutt.ly',
  'shorturl.at', 'rebrand.ly', 'lnkd.in', 'rb.gy', 's.id', 't.cn', 'url.cn',
  'dwz.cn', 'w.url.cn', 'suo.im', 'urlshortener.com', 'tiny.cc', 'buff.ly'
]);

const DEFAULT_PORTS = { 'http:': '80', 'https:': '443' };

const BRAND_OFFICIAL = {
  paypal: 'paypal.com',
  apple: 'apple.com',
  microsoft: 'microsoft.com',
  google: 'google.com',
  gmail: 'google.com',
  youtube: 'youtube.com',
  facebook: 'facebook.com',
  instagram: 'instagram.com',
  whatsapp: 'whatsapp.com',
  telegram: 'telegram.org',
  github: 'github.com',
  alipay: 'alipay.com',
  taobao: 'taobao.com',
  tmall: 'tmall.com',
  jd: 'jd.com',
  wechat: 'weixin.qq.com',
  weixin: 'weixin.qq.com',
  qq: 'qq.com',
  tencent: 'tencent.com',
  baidu: 'baidu.com',
  douyin: 'douyin.com',
  tiktok: 'tiktok.com',
  bilibili: 'bilibili.com',
  alibaba: 'alibaba.com',
  amazon: 'amazon.com',
  netflix: 'netflix.com',
  steam: 'steampowered.com',
  binance: 'binance.com',
  okx: 'okx.com',
  icloud: 'icloud.com'
};

const SEVERITY_LABEL = {
  low: '提示',
  medium: '注意',
  high: '高风险',
  critical: '严重'
};

export function getRootDomain(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host) return '';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) return host;
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  const lastTwo = parts.slice(-2).join('.');
  if (MULTI_LABEL_SUFFIXES.includes(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

function matchesDomains(host, domains) {
  const h = String(host || '').toLowerCase();
  if (!h || !Array.isArray(domains)) return false;
  return domains.some((domain) => {
    const d = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    return d && (h === d || h.endsWith('.' + d));
  });
}

export function normalizeTarget(raw) {
  let text = String(raw || '').trim();
  if (!text) return { ok: false, error: '请输入域名或 URL' };
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(text)) {
    text = 'https://' + text;
  }
  let url;
  try {
    url = new URL(text);
  } catch (_) {
    return { ok: false, error: 'URL 格式不正确' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: '只支持 http/https 地址' };
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host.length > 253) return { ok: false, error: '域名无效' };
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
  const port = url.port || '';
  const defaultPort = DEFAULT_PORTS[url.protocol] || '';
  const unusualPort = Boolean(port && port !== defaultPort);
  const hasUserInfo = Boolean(url.username || url.password || /@/.test(text.split(/[/?#]/)[2] || ''));
  const isPunycode = host.startsWith('xn--') || /(^|\.)xn--/.test(host);
  const shortener = [...SHORTENERS].some((domain) => host === domain || host.endsWith('.' + domain));
  return {
    ok: true,
    url: url.href,
    raw: text,
    host,
    rootDomain: getRootDomain(host),
    protocol: url.protocol,
    port,
    unusualPort,
    hasUserInfo,
    isPunycode,
    shortener,
    isIp
  };
}

function makeFinding(id, severity, title, evidence, advice) {
  return {
    id: 'domain-' + id,
    severity,
    severityLabel: SEVERITY_LABEL[severity] || severity,
    category: '域名背景',
    title,
    evidence,
    advice
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRDAP(rootDomain) {
  try {
    const res = await fetchWithTimeout(
      `https://rdap.org/domain/${encodeURIComponent(rootDomain)}`,
      { headers: { Accept: 'application/rdap+json, application/json' } },
      9000
    );
    if (!res.ok) return { ok: false, error: `注册信息查询服务返回 HTTP ${res.status}` };
    const data = await res.json();
    const events = Array.isArray(data.events) ? data.events : [];
    const createdEvent = events.find((e) => /registration|registered|created/i.test(String(e.eventAction || '')));
    const expireEvent = events.find((e) => /expiration|expiry/i.test(String(e.eventAction || '')));
    const createdAt = createdEvent ? createdEvent.eventDate : null;
    const expiresAt = expireEvent ? expireEvent.eventDate : null;
    let ageDays = null;
    if (createdAt) {
      const ts = Date.parse(createdAt);
      if (!Number.isNaN(ts)) ageDays = Math.max(0, Math.floor((Date.now() - ts) / 86400000));
    }
    let registrar = '';
    if (Array.isArray(data.entities)) {
      for (const entity of data.entities) {
        if (!Array.isArray(entity.roles) || !entity.roles.includes('registrar')) continue;
        const vcard = entity.vcardArray;
        if (Array.isArray(vcard) && Array.isArray(vcard[1])) {
          for (const row of vcard[1]) {
            if (Array.isArray(row) && row[0] === 'fn' && row[3]) {
              registrar = String(row[3]);
              break;
            }
          }
        }
        if (!registrar && entity.handle) registrar = String(entity.handle);
        if (registrar) break;
      }
    }
    const statuses = Array.isArray(data.status) ? data.status.map(String) : [];
    const nameservers = Array.isArray(data.nameservers)
      ? data.nameservers.map((n) => n && n.ldhName).filter(Boolean)
      : [];
    return { ok: true, createdAt, expiresAt, ageDays, registrar, statuses, nameservers };
  } catch (error) {
    return { ok: false, error: String(error && error.name === 'AbortError' ? '超时' : error || '查询失败') };
  }
}

async function fetchHttpProbe(rootDomain) {
  const target = `https://${rootDomain}/`;
  try {
    const started = performance.now();
    const res = await fetchWithTimeout(target, { method: 'GET', redirect: 'follow', cache: 'no-store' }, 9000);
    const latencyMs = Math.round(performance.now() - started);
    const finalUrl = res.url || target;
    let finalProtocol = '';
    let finalHost = '';
    try {
      const u = new URL(finalUrl);
      finalProtocol = u.protocol;
      finalHost = u.hostname.toLowerCase();
    } catch (_) {
      /* ignore */
    }
    try {
      if (res.body && typeof res.body.cancel === 'function') res.body.cancel().catch(() => {});
    } catch (_) {
      /* ignore */
    }
    return { ok: true, status: res.status, finalUrl, finalProtocol, finalHost, latencyMs };
  } catch (error) {
    return {
      ok: false,
      error: String(error && error.name === 'AbortError' ? '连接超时' : error || '连接失败')
    };
  }
}

async function fetchUrlscan(rootDomain) {
  try {
    const res = await fetchWithTimeout(
      `https://urlscan.io/api/v1/search/?q=domain%3A${encodeURIComponent(rootDomain)}`,
      { headers: { Accept: 'application/json' }, cache: 'no-store' },
      9000
    );
    if (!res.ok) return { ok: false, error: `公开安全记录查询服务返回 HTTP ${res.status}` };
    const data = await res.json();
    const total = Number(data.total) || 0;
    let malicious = false;
    for (const item of Array.isArray(data.results) ? data.results.slice(0, 20) : []) {
      const verdicts = item.verdicts || {};
      if (
        (verdicts.overall && verdicts.overall.malicious) ||
        (verdicts.urlscan && verdicts.urlscan.malicious)
      ) {
        malicious = true;
        break;
      }
    }
    return { ok: true, total, malicious };
  } catch (error) {
    return { ok: false, error: String(error && error.name === 'AbortError' ? '超时' : error || '查询失败') };
  }
}

async function fetchCertInfo(rootDomain) {
  try {
    const res = await fetchWithTimeout(
      `https://crt.sh/?q=${encodeURIComponent(rootDomain)}&output=json`,
      { headers: { Accept: 'application/json' }, cache: 'no-store' },
      9000
    );
    if (!res.ok) return { ok: false, error: `证书查询服务返回 HTTP ${res.status}` };
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return { ok: true, entries: 0, latest: null };
    let latest = null;
    let latestTs = -Infinity;
    for (const entry of data) {
      if (!entry || !entry.not_after) continue;
      const ts = Date.parse(entry.not_after);
      if (!Number.isNaN(ts) && ts > latestTs) {
        latestTs = ts;
        latest = {
          notBefore: entry.not_before || '',
          notAfter: entry.not_after || '',
          issuer: entry.issuer_name || '',
          commonName: entry.common_name || ''
        };
      }
    }
    return { ok: true, entries: data.length, latest };
  } catch (error) {
    return { ok: false, error: String(error && error.name === 'AbortError' ? '超时' : error || '查询失败') };
  }
}

function ageText(ageDays) {
  if (ageDays === null || ageDays === undefined) return '未知';
  if (ageDays < 60) return `${ageDays} 天`;
  if (ageDays < 730) return `${Math.floor(ageDays / 30)} 个月`;
  const years = Math.floor(ageDays / 365);
  const months = Math.floor((ageDays % 365) / 30);
  return months > 0 ? `${years} 年 ${months} 个月` : `${years} 年`;
}

export async function buildDomainReport(input, settings = {}, options = {}) {
  const target = typeof input === 'string' ? normalizeTarget(input) : input;
  if (!target || !target.ok) {
    return { ok: false, error: (target && target.error) || '无效地址' };
  }

  const findings = [];
  const positives = [];
  let score = 0;
  let critical = false;
  const add = (id, severity, title, evidence, advice) => {
    findings.push(makeFinding(id, severity, title, evidence, advice));
  };

  const { host, rootDomain, protocol, isIp, unusualPort, hasUserInfo, isPunycode, shortener } = target;

  if (protocol === 'https:') {
    positives.push('目标地址使用 HTTPS');
  } else {
    score += 8;
    add('http', 'medium', '目标地址使用 HTTP', '输入地址不是 HTTPS，传输可能被中间人查看或篡改。', '优先使用 HTTPS 地址，不要在 HTTP 页面输入账号或个人信息。');
  }

  if (isIp) {
    score += 10;
    add('ip-literal', 'medium', '直接使用 IP 地址', '目标是 IP 地址，无法通过域名注册信息核对站点归属。', '确认该 IP 属于可信服务，不要在不熟悉的 IP 页面输入敏感信息。');
  }

  if (hasUserInfo) {
    score += 18;
    add('userinfo-obfuscation', 'high', 'URL 含 @ 混淆', `地址中的 @ 前内容可能是伪装：${target.raw ? target.raw.slice(0, 120) : '已隐藏'}。`, '不要被 @ 前的品牌名误导；只认真实域名（@ 后面的主机名），并核对是否为官方地址。');
  }

  if (unusualPort) {
    score += 8;
    add('unusual-port', 'medium', '使用非标准端口', `目标使用端口 ${target.port}，不是 ${protocol === 'https:' ? '443' : '80'}。`, '确认该服务确实需要这个端口；不要在不熟悉的非标准端口页面输入账号或支付信息。');
  }

  if (shortener) {
    score += 12;
    add('shortener', 'medium', '短链接可能隐藏真实目标', `目标域名属于常见短链接服务：${rootDomain}。`, '短链接可能跳转到未知网站；先在本地或官方渠道确认最终域名，再决定是否登录、下载或授权。');
  }

  if (isPunycode || /[^\x00-\x7f]/.test(host) || /[^\x00-\x7f]/.test(target.raw || '')) {
    score += 8;
    add('punycode', 'medium', '国际化/编码域名', `域名包含 punycode 或非 ASCII 字符${isPunycode ? '（xn-- 编码）' : ''}，可能被用于同形字仿冒。`, '仔细核对浏览器地址栏显示的实际域名和拼写，确认是否为官方网站。');
  }

  const hyphenCount = (host.match(/-/g) || []).length;
  const digitCount = (host.match(/\d/g) || []).length;
  if (host.length > 32 || hyphenCount >= 3 || digitCount >= 5) {
    score += 4;
    add('long-complex', 'low', '域名较长或含多个连字符/数字', `域名长度 ${host.length}，连字符 ${hyphenCount} 个，数字 ${digitCount} 个。`, '核对域名拼写和官方渠道，警惕仿冒域名。');
  }

  const tld = rootDomain.split('.').pop();
  if (FREE_TLDS.has(tld)) {
    score += 14;
    add('free-tld', 'high', '免费/高滥用顶级域', `根域名使用 .${tld}，该后缀常被用于临时站点或钓鱼站点。`, '不要在此类站点输入账号密码或支付信息；通过官方渠道再次核实。');
  } else if (RISKY_TLDS.has(tld)) {
    score += 4;
    add('risky-tld', 'low', '易被滥用的顶级域', `根域名使用 .${tld}，滥用率通常高于普通后缀，但不代表必然恶意。`, '结合域名年龄、证书和页面内容综合判断。');
  }

  for (const [brand, official] of Object.entries(BRAND_OFFICIAL)) {
    if (host.includes(brand) && rootDomain !== official) {
      score += 18;
      add('brand-spoof', 'high', '疑似品牌仿冒', `域名包含“${brand}”，但注册域名为 ${rootDomain}，不是官方 ${official}。`, '不要在仿冒品牌页面输入账号、验证码或支付信息。');
      break;
    }
  }

  const blocklist = settings.localBlocklist || [];
  if (matchesDomains(host, blocklist) || matchesDomains(rootDomain, blocklist)) {
    score += 50;
    critical = true;
    add('local-blocklist', 'critical', '命中本地黑名单', '该域名命中你配置的本地黑名单。', '立即停止访问，不要输入任何账号、密码或验证码。');
  }

  const enhancedRequested = Boolean(options.network && settings.enhancedQuery);
  let enhancedUsed = false;
  let rdap = null;
  let probe = null;
  let urlscan = null;
  let cert = null;

  if (enhancedRequested) {
    enhancedUsed = true;
    [rdap, probe, urlscan, cert] = await Promise.all([
      fetchRDAP(rootDomain),
      fetchHttpProbe(rootDomain),
      fetchUrlscan(rootDomain),
      fetchCertInfo(rootDomain)
    ]);

    if (rdap && rdap.ok) {
      if (rdap.ageDays !== null && rdap.ageDays !== undefined) {
        if (rdap.ageDays < 180) {
          score += 12;
          add('new-domain', 'medium', '域名注册不足 6 个月', `注册时间：${rdap.createdAt || '未知'}（约 ${ageText(rdap.ageDays)}）。`, '新注册域名被用于钓鱼或诈骗的比例较高，不要急着提交敏感信息。');
        } else if (rdap.ageDays < 365) {
          score += 6;
          add('young-domain', 'low', '域名注册不足 1 年', `注册时间：${rdap.createdAt || '未知'}（约 ${ageText(rdap.ageDays)}）。`, '较新的网站仍需谨慎，可查看备案、联系方式和历史评价。');
        } else {
          positives.push(`域名已注册约 ${ageText(rdap.ageDays)}`);
        }
      }
      if (rdap.registrar) positives.push(`注册商：${rdap.registrar}`);
      const badStatuses = (rdap.statuses || []).filter((s) => /clientHold|serverHold|pendingDelete|redemptionPeriod/i.test(s));
      if (badStatuses.length > 0) {
        score += 15;
        add('rdap-bad-status', 'high', '域名注册状态异常', `域名状态：${badStatuses.join('、')}`, '域名处于暂停或删除等异常状态，可能已被接管或停用。');
      }
    } else if (rdap) {
      positives.push('没有查到有效的域名注册信息（可能是后缀不支持或查询失败）');
    }

    if (probe && probe.ok) {
      if (probe.finalProtocol === 'https:') {
        positives.push(`HTTPS 首页可访问（${probe.latencyMs ?? '?'} ms）`);
      } else if (probe.finalProtocol === 'http:') {
        score += 10;
        add('redirect-http', 'medium', 'HTTPS 探测最终落到 HTTP', `访问 https://${rootDomain}/ 最终地址为 ${probe.finalUrl}。`, '不要在该站点输入敏感信息，直到确认其使用 HTTPS。');
      }
      if (probe.finalHost && getRootDomain(probe.finalHost) !== rootDomain) {
        score += 10;
        add('cross-domain-redirect', 'medium', '重定向到其他注册域名', `初始域名 ${rootDomain} 最终跳转到 ${probe.finalHost}。`, '核对跳转后的域名归属，不要随意在跳转后的陌生站点登录或支付。');
      }
      if (probe.status >= 400) {
        score += 2;
        add('http-error', 'low', '首页返回异常状态', `HTTPS 首页状态码 ${probe.status}。`, '确认地址是否正确，站点可能不可用或拒绝访问。');
      }
    } else if (probe) {
      score += 4;
      add('probe-failed', 'low', 'HTTPS 首页无法访问或超时', `探测 https://${rootDomain}/ 失败：${probe.error || '未知错误'}。`, '可能是网络/代理问题，也可能站点已下线；换网络或稍后再试。');
    }

    if (urlscan && urlscan.ok) {
      if (urlscan.malicious) {
        score += 25;
        add('urlscan-malicious', 'high', '公开安全记录发现恶意或可疑标记', '公开安全记录中包含恶意标记。', '不要访问或提交信息；结合其他安全工具交叉确认。');
      } else if (urlscan.total > 0) {
        positives.push(`公开安全记录有 ${urlscan.total} 条，未发现恶意标记`);
      } else {
        positives.push('暂时没有查到该域名的公开安全记录');
      }
    }

    if (cert && cert.ok && cert.latest) {
      const latest = cert.latest;
      const expireTs = Date.parse(latest.notAfter);
      if (!Number.isNaN(expireTs)) {
        const daysLeft = Math.floor((expireTs - Date.now()) / 86400000);
        if (daysLeft < 0) {
          score += 15;
          add('cert-expired', 'high', '证书已过期', `公开证书记录的有效期到：${latest.notAfter}`, '不要在该站点输入账号或支付信息；联系站点管理员更新证书。');
        } else if (daysLeft <= 14) {
          score += 8;
          add('cert-expiring', 'medium', '证书即将过期', `公开证书记录显示 ${daysLeft} 天后到期。`, '注意站点是否即将停用或被接管，必要时稍后再确认。');
        } else {
          positives.push(`证书有效期至 ${latest.notAfter}（约剩 ${daysLeft} 天）`);
        }
        if (latest.issuer) positives.push(`证书签发者：${latest.issuer}`);
      }
    } else if (cert) {
        positives.push('没有查到有效的证书记录');
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  let level = score >= 70 ? 'critical' : score >= 45 ? 'high' : score >= 20 ? 'medium' : 'low';
  if (critical) {
    level = 'critical';
    score = Math.max(score, 70);
  }

  const labels = { low: '低风险', medium: '中风险', high: '高风险', critical: '严重' };
  const ordered = { critical: 4, high: 3, medium: 2, low: 1 };
  findings.sort((a, b) => (ordered[b.severity] || 0) - (ordered[a.severity] || 0));
  const topFinding = findings[0] || null;
  let summary;
  if (findings.length === 0) {
    summary = '本机规则没有发现明显风险，可以先按正常方式访问；陌生网站仍然不要随便填写账号、密码或支付信息。';
  } else if (level === 'low') {
    summary = '整体风险较低，但有几个地方需要留意，访问时不要急着填写敏感信息。';
  } else if (level === 'medium') {
    summary = '有几点需要留意，建议先核实域名和证书，再决定是否输入账号、密码或手机号。';
  } else if (level === 'high') {
    summary = '风险较高，不建议在这个网站输入账号、密码、验证码或支付信息。';
  } else {
    summary = '风险很高，建议立即关闭页面，不要提交任何敏感信息。';
  }
  if (topFinding) summary += ` 主要关注：${topFinding.title}。`;

  return {
    ok: true,
    domain: host,
    rootDomain,
    inputUrl: target.url,
    protocol,
    isIp,
    checkedAt: Date.now(),
    enhancedUsed,
    score,
    level,
    label: labels[level],
    summary,
    findings,
    positives,
    info: {
      rdap: rdap ? rdap.ok ? { ageDays: rdap.ageDays, ageText: ageText(rdap.ageDays), createdAt: rdap.createdAt, expiresAt: rdap.expiresAt, registrar: rdap.registrar, statuses: rdap.statuses, nameservers: rdap.nameservers } : { error: rdap.error } : null,
      probe,
      urlscan,
      cert: cert && cert.latest ? cert.latest : cert && cert.error ? { error: cert.error } : null,
      enhancedRequested
    }
  };
}
