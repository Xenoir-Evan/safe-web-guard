import { english } from './english.js';
// Lightweight UI localization. Dynamic report content keeps its original text
// unless an explicit translation is available; interface chrome is bilingual.
const EN = {
  ...english,
  '建议：': 'Recommendation: ',
  '请输入域名或 URL': 'Enter a domain or URL',
  'URL 格式不正确': 'Invalid URL format',
  '只支持 http/https 地址': 'Only HTTP and HTTPS URLs are supported',
  '域名无效': 'Invalid domain',
  '自动（按地区）': 'Automatic (region)',
  '严重风险': 'Critical',
  '安全上网隐私收据': 'Safe Web Guard Privacy Receipt',
  '安全上网': 'Safe Web Guard',
  '本地网页风险检查': 'Local web risk check',
  '重新扫描': 'Rescan',
  '首次使用需要你的同意': 'Consent required for first use',
  '先说明它要做什么': 'What this extension does',
  '当前网页': 'Current page',
  '网址预检': 'URL pre-check',
  '加入白名单': 'Trust this site',
  '移出白名单': 'Remove trust',
  '尝试打开 HTTPS 版本': 'Try HTTPS version',
  '分项风险': 'Risk breakdown',
  '本机规则': 'Local rules',
  '没发现的问题': 'No issues found',
  '发现的风险': 'Findings',
  '报告误报': 'Report false positive',
  '第三方追踪器清单': 'Third-party trackers',
  '网络环境检查': 'Network environment',
  '检测网络 / VPN': 'Check network / VPN',
  '测速': 'Speed test',
  '输入法': 'IME',
  '最近检查': 'Recent checks',
  '清空': 'Clear',
  '分数怎么算的': 'How scoring works',
  '设置': 'Settings',
  '界面语言': 'Interface language',
  '跟随浏览器 / System': 'Follow browser / System',
  '中文（简体）': 'Chinese (Simplified)',
  '打开网页后自动检查': 'Auto check after page load',
  '切换标签页或网页加载完成后，自动更新检查结果': 'Refresh results when switching tabs or after pages finish loading',
  '阻止网页绕过代理暴露真实 IP（WebRTC）': 'Block WebRTC leaks',
  '默认开启，防止网页通过实时通信功能泄露真实 IP；开启后网页里的音视频通话可能无法使用': 'On by default. Helps prevent sites from exposing your real IP; video/audio calls may stop working.',
  '拦截已知跟踪和广告脚本（可选）': 'Block known trackers and ads (optional)',
  '默认关闭。开启后会在本机拦截常见统计、广告域名；如果网站功能异常，可关闭此开关，或把该网站加入白名单恢复。': 'Off by default. Blocks common analytics and ad domains locally; if a site breaks, turn this off or trust the site.',
  '向网站发送“不要出售或共享我的信息”信号（GPC）': 'Send Global Privacy Control (GPC) signal',
  '在请求中加入 Sec-GPC: 1 请求头，表达隐私偏好；部分网站会忽略，不能保证一定生效。': 'Adds the Sec-GPC: 1 header to express a privacy preference; some sites may ignore it.',
  '高风险站点显示警告页（可选）': 'Show warning page for high-risk sites (optional)',
  '默认关闭。开启后，本机规则判为高风险或严重的页面会显示警告层；可返回、仅本次继续，或加入受信任白名单。': 'Off by default. High or critical risk pages show a warning layer with back, continue-once, or trust-site actions.',
  '当前网站是否经过代理': 'Is this site using a proxy?',
  '自动判断：只按下面填写的代理域名判断': 'Auto: use only the proxy domains below',
  '全部走代理（全局 VPN / TUN）': 'All traffic via proxy (global VPN / TUN)',
  '按下面的列表走代理': 'Sites in the list below use a proxy',
  '全部直连（不检查代理泄露）': 'Direct connection (do not check proxy leaks)',
  '不再内置任何站点名单。自动/按列表模式只使用下面填写的域名；不填写时不会把 WebRTC 地址差异当作代理泄露。不会修改系统代理或 VPN 设置。': 'No built-in site list. Auto/list modes use only the domains below; without entries, WebRTC IP differences are not treated as proxy leaks.',
  '走代理的网站列表（可选）': 'Proxy site list (optional)',
  '每行一个域名，例如：google.com': 'One domain per line, e.g. google.com',
  '选“按下面的列表走代理”时，只把这里列出的域名当作走代理；选“自动判断”时，也只用这里列出的域名。': 'Split mode uses only this list; auto mode also uses only this list.',
  '保存网络设置': 'Save network settings',
  '在线补充查询（默认关闭）': 'Online supplementary lookup (off by default)',
  '开启后，网址预检会向公共数据库查询域名注册信息、公开安全记录和证书，并访问网站首页确认 HTTPS。只发送主域名，不发送路径和参数，结果只保存在本机，可随时关闭或清空缓存。': 'When enabled, URL pre-check queries public registration, security records, certificate data and the HTTPS homepage. Only the registrable root domain is sent; results stay local.',
  '本机黑名单（可选）': 'Local blocklist (optional)',
  '每行一个域名，例如：bad-example.com': 'One domain per line, e.g. bad-example.com',
  '只保存在本机；网址预检命中这里列出的域名时，会直接标为严重风险。': 'Stored locally only; a matching URL pre-check is marked critical.',
  '保存黑名单': 'Save blocklist',
  '清空预检查询缓存': 'Clear pre-check cache',
  '检查范围': 'Scope',
  '当前网页，以及你输入网址进行预检的站点': 'Current page and sites you pre-check',
  '数据保存': 'Data storage',
  '只保存在本机浏览器里；网页检查最多保留 20 条摘要，网址预检最多缓存 30 个域名的结果 24 小时': 'Stored in this browser only; up to 20 scan summaries and 30 cached URL pre-check results for 24 hours.',
  '清除授权与本地数据': 'Clear consent and local data',
  '免责声明': 'Disclaimer',
  '本地风险提示，不等同于安全认证': 'Local risk hints, not a security certification',
  '综合风险': 'Overall',
  '安全风险': 'Security',
  '隐私暴露': 'Privacy',
  '低风险': 'Low',
  '中风险': 'Medium',
  '高风险': 'High',
  '严重': 'Critical',
  '提示': 'Info',
  '注意': 'Notice',
  '未查询': 'Not checked',
  '低': 'Low',
  '中': 'Medium',
  '高': 'High',
  '第三方资源': 'Third-party resources',
  '第三方追踪': 'Third-party tracking',
  '网络请求': 'Network requests',
  '本机环境': 'Local environment',
  '身份信息': 'Identity data',
  '账号凭据': 'Account credentials',
  '账号登录': 'Account login',
  '表单去向': 'Form destination',
  '表单隐私': 'Form privacy',
  '传输安全': 'Transport',
  '网络环境': 'Network',
  '域名背景': 'Domain',
  '安全上网 v': 'Safe Web Guard v',
  '同意并开启扫描': 'Agree and enable scanning',
  '需要发起的权限': 'Permissions requested',
  '不会做什么': 'What it never does',
  '检查当前网页里的表单、脚本、嵌入页面和链接地址。': 'Read form structure, scripts, embeds and link targets on the current page.',
  '查看当前标签页的网址和标题，用来显示正在检查哪个网站。': 'Read the current tab URL/title to show which site is being checked.',
  '记录网页连接了哪些网站（只记录域名和次数，不查看传输内容）。': 'Record connected domains and request counts (never request/response bodies).',
  '不读取你在输入框里已经输入的内容。': 'Never read values already typed into inputs.',
  '不读取密码、不记录键盘输入。': 'Never read passwords or log keystrokes.',
  '不上传网页内容，不会修改系统代理或 VPN 设置。': 'Never upload page content or changes system proxy/VPN settings.',
  '扫描后显示每一行的风险程度。': 'Each row shows its risk level after scanning.',
  '检查后显示每一项的风险程度。': 'Risk level for each dimension appears after scanning.',
  '检查后列出未发现的风险项。': 'Positive signals appear after scanning.',
  '还没有扫描结果。': 'No scan result yet.',
  '扫描后显示追踪器名称、类别、域名和请求次数。': 'Trackers, categories, domains and request counts appear after scanning.',
  '暂无历史记录。': 'No history yet.',
  '未发现已知追踪器或统计脚本。': 'No known third-party trackers or analytics scripts found.',
  '还没有检查结果。': 'No URL pre-check result yet.',
  '仅本机检查': 'Local only',
  '在线补充查询': 'Online supplement',
  '输入网址或域名，例如 example.com': 'Enter a URL or domain, e.g. example.com',
  '输入网址或域名，例如：example.com': 'Enter a URL or domain, e.g. example.com',
  '检查': 'Check',
  '检查中…': 'Checking…',
  '检测中…': 'Checking…',
  '扫描中…': 'Scanning…',
  '主域名': 'Root domain',
  'HTTPS 状态': 'HTTPS status',
  '查询方式': 'Lookup mode',
  '仅本机规则': 'Local rules only',
  '使用 HTTPS': 'Uses HTTPS',
  '使用 HTTP': 'Uses HTTP',
  '域名注册信息': 'Domain registration',
  '域名年龄': 'Domain age',
  '创建时间': 'Created',
  '注册商': 'Registrar',
  '注册状态': 'Registration status',
  'HTTPS 探测': 'HTTPS probe',
  '最终地址': 'Final URL',
  '公开安全记录': 'Public security records',
  '证书信息': 'Certificate',
  '证书有效期': 'Certificate validity',
  '证书签发者': 'Certificate issuer',
  '本机黑名单': 'Local blocklist'
  ,'分析统计': 'Analytics'
  ,'标签管理': 'Tag manager'
  ,'广告': 'Advertising'
  ,'社交追踪': 'Social tracking'
  ,'行为分析': 'Behavior analytics'
  ,'数据平台': 'Data platform'
  ,'错误监控': 'Error monitoring'
  ,'其他': 'Other'
  ,'一键加固': 'Harden now'
  ,'撤销加固': 'Undo hardening'
  ,'已开启 GPC / WebRTC / 追踪器拦截 / HTTPS 升级': 'Enabled: GPC / WebRTC / tracker blocking / HTTPS upgrade'
  ,'隐私收据': 'Privacy receipt'
  ,'复制': 'Copy'
  ,'导出 Markdown': 'Export Markdown'
  ,'对比当前站点': 'Compare this site'
  ,'导出历史': 'Export history'
  ,'HTTP 页面自动尝试升级到 HTTPS（可选）': 'Auto-upgrade HTTP pages to HTTPS (optional)'
  ,'本地规则文件（可选）': 'Local rules file (optional)'
  ,'导出规则': 'Export rules'
  ,'导入规则': 'Import rules'
};

const originalText = new WeakMap();
const originalAttrs = new WeakMap();

const FINDING_EN = {
  'insecure-http-sensitive': {
    title: 'Sensitive form on an insecure page',
    evidence: 'The page uses HTTP and contains password, email, phone or verification-code input fields.',
    advice: 'Stop entering credentials or personal information here; switch to HTTPS and check the domain spelling.'
  },
  'insecure-http-page': {
    title: 'Page is not using HTTPS',
    evidence: 'The current page uses HTTP, so traffic may be read or modified in transit.',
    advice: 'Do not enter personal information here; prefer the HTTPS version.'
  },
  'email-form': {
    title: 'Email input field present',
    evidence: 'Email input field(s) were detected (structure only; values are never read).',
    advice: 'Avoid sharing your real email unnecessarily; use an alias for less important sites.'
  },
  'phone-form': {
    title: 'Phone input field present',
    evidence: 'Phone/telephone input field(s) were detected (values are never read).',
    advice: 'Avoid sharing your real phone number unnecessarily; use different numbers for different accounts.'
  },
  'verification-code-form': {
    title: 'Verification-code field present',
    evidence: 'Verification-code input field(s) were detected.',
    advice: 'Only provide a code to a site you are actively visiting and trust; never read it to a caller or chat message.'
  },
  'password-form': {
    title: 'Password input field present',
    evidence: 'Password input field(s) were detected (password values are never read).',
    advice: 'Verify the domain and HTTPS; use a password manager and never reuse passwords.'
  },
  'external-form-action': {
    title: 'Form submits to another site',
    evidence: 'One or more forms appear to submit to an external domain.',
    advice: 'Confirm the receiving site is trustworthy; do not submit credentials or personal data to unrelated sites.'
  },
  'insecure-form-action': {
    title: 'Form on an HTTPS page submits to HTTP',
    evidence: 'An HTTPS page contains a form whose action uses HTTP.',
    advice: 'Do not submit sensitive information through this form until the site uses HTTPS.'
  },
  'third-party-login': {
    title: 'Third-party login options detected',
    evidence: 'The page offers third-party login entry points.',
    advice: 'Check the site identity and authorization scope before granting access to your main account.'
  },
  'mixed-content': {
    title: 'Insecure resources on an HTTPS page',
    evidence: 'HTTP resources are loaded by an HTTPS page.',
    advice: 'Do not load scripts or iframes over HTTP on a secure page; notify the site or avoid submitting information.'
  },
  'third-party-resources': {
    title: 'External resources loaded',
    evidence: 'External resource requests from non-tracker third-party domains were detected.',
    advice: 'Reduce unnecessary third-party scripts; sensitive pages can block unrelated analytics, ads or embeds.'
  },
  trackers: {
    title: 'Tracking or analytics scripts detected',
    evidence: 'Known tracker domains were loaded by this page.',
    advice: 'Consider blocking third-party tracking/analytics scripts; avoid unknown trackers on login or payment pages.'
  },
  'network-external': {
    title: 'Page connects to external services',
    evidence: 'External domains were contacted (only domain names and counts are observed; bodies are not read).',
    advice: 'Check whether these third-party requests are needed; use a blocker when appropriate.'
  },
  'ime-activity': {
    title: 'Chinese input method activity detected',
    evidence: 'Composition input events were observed; the specific IME and cloud upload behavior cannot be identified.',
    advice: 'Use a local/offline input method for sensitive data; do not enter passwords with a cloud input method.'
  },
  'webrtc-leak': {
    title: 'WebRTC may expose an IP different from the proxy exit',
    evidence: 'A proxy-marked site returned WebRTC candidates that differ from the browser exit IP.',
    advice: 'Disable WebRTC or use a full-tunnel VPN; verify your public IP is not exposed.'
  },
  'proxy-unstable': {
    title: 'Network latency or stability is poor',
    evidence: 'Latency, jitter or request failures exceeded the local thresholds.',
    advice: 'Check the VPN/proxy node quality before logging in, paying or verifying.'
  },
  'domain-http': {
    title: 'Target uses HTTP',
    evidence: 'The URL is not HTTPS.',
    advice: 'Prefer HTTPS and do not enter credentials on an HTTP page.'
  },
  'domain-ip-literal': {
    title: 'Direct IP address',
    evidence: 'The target is an IP address, so domain ownership cannot be checked.',
    advice: 'Confirm the IP belongs to a trusted service; avoid entering sensitive information on unfamiliar IP pages.'
  },
  'domain-userinfo-obfuscation': {
    title: 'URL contains @ obfuscation',
    evidence: 'Text before @ may be a decoy; the real host is after @.',
    advice: 'Ignore brand names before @ and verify the actual hostname in the address bar.'
  },
  'domain-unusual-port': {
    title: 'Non-standard port',
    evidence: 'The target uses a port other than the default for its protocol.',
    advice: 'Confirm the service really needs this port; avoid login or payment on unfamiliar non-standard ports.'
  },
  'domain-shortener': {
    title: 'Short link may hide the destination',
    evidence: 'The domain belongs to a common URL shortener.',
    advice: 'Resolve the final destination through an official channel before logging in, downloading or authorizing.'
  },
  'domain-punycode': {
    title: 'Internationalized or encoded domain',
    evidence: 'The domain contains Punycode or non-ASCII characters, which can be used for homograph attacks.',
    advice: 'Check the actual domain and spelling shown by the browser; confirm it is the official site.'
  },
  'domain-long-complex': {
    title: 'Long or complex domain',
    evidence: 'The domain has unusual length, hyphens or digits.',
    advice: 'Verify spelling and use official channels; beware lookalike domains.'
  },
  'domain-free-tld': {
    title: 'Free or high-abuse TLD',
    evidence: 'The root domain uses a TLD often abused for temporary or phishing sites.',
    advice: 'Do not enter credentials or payment details; verify the site through official channels.'
  },
  'domain-risky-tld': {
    title: 'Frequently abused TLD',
    evidence: 'The root domain uses a TLD with a higher historical abuse rate; it is not necessarily malicious.',
    advice: 'Combine domain age, certificate and page content before trusting the site.'
  },
  'domain-brand-spoof': {
    title: 'Possible brand impersonation',
    evidence: 'The host contains a brand name but the registrable domain is not the official domain.',
    advice: 'Do not enter accounts, codes or payment details on a lookalike-brand page.'
  },
  'domain-local-blocklist': {
    title: 'Matched local blocklist',
    evidence: 'The domain matches your local blocklist.',
    advice: 'Stop visiting and do not enter any credentials, passwords or verification codes.'
  },
  'domain-new-domain': {
    title: 'Domain registered less than 6 months ago',
    evidence: 'Public registration data shows a recently created domain.',
    advice: 'Recently created domains are often used for phishing; wait and verify before submitting data.'
  },
  'domain-young-domain': {
    title: 'Domain registered less than 1 year ago',
    evidence: 'Public registration data shows a relatively young domain.',
    advice: 'Remain cautious and check registration, contact details and history.'
  },
  'domain-rdap-bad-status': {
    title: 'Domain registration status is abnormal',
    evidence: 'The domain is suspended, pending deletion or in redemption.',
    advice: 'The domain may have been taken over or disabled; do not submit information.'
  },
  'domain-redirect-http': {
    title: 'HTTPS probe ends on HTTP',
    evidence: 'The HTTPS homepage probe ended on an HTTP URL.',
    advice: 'Do not enter sensitive information until the site confirms HTTPS.'
  },
  'domain-cross-domain-redirect': {
    title: 'Redirects to another registrable domain',
    evidence: 'The initial domain redirects to a different domain.',
    advice: 'Verify the destination ownership before logging in or paying.'
  },
  'domain-http-error': {
    title: 'Homepage returned an error status',
    evidence: 'The HTTPS homepage returned an error status code.',
    advice: 'Check the address; the site may be unavailable or refusing access.'
  },
  'domain-probe-failed': {
    title: 'HTTPS homepage probe failed or timed out',
    evidence: 'The HTTPS probe could not complete.',
    advice: 'Try another network or later; the site may be offline or blocked by the current network.'
  },
  'domain-urlscan-malicious': {
    title: 'Public security record contains a malicious verdict',
    evidence: 'A public URL scan record includes a malicious verdict.',
    advice: 'Avoid submitting information; cross-check with other security tools.'
  },
  'domain-cert-expired': {
    title: 'Certificate is expired',
    evidence: 'A public certificate record shows an expired certificate.',
    advice: 'Do not enter credentials or payment data; contact the site operator to renew the certificate.'
  },
  'domain-cert-expiring': {
    title: 'Certificate is expiring soon',
    evidence: 'A public certificate record shows the certificate expires within 14 days.',
    advice: 'Check whether the site is being retired or taken over before submitting information.'
  }
};

export function localizeFinding(lang, finding) {
  if (lang !== 'en' || !finding) return finding;
  const en = FINDING_EN[finding.id];
  if (!en) return finding;
  const severityMap = { low: 'Info', medium: 'Notice', high: 'High', critical: 'Critical' };
  return {
    ...finding,
    title: en.title || finding.title,
    evidence: en.evidence || finding.evidence,
    advice: en.advice || finding.advice,
    severityLabel: severityMap[finding.severity] || finding.severityLabel
  };
}

export function translateValue(value, lang) {
  if (lang !== 'en' || typeof value !== 'string') return value;
  const key = value.trim().replace(/\s+/g, ' ');
  if (Object.hasOwn(EN, key)) return value.replace(value.trim(), () => EN[key]);
  if (/^(机房 IP|代理\/VPN|移动网络)( \/ (机房 IP|代理\/VPN|移动网络))+$/.test(key)) {
    return key.split(' / ').map(part => EN[part]).join(' / ');
  }
  return value.replace(/^域名已注册约 /, 'Domain age: about ')
    .replace(/^(\d+|Domain age: about \d+) 年/, '$1 yr')
    .replace(/(\d+) 个月$/, '$1 mo').replace(/(\d+) 天$/, '$1 days')
    .replace(/^注册商：/, 'Registrar: ').replace(/^证书签发者：/, 'Issuer: ')
    .replace(/^HTTPS 首页可访问（(.+)）$/, 'HTTPS homepage reachable ($1)')
    .replace(/^公开安全记录有 (\d+) 条，未发现恶意标记$/, 'No malicious flags in $1 public records')
    .replace(/^证书有效期至 (.+)（约剩 (\d+) 天）$/, 'Certificate valid until $1 (~$2 days left)')
    .replace(/^未发现恶意标记（公开记录 (\d+) 条）$/, 'No malicious flags ($1 public records)')
    .replace(/^发现恶意标记（公开记录 (\d+) 条）$/, 'Malicious flag found ($1 public records)')
    .replace(/^失败：/, 'Failed: ').replace(' · 状态 ', ' · Status ')
    .replace(/^发现的风险（(\d+)）$/, 'Findings ($1)')
    .replace(/^没发现这些问题（(\d+)）$/, 'Positive indicators ($1)')
    .replace(/^(\d+) 次$/, '$1×').replace(/^(\d+)分$/, '$1 pts')
    .replace(/^(低风险|中风险|高风险|严重风险|严重|低|中|高) · /, (_, label) => EN[label] + ' · ')
    .replace(/(\d+) 项$/, '$1 items')
    .replace(/^(扫描失败|检查失败|操作失败|授权请求失败|初始化失败|启用失败|查询失败)：/, 'Error: ');
}

export function resolveLanguage(setting, locale, zone) {
  if (setting === 'en' || setting === 'zh-CN') return setting;
  try {
    const region = new Intl.Locale(locale).region;
    if (region) return region === 'CN' ? 'zh-CN' : 'en';
  } catch { /* Missing or unrecognized browser locale. */ }
  if (zone) return ['Asia/Shanghai', 'Asia/Urumqi', 'Asia/Chongqing', 'PRC'].includes(zone) ? 'zh-CN' : 'en';
  return /^zh\b/i.test(locale || '') ? 'zh-CN' : 'en';
}

export function uiLanguage(setting) {
  return resolveLanguage(setting, globalThis.chrome?.i18n?.getUILanguage?.() || navigator.language,
    Intl.DateTimeFormat().resolvedOptions().timeZone);
}

function localizeNode(node, lang) {
  if (!node.nodeValue?.trim() || node.parentElement?.closest('#language-toggle, textarea, script')) return;
  const old = originalText.get(node);
  const source = old && old.output === node.nodeValue ? old.source : node.nodeValue;
  const output = translateValue(source, lang);
  originalText.set(node, { source, output });
  if (node.nodeValue !== output) node.nodeValue = output;
}

// Update late status messages without rescanning the full panel on every change.
export function watchLanguage() {
  const observer = new MutationObserver(records => {
    const lang = document.documentElement.lang;
    for (const record of records) {
      for (const node of record.type === 'characterData' ? [record.target] : record.addedNodes) {
        if (node.nodeType === 3) localizeNode(node, lang);
        else {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) localizeNode(walker.currentNode, lang);
        }
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}

export function applyStaticLanguage(lang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title = translateValue('安全上网', lang);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) localizeNode(walker.currentNode, lang);
  for (const el of document.querySelectorAll('[placeholder], [title], [aria-label]')) {
    if (el.id === 'language-toggle') continue;
    if (!originalAttrs.has(el)) originalAttrs.set(el, ['placeholder','title','aria-label']
      .filter(key => el.hasAttribute(key)).map(key => [key, el.getAttribute(key)]));
    for (const [key, text] of originalAttrs.get(el)) el.setAttribute(key, translateValue(text, lang));
  }
}
