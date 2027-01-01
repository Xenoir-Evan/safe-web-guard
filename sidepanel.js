import { uiLanguage, translateValue, watchLanguage, applyStaticLanguage, localizeFinding } from './i18n.js';
import { buildRulesFile, parseRulesFile } from './rulefile.js';
import { buildIpProfileUrl, classifyExitType, isIpProfileOk } from './exit-profile.js';

const $ = (id) => document.getElementById(id);

const state = {
  settings: null,
  permissions: null,
  history: [],
  envReport: null,
  current: null,
  scanning: false,
  lang: 'zh-CN',
  receiptText: ''
};

function currentLanguage() {
  return uiLanguage(state.settings?.language);
}

function applyLanguage() {
  state.lang = currentLanguage();
  applyStaticLanguage(state.lang);
  const toggle = $('language-toggle');
  toggle.textContent = state.lang === 'en' ? '中文' : 'EN';
  toggle.lang = state.lang === 'en' ? 'zh-CN' : 'en';
  toggle.title = state.lang === 'en' ? '切换到简体中文' : 'Switch to English';
  toggle.setAttribute('aria-label', toggle.title);
  $('sel-language').value = state.settings?.language || 'auto';
}

const LEVEL_DOT = {
  low: '#2ea44f',
  medium: '#d4a72c',
  high: '#e5534b',
  critical: '#a371f7'
};

function send(message) {
  return chrome.runtime.sendMessage(message);
}

function showToast(text) {
  const toast = $('toast');
  if (!toast) return;
  toast.textContent = text;
  toast.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.add('hidden'), 2200);
}

function setConsentStatus(text, isError = false) {
  const el = $('consentStatus');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('error', Boolean(isError));
}

function setBodyLevel(level) {
  document.body.classList.remove('level-neutral', 'level-low', 'level-medium', 'level-high', 'level-critical');
  document.body.classList.add(`level-${level || 'neutral'}`);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

async function getActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return tabs && tabs[0] ? tabs[0] : null;
  } catch (_) {
    return null;
  }
}

function hasUsableConsent() {
  return Boolean(state.settings && state.settings.consent && state.permissions && state.permissions.hosts);
}

async function refreshState() {
  const res = await send({ type: 'GET_STATE' });
  if (!res || res.error) {
    setConsentStatus('读取插件状态失败，请重新打开侧边栏。', true);
    return;
  }
  state.settings = res.settings || {};
  state.permissions = res.permissions || {};
  state.history = Array.isArray(res.history) ? res.history : [];
  state.envReport = res.envReport || null;
  applyLanguage();

  const consentView = $('consentView');
  const mainView = $('mainView');
  const rescanBtn = $('btn-rescan');
  if (rescanBtn) rescanBtn.classList.toggle('hidden', !hasUsableConsent());
  if (!hasUsableConsent()) {
    consentView.classList.remove('hidden');
    mainView.classList.add('hidden');
    if (state.settings.consent && !state.permissions.hosts) {
      setConsentStatus('检测到已有同意记录但浏览器权限未授予，请再次点击授权。', true);
    }
    return;
  }

  consentView.classList.add('hidden');
  mainView.classList.remove('hidden');
  syncSettingsUI();
  renderHistory();
  renderEnv(state.envReport);
  await scanActive();
}

function syncSettingsUI() {
  const auto = $('chk-autoscan');
  if (auto) auto.checked = Boolean(state.settings && state.settings.autoScan);
  const webrtc = $('chk-webrtc');
  if (webrtc) webrtc.checked = !(state.settings && state.settings.blockWebrtc === false);
  const mode = $('sel-proxy-mode');
  if (mode) mode.value = (state.settings && state.settings.proxyMode) || 'auto';
  const split = $('input-split-domains');
  if (split) {
    const list = (state.settings && Array.isArray(state.settings.splitDomains) ? state.settings.splitDomains : []);
    split.value = list.join('\n');
  }
  const enhanced = $('chk-enhanced');
  if (enhanced) enhanced.checked = Boolean(state.settings && state.settings.enhancedQuery);
  const blocklist = $('input-blocklist');
  if (blocklist) {
    const list = state.settings && Array.isArray(state.settings.localBlocklist) ? state.settings.localBlocklist : [];
    blocklist.value = list.join('\n');
  }
  const blockTrackers = $('chk-block-trackers');
  if (blockTrackers) blockTrackers.checked = Boolean(state.settings && state.settings.blockTrackers);
  const gpc = $('chk-gpc');
  if (gpc) gpc.checked = !(state.settings && state.settings.sendGPC === false);
  const httpsAuto = $('chk-https-auto');
  if (httpsAuto) httpsAuto.checked = Boolean(state.settings && state.settings.httpsAutoUpgrade);
  const warning = $('chk-warning');
  if (warning) warning.checked = Boolean(state.settings && state.settings.showRiskWarning);
  const lang = $('sel-language');
  if (lang) lang.value = (state.settings && state.settings.language) || 'auto';
  renderHardening();
  updatePrecheckModeBadge();
}

function updatePrecheckModeBadge() {
  const badge = $('precheckModeBadge');
  if (!badge) return;
  badge.textContent = state.settings && state.settings.enhancedQuery ? '在线补充查询' : '仅本机检查';
}

function renderChips(stats) {
  const wrap = $('statChips');
  if (!wrap) return;
  wrap.textContent = '';
  const items = [
    [state.lang === 'en' ? 'Email' : '邮箱', stats.emailFields || 0],
    [state.lang === 'en' ? 'Phone' : '手机号', stats.phoneFields || 0],
    [state.lang === 'en' ? 'Codes' : '验证码', stats.codeFields || 0],
    [state.lang === 'en' ? 'External domains' : '外部域名', stats.thirdPartyHostCount ?? 0],
    [state.lang === 'en' ? 'Trackers' : '跟踪脚本', stats.trackerCount || 0],
    [state.lang === 'en' ? 'Requests' : '网络连接', stats.networkTotal || 0]
  ];
  for (const [label, value] of items) {
    wrap.appendChild(el('span', 'chip', `${label} ${value}`));
  }
}

function renderFindings(report) {
  const list = $('findingsList');
  const count = $('findingCount');
  if (!list) return;
  list.textContent = '';
  const findings = Array.isArray(report.findings) ? report.findings : [];
  if (count) count.textContent = String(findings.length);

  if (findings.length === 0) {
    list.appendChild(el('div', 'empty-state', '没有发现需要提示的明显风险特征。继续保持谨慎即可。'));
    return;
  }

  for (const rawFinding of findings) {
    const finding = localizeFinding(state.lang, rawFinding);
    const item = el('div', `finding sev-${finding.severity || 'low'}`);
    const head = el('div', 'finding-head');
    const titleWrap = el('div', 'finding-title-wrap');
    titleWrap.appendChild(el('div', 'finding-title', finding.title || '未命名风险'));
    if (finding.category) titleWrap.appendChild(el('div', 'finding-category', finding.category));
    head.appendChild(titleWrap);
    head.appendChild(el('span', `sev-badge ${finding.severity || 'low'}`, finding.severityLabel || '提示'));
    item.appendChild(head);
    if (finding.evidence) item.appendChild(el('div', 'finding-evidence', finding.evidence));
    if (finding.advice) {
      const advice = el('div', 'finding-advice');
      advice.appendChild(el('strong', '', '建议：'));
      advice.appendChild(document.createTextNode(finding.advice));
      item.appendChild(advice);
    }
    list.appendChild(item);
  }
}

function renderDimensions(report) {
  const wrap = $('dimensionsList');
  if (!wrap) return;
  wrap.textContent = '';
  const dims = Array.isArray(report.dimensions) ? report.dimensions : [];
  if (dims.length === 0) {
    wrap.appendChild(el('div', 'empty-state', '暂无分项评分。'));
    return;
  }
  for (const dim of dims) {
    const row = el('div', `dimension-row sev-${dim.level || 'low'}`);
    const head = el('div', 'dimension-head');
    head.appendChild(el('span', '', dim.label || dim.id));
    head.appendChild(
      el(
        'span',
        'muted',
        dim.checked === false
          ? '未查询'
          : `${dim.levelLabel || ''} · ${dim.percent}% · ${dim.findingCount || 0} 项`
      )
    );
    row.appendChild(head);
    const bar = el('div', 'dimension-bar');
    const fill = el('div', 'dimension-fill');
    fill.style.width = `${Math.max(0, Math.min(100, Number(dim.percent) || 0))}%`;
    bar.appendChild(fill);
    row.appendChild(bar);
    wrap.appendChild(row);
  }
}

function renderTrackers(stats) {
  const list = $('trackerList');
  const count = $('trackerCount');
  if (!list) return;
  const trackers = Array.isArray(stats && stats.trackers) ? stats.trackers : [];
  if (count) count.textContent = String(trackers.length);
  list.textContent = '';
  if (trackers.length === 0) {
    list.appendChild(el('div', 'empty-state', '未发现已知第三方追踪器或统计脚本。'));
    return;
  }
  for (const tracker of trackers) {
    const row = el('div', 'tracker-row');
    const main = el('div', 'tracker-main');
    const categoryMap = {
      '分析统计': 'Analytics',
      '标签管理': 'Tag manager',
      '广告': 'Advertising',
      '社交追踪': 'Social tracking',
      '行为分析': 'Behavior analytics',
      '数据平台': 'Data platform',
      '错误监控': 'Error monitoring',
      '其他': 'Other'
    };
    const category = state.lang === 'en' ? categoryMap[tracker.category] || tracker.category : tracker.category;
    main.appendChild(el('div', 'tracker-name', `${tracker.name || '未知追踪器'} · ${category || '其他'}`));
    const hosts = Array.isArray(tracker.hosts) ? tracker.hosts : [];
    main.appendChild(el('div', 'tracker-hosts', hosts.length ? hosts.join('、') : '未提供域名'));
    row.appendChild(main);
    row.appendChild(el('div', 'tracker-count', `${tracker.count || 0} 次`));
    list.appendChild(row);
  }
}

function renderPositives(report) {
  const list = $('positivesList');
  const count = $('positiveCount');
  if (!list) return;
  list.textContent = '';
  const positives = Array.isArray(report.positives) ? report.positives : [];
  if (count) count.textContent = String(positives.length);
  if (positives.length === 0) {
    list.appendChild(el('div', 'empty-state', '没有可列出的正面信号。'));
    return;
  }
  for (const text of positives) {
    list.appendChild(el('div', 'positive-item', String(text)));
  }
}

function renderRiskMarker(score) {
  const marker = $('riskMarker');
  if (!marker) return;
  const value = Number(score);
  if (!Number.isFinite(value)) {
    marker.style.left = '0%';
    marker.style.opacity = '0';
    return;
  }
  marker.style.opacity = '1';
  marker.style.left = `${Math.max(0, Math.min(100, value))}%`;
}

function renderIdleResult(result) {
  const report = result && result.report;
  const host = result && result.host ? result.host : '当前页面';
  $('siteHost').textContent = host;
  $('siteTitle').textContent = (result && result.title) || '';
  setBodyLevel('neutral');
  $('gradeLabel').textContent = result && result.skipped ? '已跳过扫描' : '无法扫描';
  $('scoreValue').textContent = '--';
  if ($('scoreSecurity')) $('scoreSecurity').textContent = '--';
  if ($('scorePrivacy')) $('scorePrivacy').textContent = '--';
  if ($('securityScoreLabel')) $('securityScoreLabel').textContent = '—';
  if ($('privacyScoreLabel')) $('privacyScoreLabel').textContent = '—';
  $('gradeSummary').textContent =
    result && result.reason === 'WHITELIST'
      ? '当前站点在白名单中，未执行扫描。'
      : result && result.message
        ? result.message
        : '当前页面不是可扫描的普通网页，或暂时无法读取。';
  $('statChips').textContent = '';
  $('findingCount').textContent = '0';
  const list = $('findingsList');
  list.textContent = '';
  list.appendChild(
    el(
      'div',
      'empty-state',
      result && result.reason === 'WHITELIST'
        ? '已加入白名单。点击“移出白名单”可重新扫描。'
        : '浏览器内部页面、扩展页面或无权限页面不会被扫描。'
    )
  );
  $('imeValue').textContent = '未扫描';
  const httpsBtn = $('btn-https');
  if (httpsBtn) httpsBtn.classList.add('hidden');
  renderDimensions({ dimensions: [] });
  renderPositives({ positives: [] });
  renderTrackers({ trackers: [] });
  renderReceipt(null);
  renderRiskMarker(null);
  updateWhitelistButton(host);
  applyLanguage();
  return report;
}

function renderReport(result) {
  const report = result.report;
  setBodyLevel(report.level);
  $('siteHost').textContent = result.host || '未知站点';
  $('siteTitle').textContent = result.title || '';
  $('gradeLabel').textContent = report.label;
  $('gradeSummary').textContent = report.summary;
  $('scoreValue').textContent = String(report.score);
  const scores = report.scores || {};
  if ($('scoreSecurity')) $('scoreSecurity').textContent = String(scores.security ? scores.security.score : '--');
  if ($('scorePrivacy')) $('scorePrivacy').textContent = String(scores.privacy ? scores.privacy.score : '--');
  if ($('securityScoreLabel')) $('securityScoreLabel').textContent = scores.security ? scores.security.label : '—';
  if ($('privacyScoreLabel')) $('privacyScoreLabel').textContent = scores.privacy ? scores.privacy.label : '—';
  renderChips(report.stats || {});
  renderDimensions(report);
  renderPositives(report);
  renderTrackers(report.stats || {});
  renderReceipt(report);
  renderRiskMarker(report.score);
  renderFindings(report);

  const imeUsed = Boolean(report.stats && report.stats.imeUsed);
  $('imeValue').textContent = imeUsed
    ? '本页检测到输入法组合输入（无法识别具体输入法）'
    : '本页未检测到输入法组合事件';

  updateWhitelistButton(result.host);
  const httpsBtn = $('btn-https');
  if (httpsBtn) httpsBtn.classList.toggle('hidden', result.protocol !== 'http:');
  renderEnv(state.envReport);
  applyLanguage();
  if (state.lang === 'en' && report.scores && report.scores.security && report.scores.privacy) {
    const map = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };
    $('gradeSummary').textContent = `Overall risk: ${map[report.level] || report.level}. Security: ${map[report.scores.security.level] || report.scores.security.level}; Privacy: ${map[report.scores.privacy.level] || report.scores.privacy.level}.`;
  }
  renderReceipt(report);
}

function updateWhitelistButton(host) {
  const btn = $('btn-whitelist');
  if (!btn) return;
  const whitelist = (state.settings && state.settings.whitelist) || [];
  const inList = host && whitelist.includes(String(host).toLowerCase());
  btn.textContent = inList ? '移出白名单' : '加入白名单';
  btn.dataset.host = host || '';
}

function formatTime(ts) {
  if (!ts) return translateValue('未知时间', state.lang);
  return new Date(ts).toLocaleString(state.lang === 'en' ? 'en-US' : 'zh-CN', { hour12: false });
}

function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function buildReceiptSections(report, result, env) {
  const stats = report.stats || {};
  const scores = report.scores || {};
  const sections = [];
  sections.push({
    title: state.lang === 'en' ? 'Page' : '页面',
    lines: [
      `${state.lang === 'en' ? 'Host' : '主机'}：${result.host || '未知'}`,
      `${state.lang === 'en' ? 'Time' : '时间'}：${formatTime(result.scannedAt)}`,
      `${state.lang === 'en' ? 'Scores' : '评分'}：${report.score ?? '--'}（${translateValue(report.label || '未知', state.lang)}）`,
      `${state.lang === 'en' ? 'Security' : '安全'}：${scores.security ? scores.security.score : '--'}（${translateValue(scores.security ? scores.security.label : '未计算', state.lang)}）`,
      `${state.lang === 'en' ? 'Privacy' : '隐私'}：${scores.privacy ? scores.privacy.score : '--'}（${translateValue(scores.privacy ? scores.privacy.label : '未计算', state.lang)}）`
    ]
  });
  sections.push({
    title: state.lang === 'en' ? 'Form structure' : '表单结构',
    lines: [
      `${state.lang === 'en' ? 'Email fields' : '邮箱'}：${stats.emailFields || 0}`,
      `${state.lang === 'en' ? 'Phone fields' : '手机号'}：${stats.phoneFields || 0}`,
      `${state.lang === 'en' ? 'Code fields' : '验证码'}：${stats.codeFields || 0}`,
      `${state.lang === 'en' ? 'Password fields' : '密码'}：${stats.passwordFields || 0}`,
      state.lang === 'en'
        ? 'Only field structure is counted; typed values are never read.'
        : '只统计字段结构，不读取已输入内容。'
    ]
  });
  const thirdParty = Array.isArray(stats.thirdPartyHostsTop) ? stats.thirdPartyHostsTop : [];
  sections.push({
    title: state.lang === 'en' ? 'Third-party domains' : '第三方域名',
    lines: [
      `${state.lang === 'en' ? 'Count' : '数量'}：${stats.thirdPartyHostCount ?? 0}`,
      ...(thirdParty.length
        ? thirdParty.slice(0, 6).map((item) => `${item.host} ×${item.count || 0}`)
        : [state.lang === 'en' ? 'No non-tracker third-party hosts listed.' : '未列出非跟踪类第三方域名。'])
    ]
  });
  const trackers = Array.isArray(stats.trackers) ? stats.trackers : [];
  sections.push({
    title: state.lang === 'en' ? 'Trackers' : '追踪器',
    lines: trackers.length
      ? trackers.map((tracker) => `${tracker.name}（${translateValue(tracker.category || '其他', state.lang)}）：${(tracker.hosts || []).join('、') || '未知域名'} ×${tracker.count || 0}`)
      : [state.lang === 'en' ? 'No known trackers found.' : '未发现已知追踪器。']
  });
  const networkLines = [];
  if (env && env.checkedAt) {
    networkLines.push(`${state.lang === 'en' ? 'Exit IP' : '出口 IP'}：${env.exitIp || '未知'}`);
    networkLines.push(`${state.lang === 'en' ? 'WebRTC' : 'WebRTC'}：${(env.webrtcIps || []).join('、') || '无公网候选'}`);
    networkLines.push(`${state.lang === 'en' ? 'Proxy leak' : '代理泄露'}：${stats.webrtcLeakRelevant ? (state.lang === 'en' ? 'Yes' : '是') : (state.lang === 'en' ? 'No / not applicable' : '否 / 未按代理站点计分')}`);
    networkLines.push(`${state.lang === 'en' ? 'Latency' : '延迟'}：${env.latencyMs ?? '未知'} ms / ${state.lang === 'en' ? 'jitter' : '抖动'} ${env.jitterMs ?? '未知'} ms`);
    if (isIpProfileOk(env.ipProfile)) {
      const profile = env.ipProfile;
      networkLines.push(
        `${state.lang === 'en' ? 'IP location' : 'IP 归属'}：${[profile.country, profile.regionName, profile.city].filter(Boolean).join(' / ') || '未知'}`
      );
      networkLines.push(`${state.lang === 'en' ? 'ISP' : '运营商'}：${profile.isp || '未知'}`);
      networkLines.push(`${state.lang === 'en' ? 'Exit type' : '出口类型'}：${translateValue(classifyExitType(profile), state.lang)}`);
    }
  } else {
    networkLines.push(state.lang === 'en' ? 'Network check has not been run on this page.' : '尚未在本页执行网络环境检测。');
  }
  sections.push({ title: state.lang === 'en' ? 'Network exposure' : '网络暴露', lines: networkLines });
  const findings = Array.isArray(report.findings) ? report.findings : [];
  sections.push({
    title: state.lang === 'en' ? 'Findings summary' : '发现项摘要',
    lines: findings.length
      ? findings.slice(0, 8).map(f => localizeFinding(state.lang, f)).map((finding) => `- ${finding.title || finding.id}（${finding.severityLabel || finding.severity}）`)
      : [state.lang === 'en' ? 'No risk findings.' : '没有风险发现。']
  });
  sections.push({
    title: state.lang === 'en' ? 'Boundary' : '边界说明',
    lines: [
      state.lang === 'en'
        ? 'Local risk hints only; not antivirus or a security certification. No page content or input values are uploaded.'
        : '仅为本地风险提示，不是杀毒软件或安全认证；不上传页面内容或输入值。'
    ]
  });
  return sections;
}

function buildReceiptText(sections) {
  return [
    'Safe Web Guard Privacy Receipt',
    '',
    ...sections.flatMap((section) => [section.title, ...section.lines, ''])
  ].join('\n').trim();
}

function renderReceipt(report) {
  const list = $('receiptList');
  if (!list) return;
  list.textContent = '';
  state.receiptText = '';
  if (!report || !state.current) {
    list.appendChild(el('div', 'empty-state', '扫描后生成本页隐私收据：表单数量、第三方域名、追踪器和网络暴露。'));
    return;
  }
  const sections = buildReceiptSections(report, state.current, state.envReport);
  state.receiptText = buildReceiptText(sections);
  for (const section of sections) {
    const box = el('div', 'receipt-section');
    box.appendChild(el('div', 'receipt-section-title', section.title));
    for (const line of section.lines) box.appendChild(el('div', 'receipt-line', line));
    list.appendChild(box);
  }
}

function renderHistoryCompare() {
  const box = $('historyCompare');
  if (!box) return;
  box.textContent = '';
  const host = state.current && state.current.host;
  if (!host) return;
  const items = (state.history || []).filter((item) => item && item.host === host);
  if (items.length < 2) {
    box.appendChild(el('div', 'empty-state', state.lang === 'en' ? 'Not enough local history for this site yet.' : '该站点还没有足够的历史记录进行对比。'));
    return;
  }
  const latest = items[0];
  const previous = items[1];
  const rows = [
    [state.lang === 'en' ? 'Overall score' : '综合分', previous.score, latest.score],
    [state.lang === 'en' ? 'Security score' : '安全分', previous.securityScore, latest.securityScore],
    [state.lang === 'en' ? 'Privacy score' : '隐私分', previous.privacyScore, latest.privacyScore],
    [state.lang === 'en' ? 'Trackers' : '追踪器', previous.trackerCount, latest.trackerCount],
    [state.lang === 'en' ? 'Third-party domains' : '第三方域名', previous.thirdPartyHostCount, latest.thirdPartyHostCount],
    [state.lang === 'en' ? 'Network requests' : '网络请求', previous.networkTotal, latest.networkTotal]
  ];
  const compare = el('div', 'compare-box');
  compare.appendChild(el('div', 'muted', `${state.lang === 'en' ? 'Compare' : '对比'}：${formatTime(previous.time)} → ${formatTime(latest.time)}`));
  for (const [label, before, after] of rows) {
    if (typeof before !== 'number' || typeof after !== 'number') continue;
    const delta = after - before;
    const row = el('div', 'compare-row');
    row.appendChild(el('span', '', label));
    const deltaText = `${before} → ${after}（${delta >= 0 ? '+' : ''}${delta}）`;
    row.appendChild(el('span', delta > 0 ? 'compare-delta-up' : delta < 0 ? 'compare-delta-down' : '', deltaText));
    compare.appendChild(row);
  }
  box.appendChild(compare);
}

function renderHardening() {
  const btn = $('btn-hardening');
  const status = $('hardeningStatus');
  if (!btn) return;
  const active = Boolean(state.settings && state.settings.hardeningActive);
  btn.textContent = active ? '撤销加固' : '一键加固';
  btn.classList.toggle('primary-small', !active);
  if (status) {
    status.textContent = active
      ? '已开启 GPC / WebRTC / 追踪器拦截 / HTTPS 升级'
      : '';
  }
}

function renderResult(result) {
  state.current = result || null;
  if (!result || result.error || result.skipped) {
    renderIdleResult(result || {});
    return;
  }
  renderReport(result);
}

function renderHistory() {
  const list = $('historyList');
  if (!list) return;
  list.textContent = '';
  const items = (state.history || []).slice(0, 6);
  if (items.length === 0) {
    list.appendChild(el('div', 'empty-state', '暂无历史记录。'));
    return;
  }
  for (const item of items) {
    const row = el('div', 'history-row');
    const dot = el('span', 'history-dot');
    dot.style.background = LEVEL_DOT[item.level] || '#4f8cff';
    row.appendChild(dot);

    const main = el('div', 'history-main');
    main.appendChild(el('div', 'history-host', item.host || item.url || '未知站点'));
    const time = item.time ? new Date(item.time).toLocaleString(state.lang, { hour12: false }) : '';
    main.appendChild(el('div', 'history-meta', `${item.label || ''} · ${time}`));
    row.appendChild(main);

    row.appendChild(el('div', 'history-score', `${item.score ?? '--'}分`));
    list.appendChild(row);
  }
  renderHistoryCompare();
  applyLanguage();
}

function renderEnv(report) {
  const box = $('envResult');
  if (!box) return;
  box.textContent = '';
  if (!report || !report.checkedAt) {
    const p = el(
      'p',
      'muted',
      '这个插件可以检测浏览器当前出口 IP、IP 归属与类型、网络延迟和 WebRTC 暴露的 IP，无法读取 VPN 的具体协议、系统 DNS 或输入法名称。只有点击按钮才会发起网络检测；IP 归属查询会把当前出口 IP 发送给 ip-api.com。'
    );
    box.appendChild(p);
    return;
  }

  const grid = el('div', 'env-grid');
  const rows = [
    ['出口 IP', report.exitIp || '未知'],
    ['出口地区', report.country || '未知'],
    ['WARP 标记', report.warp || '未知'],
    ['平均延迟', report.latencyMs !== null && report.latencyMs !== undefined ? `${report.latencyMs} ms` : '未知'],
    ['抖动', report.jitterMs !== null && report.jitterMs !== undefined ? `${report.jitterMs} ms` : '未知'],
    ['请求失败', `${report.failCount ?? 0} 次`],
    ['WebRTC 候选', (report.webrtcIps || []).join('、') || '无公网候选'],
    ['检测时间', new Date(report.checkedAt).toLocaleString(state.lang, { hour12: false })]
  ];
  if (isIpProfileOk(report.ipProfile)) {
    const profile = report.ipProfile;
    rows.push([
      'IP 归属',
      [profile.country, profile.regionName, profile.city].filter(Boolean).join(' / ') || '未知'
    ]);
    rows.push(['运营商', profile.isp || '未知']);
    rows.push(['ASN / 组织', [profile.as, profile.org].filter(Boolean).join(' · ') || '未知']);
    rows.push(['出口类型', classifyExitType(profile)]);
  }
  if (report.speedAt) {
    rows.push(['下载速度', report.downloadMbps != null ? `${report.downloadMbps} Mbps` : '失败或未知']);
    rows.push(['上传速度', report.uploadMbps != null ? `${report.uploadMbps} Mbps` : '失败或未知']);
    if (report.speedPingMs != null) rows.push(['测速延迟', `${report.speedPingMs} ms`]);
    if (Array.isArray(report.speedErrors) && report.speedErrors.length) {
      rows.push(['测速失败项', [...new Set(report.speedErrors)].join('、')]);
    }
    rows.push(['测速时间', new Date(report.speedAt).toLocaleString(state.lang, { hour12: false })]);
  }
  for (const [key, value] of rows) {
    const line = el('div', 'kv-line');
    line.appendChild(el('span', 'kv-key', key));
    line.appendChild(el('span', 'kv-val', String(value)));
    grid.appendChild(line);
  }

  if (report.leak) {
    const leakFinding =
      state.current &&
      state.current.report &&
      (state.current.report.findings || []).some((finding) => finding.id === 'webrtc-leak');
    if (leakFinding) {
      grid.appendChild(el('div', 'warn-line', '⚠ 网页可能通过 WebRTC 绕过代理暴露真实 IP'));
    } else if (state.current && state.current.report && state.current.report.stats && state.current.report.stats.webrtcIpMismatch) {
      grid.appendChild(
        el(
          'div',
          'muted',
          'WebRTC 暴露的 IP 与出口 IP 不一致；当前站点未被标记为代理，因此未按代理泄露计分。如果该站点实际走代理，请在设置里把它加入代理域名列表。'
        )
      );
    } else {
      grid.appendChild(
        el(
          'div',
          'muted',
          '当前网站没有被判断为走代理，WebRTC 显示本机公网 IP 属于正常情况；如果它实际走代理，请到设置里调整“当前网站是否经过代理”。'
        )
      );
    }
  } else if ((report.webrtcIps || []).length > 0) {
    grid.appendChild(el('div', 'ok-line', 'WebRTC 没有发现与出口 IP 不一致的地址'));
  } else {
    grid.appendChild(el('div', 'muted', '没有拿到 WebRTC 地址（可能已被拦截，也可能当前网络没有可用地址）。'));
  }
  if (report.ipProfile && !isIpProfileOk(report.ipProfile)) {
    grid.appendChild(
      el('div', 'muted', 'IP 归属与出口类型查询失败（可能未授权 http 主机权限，或 ip-api.com 不可用）；不影响出口 IP 与 WebRTC 检测。')
    );
  }
  box.appendChild(grid);
  if (state.current && state.current.report) renderReceipt(state.current.report);
  applyLanguage();
}

function renderEnvReportFromState() {
  renderEnv(state.envReport);
}

function switchViewTab(name) {
  const scanTab = $('scanTab');
  const precheckTab = $('precheckTab');
  const scanBtn = $('btn-tab-scan');
  const precheckBtn = $('btn-tab-precheck');
  if (!scanTab || !precheckTab) return;
  const isPrecheck = name === 'precheck';
  scanTab.classList.toggle('hidden', isPrecheck);
  precheckTab.classList.toggle('hidden', !isPrecheck);
  if (scanBtn) scanBtn.classList.toggle('active', !isPrecheck);
  if (precheckBtn) precheckBtn.classList.toggle('active', isPrecheck);
}

function renderPrecheckReport(report, cached = false) {
  const box = $('precheckResult');
  if (!box) return;
  box.textContent = '';
  if (!report || !report.ok) {
    box.appendChild(el('div', 'empty-state', report && report.error ? report.error : '预检失败。'));
    return;
  }

  const accent = LEVEL_DOT[report.level] || '#4f8cff';
  const hero = el('div', 'precheck-hero');
  hero.style.borderColor = accent;
  hero.style.background = `${accent}22`;
  const top = el('div', 'precheck-hero-top');
  const left = el('div');
  left.appendChild(el('div', 'precheck-domain', report.rootDomain || report.domain));
  left.appendChild(el('div', `precheck-label sev-${report.level}`, report.label || report.level));
  left.appendChild(el('div', 'muted', report.enhancedUsed ? '在线补充查询（只发送主域名）' : '仅本机规则'));
  top.appendChild(left);
  const score = el('div', 'precheck-score', String(report.score));
  score.style.color = accent;
  top.appendChild(score);
  hero.appendChild(top);
  const precheckLabelEn = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };
  const precheckSummary =
    state.lang === 'en'
      ? `Overall risk: ${precheckLabelEn[report.level] || report.level} (${report.score ?? '--'}). This is a local risk hint, not a security certification.`
      : report.summary || '';
  hero.appendChild(el('div', 'precheck-summary', precheckSummary));
  if (cached) hero.appendChild(el('div', 'muted', '结果来自本机缓存，24 小时内有效。'));
  box.appendChild(hero);

  const info = report.info || {};
  const rows = [
    ['主域名', report.rootDomain || '未知'],
    ['HTTPS 状态', report.protocol === 'https:' ? '使用 HTTPS' : '使用 HTTP'],
    ['查询方式', report.enhancedUsed ? '在线补充查询（注册信息、公开安全记录、证书、HTTPS 首页）' : '仅本机规则'],
    ['本机黑名单', '已检查（命中时会列为严重风险）']
  ];
  if (info.rdap) {
    if (info.rdap.error) {
      rows.push(['域名注册信息', `查询失败：${info.rdap.error}`]);
    } else {
      rows.push(['域名年龄', info.rdap.ageText || '未知']);
      rows.push(['创建时间', info.rdap.createdAt || '未知']);
      rows.push(['注册商', info.rdap.registrar || '未知']);
      if (info.rdap.statuses && info.rdap.statuses.length) {
        rows.push(['注册状态', info.rdap.statuses.slice(0, 5).join('、')]);
      }
    }
  }
  if (info.probe) {
    if (info.probe.ok) {
      rows.push([
        'HTTPS 探测',
        `${info.probe.finalProtocol || '未知'} · 状态 ${info.probe.status ?? '?'} · ${info.probe.latencyMs ?? '?'} ms`
      ]);
      if (info.probe.finalUrl) rows.push(['最终地址', info.probe.finalUrl]);
    } else {
      rows.push(['HTTPS 探测', `失败：${info.probe.error || '未知'}`]);
    }
  }
  if (info.urlscan) {
    if (info.urlscan.ok) {
      rows.push([
        '公开安全记录',
        info.urlscan.malicious
          ? `发现恶意标记（公开记录 ${info.urlscan.total} 条）`
          : `未发现恶意标记（公开记录 ${info.urlscan.total} 条）`
      ]);
    } else {
      rows.push(['公开安全记录', `查询失败：${info.urlscan.error || '未知'}`]);
    }
  }
  if (info.cert) {
    if (info.cert.error) {
      rows.push(['证书信息', `查询失败：${info.cert.error}`]);
    } else {
      rows.push(['证书有效期', info.cert.notAfter || '未知']);
      if (info.cert.issuer) rows.push(['证书签发者', info.cert.issuer]);
    }
  }
  const grid = el('div', 'domain-info-grid');
  for (const [key, value] of rows) {
    const line = el('div', 'kv-line');
    line.appendChild(el('span', 'kv-key', key));
    line.appendChild(el('span', 'kv-val', String(value)));
    grid.appendChild(line);
  }
  box.appendChild(grid);

  const positives = Array.isArray(report.positives) ? report.positives : [];
  box.appendChild(el('div', 'precheck-section-title', `没发现这些问题（${positives.length}）`));
  const posWrap = el('div', 'positives-list');
  if (positives.length === 0) {
    posWrap.appendChild(el('div', 'empty-state', '没有可列出的安全项。'));
  } else {
    for (const item of positives.slice(0, 10)) posWrap.appendChild(el('div', 'positive-item', String(item)));
  }
  box.appendChild(posWrap);

  const findings = Array.isArray(report.findings) ? report.findings : [];
  box.appendChild(el('div', 'precheck-section-title', `发现的风险（${findings.length}）`));
  const findingsWrap = el('div', 'findings-list');
  if (findings.length === 0) {
    findingsWrap.appendChild(el('div', 'empty-state', '本机规则没有发现明显风险特征。'));
  } else {
    for (const rawFinding of findings) {
      const finding = localizeFinding(state.lang, rawFinding);
      const item = el('div', `finding sev-${finding.severity || 'low'}`);
      const head = el('div', 'finding-head');
      head.appendChild(el('div', 'finding-title', finding.title || '未命名风险'));
      head.appendChild(el('span', `sev-badge ${finding.severity || 'low'}`, finding.severityLabel || '提示'));
      item.appendChild(head);
      if (finding.evidence) item.appendChild(el('div', 'finding-evidence', finding.evidence));
      if (finding.advice) {
        const advice = el('div', 'finding-advice');
        advice.appendChild(el('strong', '', '建议：'));
        advice.appendChild(document.createTextNode(finding.advice));
        item.appendChild(advice);
      }
      findingsWrap.appendChild(item);
    }
  }
  box.appendChild(findingsWrap);
  applyLanguage();
}

async function onPrecheckClick() {
  const inputEl = $('precheckInput');
  const btn = $('btn-precheck');
  const status = $('precheckStatus');
  const box = $('precheckResult');
  const raw = inputEl ? inputEl.value.trim() : '';
  if (!raw) {
    if (status) status.textContent = '请输入网址或域名';
    return;
  }
  state.precheck = null;
  if (btn) {
    btn.disabled = true;
    btn.textContent = '检查中…';
  }
  if (status) {
    status.textContent =
      state.settings && state.settings.enhancedQuery
        ? '正在查询注册信息、公开安全记录和证书，并检查 HTTPS 首页（只发送主域名）…'
        : '正在用本机规则检查…';
  }
  try {
    const res = await send({ type: 'PRECHECK_URL', input: raw });
    if (!res || !res.ok) {
      const message = res && res.error ? res.error : '检查失败';
      if (status) status.textContent = message;
      if (box) {
        box.textContent = '';
        box.appendChild(el('div', 'empty-state', message));
      }
      return;
    }
    if (status) status.textContent = res.cached ? '使用本机缓存结果' : '检查完成';
    state.precheck = [res.report, Boolean(res.cached)];
    renderPrecheckReport(...state.precheck);
  } catch (error) {
    const message = `检查失败：${error && error.message ? error.message : error}`;
    if (status) status.textContent = message;
    showToast(message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '检查';
    }
  }
}

async function scanActive() {
  if (state.scanning || !hasUsableConsent()) return;
  state.scanning = true;
  const btn = $('btn-rescan');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '扫描中…';
  }
  try {
    const result = await send({ type: 'SCAN_ACTIVE_TAB' });
    if (!result) {
      showToast('没有收到扫描结果');
      return;
    }
    if (result.error === 'NO_CONSENT') {
      await refreshState();
      return;
    }
    if (result.error === 'INTERNAL_ERROR') {
      showToast(result.message || '扫描失败');
      return;
    }
    state.current = result;
    renderResult(result);
    await syncHistoryOnly();
  } catch (error) {
    showToast(`扫描失败：${error && error.message ? error.message : error}`);
  } finally {
    state.scanning = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = '重新扫描';
    }
  }
}

async function syncHistoryOnly() {
  try {
    const res = await send({ type: 'GET_STATE' });
    if (res && !res.error) {
      state.history = Array.isArray(res.history) ? res.history : [];
      state.envReport = res.envReport || null;
      state.permissions = res.permissions || state.permissions;
      renderHistory();
    }
  } catch (_) {
    /* ignore refresh failure */
  }
}

async function onConsentClick() {
  const btn = $('btn-consent');
  if (btn) btn.disabled = true;
  setConsentStatus('等待浏览器权限确认窗口…');

  let granted = false;
  try {
    granted = await chrome.permissions.request({
      permissions: ['tabs', 'webRequest'],
      origins: ['https://*/*', 'http://*/*']
    });
  } catch (error) {
    setConsentStatus(`授权请求失败：${error && error.message ? error.message : error}`, true);
    if (btn) btn.disabled = false;
    return;
  }

  if (!granted) {
    setConsentStatus('未授予扫描权限，插件保持关闭。需要时再次点击授权即可。', true);
    if (btn) btn.disabled = false;
    return;
  }

  try {
    await send({ type: 'SET_CONSENT' });
    setConsentStatus('已授权，正在扫描当前页面…');
    await refreshState();
    setConsentStatus('');
  } catch (error) {
    setConsentStatus(`启用失败：${error && error.message ? error.message : error}`, true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function onWhitelistClick() {
  const host = ($('btn-whitelist') && $('btn-whitelist').dataset.host) || (state.current && state.current.host);
  if (!host) return;
  const whitelist = (state.settings && state.settings.whitelist) || [];
  const inList = whitelist.includes(String(host).toLowerCase());
  try {
    const res = await send({ type: 'SET_WHITELIST', host, add: !inList });
    if (res && res.settings) state.settings = res.settings;
    showToast(inList ? '已移出白名单，重新扫描' : '已加入白名单，跳过该站点');
    if (!inList) {
      const result = await send({ type: 'SCAN_ACTIVE_TAB' });
      if (result) renderResult(result);
    } else {
      await scanActive();
    }
  } catch (error) {
    showToast(`操作失败：${error && error.message ? error.message : error}`);
  }
}

async function onClearHistory() {
  try {
    await send({ type: 'CLEAR_HISTORY' });
    state.history = [];
    renderHistory();
    showToast('历史记录已清空');
  } catch (_) {
    showToast('清空失败');
  }
}

function onReportFalsePositiveClick() {
  const current = state.current;
  if (!current || !current.report) {
    showToast('先扫描当前页面，再报告误报或建议');
    return;
  }
  const host = current.host || 'unknown';
  const report = current.report;
  let version = 'unknown';
  try {
    version = chrome.runtime.getManifest().version;
  } catch (_) {
    /* ignore */
  }
  const scores = report.scores || {};
  const findingLines = (report.findings || [])
    .slice(0, 8)
    .map((finding) => `- ${finding.title || finding.id || 'finding'} (${finding.id || 'unknown'})`)
    .join('\n');
  const title = `[False positive] ${host} (v${version})`;
  const body = [
    '### 环境',
    `- 扩展版本：v${version}`,
    `- 页面主机：${host}`,
    `- 综合分：${report.score ?? '--'}（${translateValue(report.label || '未知', state.lang)}）`,
    `- 安全风险分：${scores.security ? scores.security.score : '--'}（${scores.security ? scores.security.label : '未知'}）`,
    `- 隐私暴露分：${scores.privacy ? scores.privacy.score : '--'}（${scores.privacy ? scores.privacy.label : '未知'}）`,
    '',
    '### 误报或建议',
    '请描述哪一项判断不准确、你期望的结果是什么：',
    '',
    '### 本页检测项',
    findingLines || '- 无',
    '',
    '> 此 Issue 由用户手动提交；扩展不会自动上传页面内容、完整 URL 或输入内容。'
  ].join('\n');
  const url =
    'https://github.com/Xenoir-Evan/safe-web-guard/issues/new?title=' +
    encodeURIComponent(title) +
    '&body=' +
    encodeURIComponent(body);
  chrome.tabs.create({ url }).catch(() => {});
}

async function onHardeningClick() {
  const active = Boolean(state.settings && state.settings.hardeningActive);
  try {
    const res = await send({ type: active ? 'UNDO_HARDENING' : 'APPLY_HARDENING' });
    if (!res || !res.settings) {
      showToast('加固设置失败');
      return;
    }
    state.settings = res.settings;
    syncSettingsUI();
    await scanActive();
    showToast(active ? '已撤销加固，恢复之前的开关' : '已开启一键加固：GPC、WebRTC、追踪器拦截、HTTPS 升级');
  } catch (error) {
    showToast(`操作失败：${error && error.message ? error.message : error}`);
  }
}

async function onCopyReceiptClick() {
  if (!state.receiptText) {
    showToast('先扫描当前页面，再复制隐私收据');
    return;
  }
  try {
    await navigator.clipboard.writeText(state.receiptText);
    showToast('隐私收据已复制到剪贴板');
  } catch (_) {
    const ta = document.createElement('textarea');
    ta.value = state.receiptText;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('隐私收据已复制到剪贴板');
    } catch (__) {
      showToast('复制失败，请手动选择文本');
    }
    ta.remove();
  }
}

function onExportReceiptClick() {
  if (!state.receiptText) {
    showToast('先扫描当前页面，再导出隐私收据');
    return;
  }
  const host = (state.current && state.current.host) || 'unknown';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  downloadText(`safe-web-guard-receipt-${host}-${stamp}.md`, state.receiptText, 'text/markdown;charset=utf-8');
  showToast('隐私收据已导出为 Markdown');
}

function onExportHistoryClick() {
  const payload = {
    format: 'safe-web-guard-history',
    version: 1,
    exportedAt: new Date().toISOString(),
    history: state.history || []
  };
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  downloadText(`safe-web-guard-history-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  showToast('本地历史已导出为 JSON');
}

function onHistoryCompareClick() {
  renderHistoryCompare();
  const box = $('historyCompare');
  if (box) box.scrollIntoView({ block: 'nearest' });
  const host = state.current && state.current.host;
  if (!host) showToast('先扫描当前页面');
}

function onExportRulesClick() {
  const file = buildRulesFile(state.settings || {});
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  downloadText(`safe-web-guard-rules-${stamp}.json`, JSON.stringify(file, null, 2), 'application/json;charset=utf-8');
  showToast('本地规则已导出');
}

function onImportRulesClick() {
  const input = $('input-rules-file');
  if (input) {
    input.value = '';
    input.click();
  }
}

async function onRulesFileChange(event) {
  const file = event && event.target && event.target.files ? event.target.files[0] : null;
  if (!file) return;
  if (file.size > 1024 * 1024) {
    showToast('规则文件超过 1 MB，已拒绝');
    event.target.value = '';
    return;
  }
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (_) {
    showToast('规则文件不是有效 JSON');
    event.target.value = '';
    return;
  }
  const parsed = parseRulesFile(data);
  if (!parsed.ok) {
    showToast(parsed.error);
    event.target.value = '';
    return;
  }
  const confirmText = state.lang === 'en'
    ? `Replace local rules? Trusted: ${parsed.counts.whitelist}, proxied: ${parsed.counts.proxyDomains}, blocked: ${parsed.counts.localBlocklist}. Ignored duplicates or invalid entries: ${parsed.counts.invalid}. History, network and page data are unchanged.`
    : `将导入本地规则：\n白名单 ${parsed.counts.whitelist} 条\n代理域名 ${parsed.counts.proxyDomains} 条\n本地黑名单 ${parsed.counts.localBlocklist} 条\n忽略无效/重复项 ${parsed.counts.invalid} 条\n\n这会覆盖当前的本机规则（不会动历史、环境和页面数据）。继续？`;
  if (!window.confirm(confirmText)) {
    event.target.value = '';
    return;
  }
  try {
    const res = await send({ type: 'IMPORT_LOCAL_RULES', data });
    if (!res || !res.ok) {
      showToast(res && res.error ? res.error : '导入失败');
    } else if (res.settings) {
      state.settings = res.settings;
      syncSettingsUI();
      await scanActive();
      showToast(state.lang === 'en' ? 'Local rules imported' : `规则已导入：白名单 ${res.counts ? res.counts.whitelist : '?'}，代理 ${res.counts ? res.counts.proxyDomains : '?'}，黑名单 ${res.counts ? res.counts.localBlocklist : '?'}`);
    }
  } catch (error) {
    showToast(`导入失败：${error && error.message ? error.message : error}`);
  } finally {
    event.target.value = '';
  }
}

async function onForget() {
  try {
    await send({ type: 'SET_CONSENT', value: false });
  } catch (_) {
    /* ignore */
  }
  try {
    await chrome.permissions.remove({
      permissions: ['tabs', 'webRequest'],
      origins: ['https://*/*', 'http://*/*']
    });
  } catch (_) {
    /* ignore */
  }
  try {
    await chrome.storage.local.clear();
  } catch (_) {
    /* ignore */
  }
  location.reload();
}

function isPrivateIPv4(ip) {
  return (
    /^10\./.test(ip) ||
    /^127\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
    /^169\.254\./.test(ip) ||
    /^0\./.test(ip)
  );
}

async function probeWebRtc() {
  try {
    const res = await send({ type: 'RUN_WEBRTC_PROBE' });
    return res && Array.isArray(res.ips) ? res.ips : [];
  } catch (_) {
    return [];
  }
}

function parseTrace(text) {
  const map = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx > 0) map[line.slice(0, idx)] = line.slice(idx + 1);
  }
  return map;
}

async function fetchTrace() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const started = performance.now();
  try {
    const response = await fetch(
      `https://www.cloudflare.com/cdn-cgi/trace?dsh=${Date.now()}_${Math.random().toString(36).slice(2)}`,
      { cache: 'no-store', signal: controller.signal }
    );
    const text = await response.text();
    const elapsed = Math.round(performance.now() - started);
    return { ok: response.ok, text, elapsed };
  } catch (_) {
    return { ok: false, text: '', elapsed: Math.round(performance.now() - started) };
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchIpProfile(ip) {
  if (!ip) return { status: 'fail' };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(buildIpProfileUrl(ip), {
      cache: 'no-store',
      signal: controller.signal
    });
    const data = await response.json();
    return data && typeof data === 'object' ? data : { status: 'fail' };
  } catch (_) {
    return { status: 'fail' };
  } finally {
    clearTimeout(timeout);
  }
}

async function onEnvCheckClick() {
  if (!hasUsableConsent()) {
    showToast('请先同意授权');
    return;
  }
  const btn = $('btn-env');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '检测中…';
  }
  const box = $('envResult');
  if (box) {
    box.textContent = '';
    box.appendChild(el('p', 'muted', '正在检查出口 IP、网络延迟和 WebRTC 暴露的 IP…'));
  }

  try {
    const latencies = [];
    let traceMap = {};
    let failCount = 0;

    for (let i = 0; i < 3; i += 1) {
      const result = await fetchTrace();
      if (result.ok) {
        latencies.push(result.elapsed);
        if (Object.keys(traceMap).length === 0) traceMap = parseTrace(result.text);
      } else {
        failCount += 1;
      }
    }

    const exitIp = traceMap.ip || '';
    const [webrtcIps, ipProfile] = await Promise.all([probeWebRtc(), fetchIpProfile(exitIp)]);
    const latencyMs = latencies.length
      ? Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length)
      : null;
    const jitterMs = latencies.length > 1 ? Math.round(Math.max(...latencies) - Math.min(...latencies)) : null;
    const leak = Boolean(exitIp && webrtcIps.some((ip) => ip !== exitIp));

    const report = {
      checkedAt: Date.now(),
      exitIp,
      country: traceMap.loc || '',
      warp: traceMap.warp || '',
      colo: traceMap.colo || '',
      latencyMs,
      jitterMs,
      failCount,
      webrtcIps,
      leak,
      ipProfile
    };

    state.envReport = report;
    renderEnv(report);
    await send({ type: 'ENV_UPDATED', envReport: report });
    const result = await send({ type: 'SCAN_ACTIVE_TAB' });
    if (result && !result.error) renderResult(result);
    showToast('网络环境检查完成');
  } catch (error) {
    showToast(`检测失败：${error && error.message ? error.message : error}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '检测网络 / VPN';
    }
  }
}

async function onHttpsUpgradeClick() {
  try {
    const tab = await getActiveTab();
    if (!tab || !tab.id || !tab.url || !/^http:\/\//i.test(tab.url)) {
      showToast('当前页面不是 HTTP 地址');
      return;
    }
    const httpsUrl = tab.url.replace(/^http:\/\//i, 'https://');
    await chrome.tabs.update(tab.id, { url: httpsUrl });
    showToast('正在尝试打开 HTTPS 版本；如果网站不支持，可返回上一页');
  } catch (error) {
    showToast(`打开失败：${error && error.message ? error.message : error}`);
  }
}

async function onSpeedTestClick() {
  if (!hasUsableConsent()) {
    showToast('请先同意授权');
    return;
  }
  const btn = $('btn-speed');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '测速中…';
  }
  showToast('正在测试延迟、下载和上传，约 10–30 秒');
  try {
    const res = await send({ type: 'SPEED_TEST' });
    if (!res || !res.ok) {
      showToast(`测速失败：${res && res.error ? res.error : '未知错误'}`);
      return;
    }
    if (res.envReport) state.envReport = res.envReport;
    renderEnv(state.envReport);
    const result = await send({ type: 'SCAN_ACTIVE_TAB' });
    if (result && !result.error) renderResult(result);
    showToast('测速完成');
  } catch (error) {
    showToast(`测速失败：${error && error.message ? error.message : error}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '测速';
    }
  }
}

function onRuntimeMessage(message) {
  if (!message || message.type !== 'SCAN_UPDATED') return;
  if (!hasUsableConsent()) return;
  const result = message.result;
  if (!result) return;
  (async () => {
    const tab = await getActiveTab();
    if (tab && tab.id && result.tabId === tab.id) {
      state.current = result;
      renderResult(result);
      await syncHistoryOnly();
      renderEnv(state.envReport);
    }
  })().catch(() => {});
}

function bindEvents() {
  const verEl = $('appVersion');
  if (verEl) {
    try {
      verEl.textContent = 'v' + chrome.runtime.getManifest().version;
    } catch (_) {
      /* ignore */
    }
  }
  const bind = (id, event, handler) => {
    const node = $(id);
    if (node) node.addEventListener(event, handler);
  };
  bind('btn-consent', 'click', onConsentClick);
  bind('btn-rescan', 'click', scanActive);
  bind('btn-whitelist', 'click', onWhitelistClick);
  bind('btn-clear-history', 'click', onClearHistory);
  bind('btn-env', 'click', onEnvCheckClick);
  bind('btn-https', 'click', onHttpsUpgradeClick);
  bind('btn-speed', 'click', onSpeedTestClick);
  bind('btn-forget', 'click', onForget);
  bind('btn-report', 'click', onReportFalsePositiveClick);
  bind('btn-hardening', 'click', onHardeningClick);
  bind('btn-receipt-copy', 'click', onCopyReceiptClick);
  bind('btn-export-receipt', 'click', onExportReceiptClick);
  bind('btn-export-history', 'click', onExportHistoryClick);
  bind('btn-history-compare', 'click', onHistoryCompareClick);
  bind('btn-export-rules', 'click', onExportRulesClick);
  bind('btn-import-rules', 'click', onImportRulesClick);
  const rulesFile = $('input-rules-file');
  if (rulesFile) rulesFile.addEventListener('change', onRulesFileChange);

  const auto = $('chk-autoscan');
  if (auto) {
    auto.addEventListener('change', async () => {
      const value = Boolean(auto.checked);
      try {
        const res = await send({ type: 'SET_AUTOSCAN', value });
        if (res && res.settings) state.settings = res.settings;
        showToast(value ? '已开启自动扫描' : '已关闭自动扫描');
      } catch (_) {
        showToast('设置失败');
      }
    });
  }

  const webrtc = $('chk-webrtc');
  if (webrtc) {
    webrtc.addEventListener('change', async () => {
      const value = Boolean(webrtc.checked);
      try {
        const res = await send({ type: 'SET_BLOCK_WEBRTC', value });
        if (res && res.settings) state.settings = res.settings;
        syncSettingsUI();
        showToast(value ? '已开启 WebRTC 防泄露，刷新网页生效' : '已关闭 WebRTC 防泄露');
      } catch (_) {
        showToast('设置失败');
      }
    });
  }

  const saveProxy = $('btn-save-proxy');
  if (saveProxy) {
    saveProxy.addEventListener('click', async () => {
      const modeEl = $('sel-proxy-mode');
      const splitEl = $('input-split-domains');
      const mode = modeEl ? modeEl.value : 'auto';
      const splitDomains = splitEl ? splitEl.value : '';
      try {
        const res = await send({ type: 'SET_PROXY_MODE', mode, splitDomains });
        if (res && res.settings) state.settings = res.settings;
        showToast('代理判断设置已保存，重新扫描生效');
        await scanActive();
      } catch (_) {
        showToast('保存失败');
      }
    });
  }

  const blockTrackers = $('chk-block-trackers');
  if (blockTrackers) {
    blockTrackers.addEventListener('change', async () => {
      const value = Boolean(blockTrackers.checked);
      try {
        const res = await send({ type: 'SET_BLOCK_TRACKERS', value });
        if (res && res.settings) state.settings = res.settings;
        syncSettingsUI();
        showToast(value ? '已开启跟踪脚本拦截，刷新网页后生效' : '已关闭跟踪脚本拦截，刷新网页后恢复');
      } catch (_) {
        showToast('设置失败');
      }
    });
  }

  const gpc = $('chk-gpc');
  if (gpc) {
    gpc.addEventListener('change', async () => {
      const value = Boolean(gpc.checked);
      try {
        const res = await send({ type: 'SET_GPC', value });
        if (res && res.settings) state.settings = res.settings;
        syncSettingsUI();
        showToast(value ? '已开启 GPC 隐私信号' : '已关闭 GPC 隐私信号');
      } catch (_) {
        showToast('设置失败');
      }
    });
  }

  const httpsAuto = $('chk-https-auto');
  if (httpsAuto) {
    httpsAuto.addEventListener('change', async () => {
      const value = Boolean(httpsAuto.checked);
      try {
        const res = await send({ type: 'SET_HTTPS_AUTO', value });
        if (res && res.settings) state.settings = res.settings;
        syncSettingsUI();
        showToast(value ? '已开启 HTTP 自动尝试升级 HTTPS（刷新页面生效）' : '已关闭 HTTP 自动升级 HTTPS');
      } catch (_) {
        showToast('设置失败');
      }
    });
  }

  const warning = $('chk-warning');
  if (warning) {
    warning.addEventListener('change', async () => {
      const value = Boolean(warning.checked);
      try {
        const res = await send({ type: 'SET_SHOW_WARNING', value });
        if (res && res.settings) state.settings = res.settings;
        showToast(value ? '已开启高风险警告页' : '已关闭高风险警告页');
      } catch (_) {
        showToast('设置失败');
      }
    });
  }

  const languageSelect = $('sel-language');
  const toggle = $('language-toggle');
  async function changeLanguage(value) {
    toggle.disabled = languageSelect.disabled = true;
    try {
      const res = await send({ type: 'SET_LANGUAGE', value });
      if (!res?.ok || !res.settings) throw new Error('SET_LANGUAGE');
      state.settings = res.settings;
      refreshLanguage();
      showToast('界面语言已保存');
    } catch (error) {
      applyLanguage();
      showToast('设置失败');
    } finally {
      toggle.disabled = languageSelect.disabled = false;
    }
  }
  languageSelect.addEventListener('change', () => changeLanguage(languageSelect.value));
  toggle.addEventListener('click', () => changeLanguage(state.lang === 'en' ? 'zh-CN' : 'en'));

  bind('btn-tab-scan', 'click', () => switchViewTab('scan'));
  bind('btn-tab-precheck', 'click', () => switchViewTab('precheck'));
  bind('btn-precheck', 'click', onPrecheckClick);
  const precheckInput = $('precheckInput');
  if (precheckInput) {
    precheckInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        onPrecheckClick().catch(() => {});
      }
    });
  }

  const enhanced = $('chk-enhanced');
  if (enhanced) {
    enhanced.addEventListener('change', async () => {
      const value = Boolean(enhanced.checked);
      try {
        const res = await send({ type: 'SET_ENHANCED_QUERY', value });
        if (res && res.settings) state.settings = res.settings;
        updatePrecheckModeBadge();
        showToast(value ? '已开启在线增强查询（只发送根域名）' : '已关闭在线增强查询');
      } catch (_) {
        showToast('设置失败');
      }
    });
  }

  const saveBlocklist = $('btn-save-blocklist');
  if (saveBlocklist) {
    saveBlocklist.addEventListener('click', async () => {
      const input = $('input-blocklist');
      try {
        const res = await send({ type: 'SET_LOCAL_BLOCKLIST', value: input ? input.value : '' });
        if (res && res.settings) state.settings = res.settings;
        showToast('本地黑名单已保存');
      } catch (_) {
        showToast('保存失败');
      }
    });
  }

  const clearPrecheckCache = $('btn-clear-precheck-cache');
  if (clearPrecheckCache) {
    clearPrecheckCache.addEventListener('click', async () => {
      try {
        await send({ type: 'CLEAR_PRECHECK_CACHE' });
        state.precheck = null;
        const box = $('precheckResult');
        if (box) {
          box.textContent = '';
          box.appendChild(el('div', 'empty-state', '还没有检查结果。'));
        }
        const status = $('precheckStatus');
        if (status) status.textContent = '';
        showToast('网址预检查询缓存已清空');
      } catch (_) {
        showToast('清空失败');
      }
    });
  }

  chrome.runtime.onMessage.addListener(onRuntimeMessage);

  if (chrome.tabs && chrome.tabs.onActivated) {
    chrome.tabs.onActivated.addListener(() => {
      if (!hasUsableConsent()) return;
      setTimeout(() => {
        scanActive().catch(() => {});
      }, 500);
    });
  }
}

watchLanguage();
function refreshLanguage() {
  applyLanguage();
  if (state.current) renderResult(state.current);
  renderHistory();
  renderEnv(state.envReport);
  if (state.precheck) renderPrecheckReport(...state.precheck);
}
window.addEventListener('languagechange', () => {
  if (state.settings?.language === 'auto') refreshLanguage();
});
applyLanguage();
bindEvents();
try {
  send({ type: 'PANEL_OPEN' });
} catch (_) {
  /* ignore */
}
window.addEventListener('pagehide', () => {
  try {
    send({ type: 'PANEL_CLOSED' });
  } catch (_) {
    /* ignore */
  }
});
refreshState().catch((error) => {
  setConsentStatus(`初始化失败：${error && error.message ? error.message : error}`, true);
});
