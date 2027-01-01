import { LEVELS, matchTracker, TRACKER_CATEGORIES } from './rules.js';

function matchesDomains(host, domains) {
  if (!host || !Array.isArray(domains) || domains.length === 0) return false;
  return domains.some((domain) => host === domain || host.endsWith('.' + domain));
}

export function isLikelyProxiedSite(host, settings = {}) {
  const h = String(host || '').toLowerCase();
  if (!h) return false;
  const mode = settings.proxyMode || 'auto';
  if (mode === 'direct') return false;
  if (mode === 'global') return true;
  const custom = [];
  if (Array.isArray(settings.splitDomains)) {
    for (const item of settings.splitDomains) {
      const cleaned = String(item || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (cleaned) custom.push(cleaned);
    }
  }
  // auto 模式只使用用户明确填写的代理域名，不内置任何站点名单，
  // 避免对直连站点或不同用户的代理配置产生误判。
  return matchesDomains(h, custom);
}

const SEVERITY_LABEL = {
  low: '提示',
  medium: '注意',
  high: '高风险',
  critical: '严重'
};

const SEVERITY_ORDER = { critical: 4, high: 3, medium: 2, low: 1 };

const DIMENSION_DEFS = [
  { id: 'identity', label: '表单隐私', group: 'privacy', categories: ['身份信息', '账号凭据', '账号登录'] },
  { id: 'transport', label: '传输安全', group: 'security', categories: ['传输安全', '表单去向'] },
  { id: 'thirdparty', label: '第三方资源', group: 'privacy', categories: ['第三方资源', '第三方追踪', '网络请求'] },
  { id: 'network', label: '网络环境', group: 'security', categories: ['本机环境', '网络环境'] },
  { id: 'domain', label: '域名背景', group: 'security', categories: ['域名背景'] }
];

const DIMENSION_SEVERITY_POINTS = { low: 4, medium: 10, high: 20, critical: 35 };
const SECURITY_CATEGORIES = new Set(['传输安全', '表单去向', '网络环境', '域名背景']);

function levelForScore(value, forceCritical = false) {
  let num = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  let key = num >= 70 ? 'critical' : num >= 45 ? 'high' : num >= 20 ? 'medium' : 'low';
  if (forceCritical) {
    key = 'critical';
    num = Math.max(num, 70);
  }
  const meta = LEVELS[key];
  return {
    score: num,
    level: key,
    label: meta.label,
    color: meta.color,
    hex: meta.hex,
    advice: meta.advice
  };
}

export function evaluateScan(scan = {}, net = null, env = null, settings = {}, domainReport = null) {
  let score = 0;
  let critical = false;
  const findings = [];
  const counts = scan.counts || {};
  const forms = Array.isArray(scan.forms) ? scan.forms : [];
  const thirdPartyHosts = Array.isArray(scan.thirdPartyHosts) ? scan.thirdPartyHosts : [];
  const networkHosts = Array.isArray(net && net.hosts) ? net.hosts : [];
  const imeUsed = Boolean(scan.ime && scan.ime.used);

  function add(id, severity, category, title, evidence, advice) {
    findings.push({
      id,
      severity,
      severityLabel: SEVERITY_LABEL[severity] || severity,
      category,
      title,
      evidence,
      advice
    });
  }

  const isHttps = scan.protocol === 'https:';
  const hasSensitiveFields =
    (counts.password || 0) + (counts.email || 0) + (counts.phone || 0) + (counts.code || 0) > 0;

  if (!isHttps) {
    if (hasSensitiveFields) {
      score += 45;
      critical = true;
      add(
        'insecure-http-sensitive',
        'critical',
        '传输安全',
        '非 HTTPS 页面包含敏感表单',
        '当前页面使用 HTTP，且检测到密码、邮箱、手机号或验证码输入字段。',
        '立即停止在此页面输入账号密码或个人信息；换用 HTTPS 网站，并核对域名是否拼写正确。'
      );
    } else {
      score += 10;
      add(
        'insecure-http-page',
        'medium',
        '传输安全',
        '页面未使用 HTTPS',
        '当前页面地址不是 HTTPS，传输内容可能被中间人查看或篡改。',
        '不要在此页面输入个人信息；优先使用 HTTPS 版本。'
      );
    }
  }

  if ((counts.email || 0) > 0) {
    score += 3;
    add(
      'email-form',
      'low',
      '身份信息',
      '页面包含邮箱输入框',
      `检测到 ${counts.email} 个邮箱输入字段（只检测字段结构，未读取已输入内容）。`,
      '非必要不填写真实邮箱；重要网站尽量使用独立邮箱或别名，不要所有网站共用一个邮箱。'
    );
  }

  if ((counts.phone || 0) > 0) {
    score += 4;
    add(
      'phone-form',
      'low',
      '身份信息',
      '页面包含手机号输入框',
      `检测到 ${counts.phone} 个手机号/电话输入字段（未读取输入内容）。`,
      '非必要不填写真实手机号；不同网站尽量使用不同号码，避免所有账号共用同一个号码。'
    );
  }

  if ((counts.code || 0) > 0) {
    score += 3;
    add(
      'verification-code-form',
      'low',
      '身份信息',
      '页面包含验证码输入框',
      `检测到 ${counts.code} 个验证码输入字段。`,
      '只向正在访问且确认可信的网站提供验证码；不要向电话、聊天消息或陌生页面转述验证码。'
    );
  }

  if ((counts.password || 0) > 0) {
    score += 2;
    add(
      'password-form',
      'low',
      '账号凭据',
      '页面包含密码输入框',
      `检测到 ${counts.password} 个密码字段（未读取密码内容）。`,
      '确认域名和 HTTPS 正确；不要在多个网站复用同一密码，优先使用密码管理器生成独立密码。'
    );
  }

  const externalForms = forms.filter((form) => form.external);
  if (externalForms.length > 0) {
    score += 15;
    const externalHosts = [...new Set(externalForms.map((form) => form.actionHost).filter(Boolean))];
    add(
      'external-form-action',
      'high',
      '表单去向',
      '表单会提交到其他网站',
      `检测到 ${externalForms.length} 个表单会提交到外部域名：${externalHosts.join('、') || '未知'}`,
      '确认接收表单的网站可信；不要把账号密码、邮箱、手机号或验证码提交给无关网站。'
    );
  }

  const insecureForms = forms.filter((form) => form.insecure);
  if (insecureForms.length > 0 && isHttps) {
    score += 12;
    add(
      'insecure-form-action',
      'high',
      '表单去向',
      '加密页面的表单提交到不加密地址',
      `${insecureForms.length} 个表单的 action 使用 HTTP。`,
      '停止在该表单提交敏感信息，直到站点改为 HTTPS 提交。'
    );
  }

  const thirdPartyLogin = Array.isArray(scan.thirdPartyLogin) ? scan.thirdPartyLogin : [];
  if (thirdPartyLogin.length > 0) {
    score += 3;
    add(
      'third-party-login',
      'low',
      '账号登录',
      '页面支持第三方账号登录',
      `页面出现第三方登录入口：${thirdPartyLogin.map((item) => item.name).join('、')}`,
      '授权前确认站点身份和授权范围，避免把主邮箱/主账号无必要地授权给不明站点。'
    );
  }

  const mixedCount = Number(scan.mixedContent && scan.mixedContent.count) || 0;
  if (mixedCount > 0) {
    score += 10;
    const samples = (scan.mixedContent.samples || [])
      .slice(0, 3)
      .map((item) => item.host)
      .filter(Boolean)
      .join('、');
    add(
      'mixed-content',
      'high',
      '传输安全',
      '加密页面里加载了不加密的资源',
      `检测到 ${mixedCount} 个 HTTP 资源${samples ? `，涉及：${samples}` : ''}。`,
      '不要在 HTTPS 页面加载 HTTP 脚本或 iframe；通知站点修复或停止使用该页面提交敏感信息。'
    );
  }

  const thirdPartyResourceCount = Number(scan.thirdPartyResourceCount) || 0;
  const trackerHostSet = new Set(
    [...thirdPartyHosts, ...networkHosts]
      .filter((item) => matchTracker(item.host))
      .map((item) => item.host)
  );
  const nonTrackerHosts = thirdPartyHosts.filter((item) => !trackerHostSet.has(item.host));
  const nonTrackerResourceCount = nonTrackerHosts.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
  const thirdPartyHostCount = nonTrackerHosts.length;
  if (thirdPartyHostCount > 0 || nonTrackerResourceCount > 0) {
    score += thirdPartyHostCount >= 12 ? 6 : thirdPartyHostCount >= 6 ? 4 : 2;
    const topHosts = nonTrackerHosts
      .slice(0, 5)
      .map((item) => item.host)
      .filter(Boolean)
      .join('、');
    add(
      'third-party-resources',
      thirdPartyHostCount >= 12 ? 'high' : thirdPartyHostCount >= 6 ? 'medium' : 'low',
      '第三方资源',
      '页面加载了外部资源',
      `检测到 ${nonTrackerResourceCount || thirdPartyResourceCount} 个外部资源请求，来自 ${thirdPartyHostCount} 个非跟踪类外部域名${topHosts ? `：${topHosts}` : ''}。`,
      '减少不必要的第三方脚本；敏感页面可拦截无关统计、广告或嵌入资源。'
    );
  }

  const trackerMap = new Map();
  function collectTracker(host, count) {
    const name = matchTracker(host);
    if (!name) return;
    const item =
      trackerMap.get(name) ||
      { name, category: TRACKER_CATEGORIES[name] || '其他', hosts: new Set(), count: 0 };
    item.hosts.add(host);
    item.count += Number(count) || 1;
    trackerMap.set(name, item);
  }
  for (const item of thirdPartyHosts) collectTracker(item.host, item.count);
  for (const item of networkHosts) collectTracker(item.host, item.count);

  const trackers = [...trackerMap.values()].map((item) => ({
    name: item.name,
    category: item.category,
    hosts: [...item.hosts],
    count: item.count
  }));

  if (trackers.length > 0) {
    score += Math.min(2 * trackers.length, 8);
    const totalRequests = trackers.reduce((sum, item) => sum + item.count, 0);
    add(
      'trackers',
      trackers.length >= 6 ? 'high' : trackers.length >= 2 ? 'medium' : 'low',
      '第三方追踪',
      '页面带有跟踪或统计脚本',
      `${trackers.map((item) => item.name).join('、')}（合计约 ${totalRequests} 次请求）。`,
      '可在浏览器中拦截第三方追踪/分析脚本；在登录、支付或填写敏感信息时避免未知追踪脚本。'
    );
  }

  const networkTotal = Number(net && net.totalRequests) || 0;
  if (networkTotal > 0) {
    const externalNetHosts = networkHosts.filter((item) => item.host !== scan.host);
    if (externalNetHosts.length > 0) {
      add(
        'network-external',
        'low',
        '网络请求',
      '页面连接了外部网络服务',
      `检测到 ${externalNetHosts.length} 个外部域名（共 ${networkTotal} 次连接）。本插件只记录域名，不读取传输内容。`,
        '检查这些第三方请求是否由你需要的功能产生；不需要时可用拦截器减少暴露面。'
      );
    }
  }

  if (imeUsed) {
    score += 4;
    add(
      'ime-activity',
      'low',
      '本机环境',
      '页面里使用了中文输入法',
      '页面检测到中文输入法的组合输入事件（只能说明使用了输入法，无法识别具体是哪一个，也无法判断是否上传云端）。',
      '如果本机使用第三方国产输入法，请关闭云输入或改用系统离线输入法；不要用中文输入法输入密码。'
    );
  }

  const proxiedSite = isLikelyProxiedSite(scan.host, settings);
  const proxyMode = settings.proxyMode || 'auto';
  const proxyLeakRelevant = Boolean(env && env.checkedAt && env.leak && proxiedSite && proxyMode !== 'direct');
  const webrtcIpMismatch = Boolean(env && env.checkedAt && env.leak && !proxiedSite && proxyMode !== 'direct');
  if (env && env.checkedAt) {
    if (proxyLeakRelevant) {
      score += 25;
      add(
        'webrtc-leak',
        'high',
        '网络环境',
        '网页可能绕过代理暴露真实 IP',
        `代理出口 IP：${env.exitIp || '未知'}；WebRTC 公网候选：${(env.webrtcIps || []).join('、') || '未获取'}。`,
        '关闭浏览器 WebRTC 或使用全局 TUN VPN；确认真实公网 IP 没有绕过代理泄露。'
      );
    }
    const unstable =
      Number(env.failCount) >= 2 ||
      Number(env.latencyMs) > 2500 ||
      Number(env.jitterMs) > 1500;
    if (unstable) {
      score += 3;
      add(
        'proxy-unstable',
        'low',
        '网络环境',
        '网络延迟偏高或连接不稳定',
        `延迟 ${env.latencyMs ?? '未知'} ms，抖动 ${env.jitterMs ?? '未知'} ms，失败 ${env.failCount ?? 0} 次。`,
        '检查 VPN/代理节点质量和稳定性，避免在登录、支付或验证时使用不稳定通道。'
      );
    }
  }

  const positives = [];
  if (isHttps) positives.push('页面使用 HTTPS');
  if (!hasSensitiveFields) positives.push('未检测到邮箱、手机号、验证码或密码输入字段');
  if (externalForms.length === 0) positives.push('表单未提交到外部域名');
  if (insecureForms.length === 0 || !isHttps) positives.push('未发现表单以 HTTP 方式提交');
  if (mixedCount === 0) positives.push('未发现 HTTPS 页面加载 HTTP 资源');
  if (trackers.length === 0 && thirdPartyHostCount === 0) positives.push('未发现已知追踪器或额外第三方域名');
  if (env && env.checkedAt) {
    if (proxyLeakRelevant) {
      /* WebRTC 泄露会在 findings 中说明 */
    } else if (proxiedSite) {
      positives.push('未发现 WebRTC 绕过代理泄露真实 IP');
    } else if (webrtcIpMismatch) {
      positives.push('当前站点未被标记为代理，WebRTC 地址差异未按代理泄露计分');
    } else {
      positives.push('当前站点按直连处理，WebRTC 不参与代理泄露判定');
    }
    const envUnstable =
      Number(env.failCount) >= 2 ||
      Number(env.latencyMs) > 2500 ||
      Number(env.jitterMs) > 1500;
    if (!envUnstable) positives.push('网络延迟与连接稳定性正常');
  }

  let domainReportMerged = null;
  if (domainReport && domainReport.ok) {
    domainReportMerged = domainReport;
    for (const finding of domainReport.findings || []) {
      findings.push({
        ...finding,
        id: finding.id && !String(finding.id).startsWith('domain-') ? 'domain-' + finding.id : finding.id,
        category: '域名背景'
      });
    }
    for (const item of domainReport.positives || []) {
      if (item && !positives.includes(item)) positives.push(item);
    }
    score += Math.min(25, Math.round((Number(domainReport.score) || 0) * 0.25));
    if (domainReport.level === 'critical') critical = true;
  }

  // 把“安全风险”和“隐私暴露”拆成两条独立评分，避免普通登录/注册表单
  // 把整页风险分推高；总分取两者较高值，严重规则仍强制为 critical。
  const securityFindings = findings.filter((finding) => SECURITY_CATEGORIES.has(finding.category));
  const privacyFindings = findings.filter((finding) => !SECURITY_CATEGORIES.has(finding.category));
  let securityScore = securityFindings.reduce(
    (sum, finding) => sum + (DIMENSION_SEVERITY_POINTS[finding.severity] || 0),
    0
  );
  let privacyScore = privacyFindings.reduce(
    (sum, finding) => sum + (DIMENSION_SEVERITY_POINTS[finding.severity] || 0),
    0
  );
  if (domainReportMerged) {
    securityScore += Math.min(25, Math.round((Number(domainReportMerged.score) || 0) * 0.25));
  }
  const securityInfo = levelForScore(securityScore, critical);
  const privacyInfo = levelForScore(privacyScore, false);
  const overallInfo = levelForScore(Math.max(securityInfo.score, privacyInfo.score), critical);
  const level = overallInfo.level;

  findings.sort((a, b) => (SEVERITY_ORDER[b.severity] || 0) - (SEVERITY_ORDER[a.severity] || 0));

  const dimensions = DIMENSION_DEFS.map((def) => {
    const related = findings.filter((finding) => def.categories.includes(finding.category));
    let percent = related.reduce(
      (sum, finding) => sum + (DIMENSION_SEVERITY_POINTS[finding.severity] || 0),
      0
    );
    if (def.id === 'domain' && domainReportMerged) {
      percent = Number(domainReportMerged.score) || 0;
    }
    percent = Math.max(0, Math.min(100, Math.round(percent)));
    const dimensionLevel =
      percent >= 70 ? 'critical' : percent >= 45 ? 'high' : percent >= 20 ? 'medium' : 'low';
    return {
      id: def.id,
      label: def.label,
      group: def.group,
      percent,
      level: dimensionLevel,
      levelLabel: LEVELS[dimensionLevel].label,
      checked: def.id === 'domain' ? Boolean(domainReportMerged) : true,
      findingCount: related.length
    };
  });

  const meta = LEVELS[level];
  const summaryBase =
    findings.length === 0
      ? '未发现明显的敏感表单、第三方追踪或传输风险特征。'
      : level === 'low'
        ? '发现少量需要留意的地方，整体风险较低。'
        : level === 'medium'
          ? '存在需要留意的信息收集或第三方请求，建议谨慎填写。'
          : level === 'high'
            ? '存在较高风险特征，建议减少敏感信息提交或更换访问方式。'
            : '存在严重风险特征，建议立即停止提交敏感信息并处理。';
  const summary = `${summaryBase} 安全风险：${securityInfo.label}，隐私暴露：${privacyInfo.label}。`;

  return {
    score: overallInfo.score,
    level,
    label: meta.label,
    color: meta.color,
    hex: meta.hex,
    advice: meta.advice,
    summary,
    scores: {
      overall: overallInfo,
      security: securityInfo,
      privacy: privacyInfo
    },
    findings,
    positives: positives.slice(0, 14),
    dimensions,
    domainInfo: domainReportMerged
      ? {
          domain: domainReportMerged.domain,
          rootDomain: domainReportMerged.rootDomain,
          enhancedUsed: Boolean(domainReportMerged.enhancedUsed),
          info: domainReportMerged.info || null
        }
      : null,
    stats: {
      emailFields: counts.email || 0,
      phoneFields: counts.phone || 0,
      codeFields: counts.code || 0,
      passwordFields: counts.password || 0,
      thirdPartyResourceCount,
      thirdPartyHostCount,
      thirdPartyHostsTop: nonTrackerHosts.slice(0, 8).map((item) => ({ host: item.host, count: item.count })),
      trackerCount: trackers.length,
      trackers,
      externalForms: externalForms.length,
      mixedContentCount: mixedCount,
      networkTotal,
      networkHostCount: networkHosts.length,
      imeUsed,
      envChecked: Boolean(env && env.checkedAt),
      proxiedSite,
      proxyMode,
      webrtcLeakRelevant: proxyLeakRelevant,
      webrtcIpMismatch
    },
    generatedAt: Date.now()
  };
}
