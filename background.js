import { uiLanguage, localizeFinding, translateValue } from './i18n.js';
import { evaluateScan } from './scoring.js';
import { buildDomainReport, normalizeTarget, getRootDomain } from './domain.js';
import { TRACKERS } from './rules.js';
import { parseRulesFile } from './rulefile.js';

const DEFAULT_SETTINGS = {
  consent: false,
  autoScan: true,
  blockWebrtc: true,
  proxyMode: 'auto',
  splitDomains: [],
  enhancedQuery: false,
  localBlocklist: [],
  blockTrackers: false,
  sendGPC: true,
  whitelist: [],
  showRiskWarning: false,
  language: 'auto',
  httpsAutoUpgrade: false,
  hardeningActive: false,
  hardeningSnapshot: null
};

const netByTab = new Map();
const latestByTab = new Map();
const scanTimers = new Map();
const warningDismissedByTab = new Set();
let panelOpen = false;
let webRequestReady = false;

async function getSettings() {
  const { settings } = await chrome.storage.local.get(['settings']);
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

async function saveSettings(settings) {
  await chrome.storage.local.set({ settings });
}

async function getEnvReport() {
  const { envReport } = await chrome.storage.local.get(['envReport']);
  return envReport || null;
}

async function speedFetch(url, options = {}, timeoutMs = 25000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: ctrl.signal,
      cache: 'no-store',
      credentials: 'omit'
    });
  } finally {
    clearTimeout(timer);
  }
}

function speedMbps(bytes, ms) {
  if (!ms || ms <= 0 || !bytes) return null;
  return Math.round(((bytes * 8) / ms / 1000) * 100) / 100;
}

async function runSpeedTest() {
  const result = {
    at: Date.now(),
    pingMs: null,
    jitterMs: null,
    downloadMbps: null,
    uploadMbps: null,
    errors: []
  };
  const pings = [];
  for (let i = 0; i < 3; i += 1) {
    try {
      const t0 = performance.now();
      const res = await speedFetch('https://speed.cloudflare.com/__down?bytes=0', {}, 12000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      await res.arrayBuffer();
      pings.push(performance.now() - t0);
    } catch (_) {
      result.errors.push('延迟检测失败');
    }
  }
  if (pings.length > 0) {
    result.pingMs = Math.round(Math.min(...pings));
    if (pings.length > 1) result.jitterMs = Math.round(Math.max(...pings) - Math.min(...pings));
  }
  try {
    const bytes = 2 * 1000 * 1000;
    const t0 = performance.now();
    const res = await speedFetch(`https://speed.cloudflare.com/__down?bytes=${bytes}`, {}, 30000);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = await res.arrayBuffer();
    result.downloadMbps = speedMbps(buf.byteLength, performance.now() - t0);
  } catch (_) {
    result.errors.push('下载测速失败');
  }
  try {
    const bytes = 512 * 1024;
    const body = new Uint8Array(bytes);
    const t0 = performance.now();
    const res = await speedFetch(
      'https://speed.cloudflare.com/__up',
      { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body },
      30000
    );
    if (!res.ok) throw new Error('HTTP ' + res.status);
    await res.arrayBuffer();
    result.uploadMbps = speedMbps(bytes, performance.now() - t0);
  } catch (_) {
    result.errors.push('上传测速失败');
  }
  result.errors = [...new Set(result.errors)];
  return result;
}

const PRECHECK_CACHE_KEY = 'precheckCache';
const PRECHECK_CACHE_TTL = 24 * 60 * 60 * 1000;

async function getPrecheckCache() {
  try {
    const result = await chrome.storage.local.get([PRECHECK_CACHE_KEY]);
    const cache = result[PRECHECK_CACHE_KEY];
    return cache && typeof cache === 'object' ? cache : {};
  } catch (_) {
    return {};
  }
}

async function savePrecheckCache(cache) {
  try {
    const entries = Object.entries(cache)
      .sort((a, b) => (Number(b[1] && b[1].fetchedAt) || 0) - (Number(a[1] && a[1].fetchedAt) || 0))
      .slice(0, 30);
    await chrome.storage.local.set({ [PRECHECK_CACHE_KEY]: Object.fromEntries(entries) });
  } catch (_) {
    /* ignore */
  }
}

async function domainReportForHost(host, settings, protocol = 'https:') {
  const root = getRootDomain(host);
  const cache = await getPrecheckCache();
  const entry = cache[root];
  if (entry && entry.report && entry.report.ok && entry.report.enhancedUsed) {
    return entry.report;
  }
  try {
    const scheme = protocol === 'http:' ? 'http' : 'https';
    return await buildDomainReport(`${scheme}://${host}/`, settings, { network: false });
  } catch (_) {
    return null;
  }
}

async function initPanelBehavior() {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch (_) {
    /* sidePanel may not be ready during early startup */
  }
}
initPanelBehavior();
chrome.runtime.onInstalled.addListener(initPanelBehavior);

function hostOf(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.hostname.toLowerCase();
  } catch (_) {
    return null;
  }
}

function cleanHostPattern(value) {
  const host = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (!host || host.length > 253) return '';
  if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host)) return '';
  return host;
}

function getNet(tabId) {
  if (!netByTab.has(tabId)) {
    netByTab.set(tabId, { hosts: new Map(), totalRequests: 0, errors: 0, startedAt: Date.now() });
  }
  return netByTab.get(tabId);
}

function onBeforeRequest(details) {
  if (details.tabId < 0) return;
  const host = hostOf(details.url);
  if (!host) return;
  const net = getNet(details.tabId);
  if (net.totalRequests >= 5000) return;
  if (!net.hosts.has(host) && net.hosts.size >= 120) return;
  net.totalRequests += 1;
  net.hosts.set(host, (net.hosts.get(host) || 0) + 1);
}

function onErrorOccurred(details) {
  if (details.tabId < 0) return;
  getNet(details.tabId).errors += 1;
}

function ensureWebRequest() {
  if (webRequestReady || !chrome.webRequest || !chrome.webRequest.onBeforeRequest) return;
  try {
    chrome.webRequest.onBeforeRequest.addListener(onBeforeRequest, { urls: ['<all_urls>'] });
    chrome.webRequest.onErrorOccurred.addListener(onErrorOccurred, { urls: ['<all_urls>'] });
    webRequestReady = true;
  } catch (_) {
    webRequestReady = false;
  }
}

async function syncWebRequestPermission() {
  try {
    const has = await chrome.permissions.contains({ permissions: ['webRequest'] });
    if (has) ensureWebRequest();
  } catch (_) {
    /* ignore */
  }
}
try {
  ensureWebRequest();
} catch (_) {
  /* webRequest permission may be optional and not granted yet */
}
syncWebRequestPermission();

const WEBRTC_GUARD_SCRIPT_ID = 'safe-web-webrtc-guard';

async function syncWebrtcGuard(settingsArg) {
  const settings = settingsArg || (await getSettings());
  try {
    const registered = await chrome.scripting
      .getRegisteredContentScripts({ ids: [WEBRTC_GUARD_SCRIPT_ID] })
      .catch(() => []);
    const has = Array.isArray(registered) && registered.length > 0;
    const shouldBlock = Boolean(settings.consent && settings.blockWebrtc !== false);
    if (shouldBlock && !has) {
      await chrome.scripting.registerContentScripts([
        {
          id: WEBRTC_GUARD_SCRIPT_ID,
          js: ['content/webrtc-guard.js'],
          matches: ['http://*/*', 'https://*/*'],
          runAt: 'document_start',
          world: 'MAIN',
          allFrames: true
        }
      ]);
    } else if (!shouldBlock && has) {
      await chrome.scripting.unregisterContentScripts({ ids: [WEBRTC_GUARD_SCRIPT_ID] });
    }
  } catch (_) {
    /* host permission may not be granted yet */
  }
}

async function injectWebrtcGuardIntoActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || !tab.id || !tab.url || !/^https?:/i.test(tab.url)) return;
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      files: ['content/webrtc-guard.js']
    });
  } catch (_) {
    /* page may be restricted */
  }
}

async function injectWebrtcGuard(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      files: ['content/webrtc-guard.js']
    });
  } catch (_) {
    /* page may be restricted */
  }
}

async function showRiskWarning(tabId, result) {
  try {
    const lang = uiLanguage((await getSettings()).language);
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content/warning.js']
    });
    await chrome.tabs.sendMessage(tabId, {
      type: 'SAFE_WEB_WARNING',
      data: {
        lang,
        host: result.host || '',
        title: result.title || '',
        score: result.report.score,
        level: result.report.level,
        label: result.report.label,
        summary: lang === 'en' ? 'Local rules flagged this page. Verify the domain before sharing any information.' : result.report.summary,
        findings: (result.report.findings || []).slice(0, 4).map(f => localizeFinding(lang, f)).map((finding) => ({
          title: finding.title,
          severity: finding.severity,
          severityLabel: finding.severityLabel,
          advice: finding.advice
        }))
      }
    });
  } catch (_) {
    /* restricted pages, or page changed before warning */
  }
}

const REMOVED_LINK_GUARD_SCRIPT_ID = 'safe-web-link-guard';

async function cleanupRemovedLinkGuard() {
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [REMOVED_LINK_GUARD_SCRIPT_ID] });
  } catch (_) {
    /* old script may not exist */
  }
}

async function cleanupOldLinkGuardUI() {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab || !tab.id || !tab.url || !/^https?:/i.test(tab.url)) continue;
      chrome.scripting
        .executeScript({
          target: { tabId: tab.id },
          func: () => {
            const oldTip = document.getElementById('safe-web-link-tip-host');
            if (oldTip) oldTip.remove();
          }
        })
        .catch(() => {});
    }
  } catch (_) {
    /* tabs permission may not be granted */
  }
}

const TRACKER_RESOURCE_TYPES = [
  'script',
  'xmlhttprequest',
  'image',
  'sub_frame',
  'ping',
  'websocket',
  'media',
  'font',
  'stylesheet',
  'object',
  'csp_report',
  'other'
];

const ALL_RESOURCE_TYPES = ['main_frame', ...TRACKER_RESOURCE_TYPES];

function buildNetworkRules(settings) {
  const rules = [];
  let id = 1;
  if (settings.blockTrackers) {
    for (const domain of Object.keys(TRACKERS)) {
      rules.push({
        id: id++,
        priority: 1,
        action: { type: 'block' },
        condition: {
          urlFilter: `||${domain}^`,
          resourceTypes: TRACKER_RESOURCE_TYPES
        }
      });
    }
    for (const host of settings.whitelist || []) {
      const clean = cleanHostPattern(host);
      if (!clean) continue;
      rules.push({
        id: id++,
        priority: 100,
        action: { type: 'allowAllRequests' },
        condition: {
          urlFilter: `||${clean}^`,
          resourceTypes: ['main_frame']
        }
      });
    }
  }
  if (settings.sendGPC !== false) {
    rules.push({
      id: 2000,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [{ header: 'Sec-GPC', operation: 'set', value: '1' }]
      },
      condition: {
        urlFilter: '*',
        resourceTypes: ALL_RESOURCE_TYPES
      }
    });
  }
  if (settings.httpsAutoUpgrade) {
    rules.push({
      id: 3000,
      priority: 10,
      action: { type: 'upgradeScheme' },
      condition: {
        urlFilter: 'http://*',
        resourceTypes: ['main_frame']
      }
    });
  }
  return rules;
}

async function syncNetworkRules(settingsArg) {
  const settings = settingsArg || (await getSettings());
  if (!chrome.declarativeNetRequest) return;
  try {
    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing.map((rule) => rule.id);
    const addRules = settings.consent ? buildNetworkRules(settings) : [];
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  } catch (_) {
    /* declarativeNetRequest may be unavailable or permission not granted */
  }
}

cleanupRemovedLinkGuard().catch(() => {});
cleanupOldLinkGuardUI().catch(() => {});
syncNetworkRules().catch(() => {});

function webrtcProbeInPage() {
  return new Promise((resolve) => {
    const ips = new Set();
    let pc = null;
    let finished = false;
    const isPrivate = (ip) =>
      /^10\./.test(ip) ||
      /^127\./.test(ip) ||
      /^192\.168\./.test(ip) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
      /^169\.254\./.test(ip) ||
      /^0\./.test(ip);
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        if (pc) pc.close();
      } catch (_) {
        /* ignore */
      }
      resolve([...ips]);
    };
    const timer = setTimeout(done, 4000);
    try {
      pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
      });
      pc.onicecandidate = (event) => {
        if (!event.candidate) {
          done();
          return;
        }
        const candidate = event.candidate.candidate || '';
        const match = candidate.match(/([0-9]{1,3}(?:\.[0-9]{1,3}){3})/);
        if (match && !isPrivate(match[1])) ips.add(match[1]);
      };
      pc.createDataChannel('probe');
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(done);
    } catch (_) {
      done();
    }
  });
}

syncWebrtcGuard().catch(() => {});
chrome.permissions.onAdded.addListener((permissions) => {
  if ((permissions.permissions || []).includes('webRequest')) ensureWebRequest();
  scheduleActiveScan();
});

function serializeNet(tabId) {
  const net = netByTab.get(tabId);
  if (!net) return { totalRequests: 0, errors: 0, hosts: [] };
  const hosts = [...net.hosts.entries()]
    .map(([host, count]) => ({ host, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 40);
  return { totalRequests: net.totalRequests, errors: net.errors, hosts };
}

function broadcast(message) {
  chrome.runtime.sendMessage(message).catch(() => {});
}

async function getPermissionState() {
  try {
    const all = await chrome.permissions.getAll();
    const origins = all.origins || [];
    const permissions = all.permissions || [];
    return {
      hosts: origins.some((origin) => origin === '<all_urls>' || origin.includes('http')),
      webRequest: permissions.includes('webRequest'),
      tabs: permissions.includes('tabs')
    };
  } catch (_) {
    return { hosts: false, webRequest: false, tabs: false };
  }
}

async function pushHistory(result) {
  const { history } = await chrome.storage.local.get(['history']);
  const list = Array.isArray(history) ? history : [];
  list.unshift({
    host: result.host,
    url: result.url,
    title: result.title,
    score: result.report.score,
    level: result.report.level,
    label: result.report.label,
    securityScore: result.report.scores && result.report.scores.security ? result.report.scores.security.score : null,
    privacyScore: result.report.scores && result.report.scores.privacy ? result.report.scores.privacy.score : null,
    trackerCount: result.report.stats ? result.report.stats.trackerCount || 0 : 0,
    thirdPartyHostCount: result.report.stats ? result.report.stats.thirdPartyHostCount || 0 : 0,
    networkTotal: result.report.stats ? result.report.stats.networkTotal || 0 : 0,
    time: result.scannedAt,
    findings: (result.report.findings || []).slice(0, 3).map((finding) => ({
      title: finding.title,
      severity: finding.severity
    }))
  });
  await chrome.storage.local.set({ history: list.slice(0, 60) });
}

async function scanTab(tabId, options = {}) {
  const settings = await getSettings();
  if (!settings.consent) {
    return { error: 'NO_CONSENT', message: '尚未同意权限说明' };
  }

  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch (_) {
    return { error: 'NO_TAB', message: '找不到当前标签页' };
  }

  const url = tab && tab.url;
  const pageHost = hostOf(url);
  if (!pageHost) {
    const result = {
      tabId,
      skipped: true,
      reason: 'UNSUPPORTED_URL',
      host: '',
      url: url || '',
      title: tab?.title || '',
      scannedAt: Date.now()
    };
    latestByTab.set(tabId, result);
    broadcast({ type: 'SCAN_UPDATED', result });
    return result;
  }

  if ((settings.whitelist || []).includes(pageHost)) {
    const result = {
      tabId,
      skipped: true,
      reason: 'WHITELIST',
      host: pageHost,
      url: tab.url,
      title: tab.title || '',
      scannedAt: Date.now()
    };
    latestByTab.set(tabId, result);
    broadcast({ type: 'SCAN_UPDATED', result });
    return result;
  }

  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content/scanner.js'] });
  } catch (error) {
    const result = {
      tabId,
      error: 'INJECT_FAILED',
      message: '无法读取当前页面（可能缺少全站权限，或页面属于浏览器内部页面）',
      detail: String(error && error.message ? error.message : error),
      host: pageHost,
      scannedAt: Date.now()
    };
    latestByTab.set(tabId, result);
    broadcast({ type: 'SCAN_UPDATED', result });
    return result;
  }

  if (settings.blockWebrtc !== false) {
    await injectWebrtcGuard(tabId);
  }

  let scan;
  try {
    scan = await chrome.tabs.sendMessage(tabId, { type: 'SAFE_WEB_SCAN' });
  } catch (error) {
    const result = {
      tabId,
      error: 'SCAN_FAILED',
      message: '页面扫描失败',
      detail: String(error && error.message ? error.message : error),
      host: pageHost,
      scannedAt: Date.now()
    };
    latestByTab.set(tabId, result);
    broadcast({ type: 'SCAN_UPDATED', result });
    return result;
  }

  if (!scan || scan.error) {
    const result = {
      tabId,
      error: 'SCAN_FAILED',
      message: '页面扫描返回异常',
      detail: scan && scan.error ? scan.error : '',
      host: pageHost,
      scannedAt: Date.now()
    };
    latestByTab.set(tabId, result);
    broadcast({ type: 'SCAN_UPDATED', result });
    return result;
  }

  const net = serializeNet(tabId);
  let env = await getEnvReport();
  if (env && env.checkedAt && settings.blockWebrtc !== false) {
    try {
      const probe = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: webrtcProbeInPage
      });
      const ips = probe && probe[0] && Array.isArray(probe[0].result) ? probe[0].result : [];
      env = {
        ...env,
        webrtcIps: ips,
        leak: Boolean(env.exitIp && ips.some((ip) => ip !== env.exitIp))
      };
      await chrome.storage.local.set({ envReport: env });
    } catch (_) {
      /* ignore probe failures on restricted pages */
    }
  }
  let domainReport = null;
  try {
    domainReport = await domainReportForHost(pageHost, settings, scan.protocol);
  } catch (_) {
    domainReport = null;
  }
  const report = evaluateScan(scan, net, env, settings, domainReport);
  const result = {
    tabId,
    skipped: false,
    url: scan.url,
    host: scan.host,
    title: scan.title,
    protocol: scan.protocol,
    scannedAt: Date.now(),
    report,
    net: { totalRequests: net.totalRequests, hostCount: net.hosts.length }
  };

  if (
    settings.showRiskWarning &&
    !warningDismissedByTab.has(tabId) &&
    (report.level === 'high' || report.level === 'critical')
  ) {
    await showRiskWarning(tabId, result);
  }

  latestByTab.set(tabId, result);
  if (!options.silentHistory) await pushHistory(result);
  broadcast({ type: 'SCAN_UPDATED', result });
  return result;
}

function scheduleScan(tabId, delay = 600) {
  if (scanTimers.has(tabId)) clearTimeout(scanTimers.get(tabId));
  const timer = setTimeout(async () => {
    scanTimers.delete(tabId);
    const settings = await getSettings();
    if (!settings.consent || !settings.autoScan) return;
    if (!panelOpen) return;
    try {
      const tab = await chrome.tabs.get(tabId);
      if (!tab.active) return;
    } catch (_) {
      return;
    }
    scanTab(tabId, { silentHistory: true }).catch(() => {});
  }, delay);
  scanTimers.set(tabId, timer);
}

async function scheduleActiveScan() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (tab && tab.id) scheduleScan(tab.id, 300);
  } catch (_) {
    /* ignore */
  }
}

chrome.tabs.onActivated.addListener(({ tabId }) => scheduleScan(tabId));
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url) netByTab.delete(tabId);
  if (changeInfo.url) warningDismissedByTab.delete(tabId);
  if (changeInfo.status === 'complete' || changeInfo.url) scheduleScan(tabId);
});
chrome.tabs.onRemoved.addListener((tabId) => {
  netByTab.delete(tabId);
  latestByTab.delete(tabId);
  warningDismissedByTab.delete(tabId);
  if (scanTimers.has(tabId)) {
    clearTimeout(scanTimers.get(tabId));
    scanTimers.delete(tabId);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    switch (message && message.type) {
      case 'GET_STATE': {
        const settings = await getSettings();
        const { history } = await chrome.storage.local.get(['history']);
        const envReport = await getEnvReport();
        const permissions = await getPermissionState();
        sendResponse({
          settings,
          history: Array.isArray(history) ? history : [],
          envReport,
          permissions
        });
        return;
      }

      case 'SET_CONSENT': {
        const settings = await getSettings();
        settings.consent = message.value !== false;
        await saveSettings(settings);
        ensureWebRequest();
        await syncWebrtcGuard(settings);
        await syncNetworkRules(settings);
        await cleanupOldLinkGuardUI();
        if (settings.consent) {
          await injectWebrtcGuardIntoActiveTab();
        }
        sendResponse({ ok: true });
        return;
      }

      case 'PANEL_OPEN': {
        panelOpen = true;
        sendResponse({ ok: true });
        return;
      }

      case 'PANEL_CLOSED': {
        panelOpen = false;
        sendResponse({ ok: true });
        return;
      }

      case 'DISMISS_WARNING': {
        if (sender && sender.tab && sender.tab.id) warningDismissedByTab.add(sender.tab.id);
        sendResponse({ ok: true });
        return;
      }

      case 'TRUST_SITE': {
        const settings = await getSettings();
        const host = cleanHostPattern(message.host);
        if (!host) {
          sendResponse({ ok: false });
          return;
        }
        const set = new Set(settings.whitelist || []);
        set.add(host);
        settings.whitelist = [...set];
        await saveSettings(settings);
        await syncNetworkRules(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'SET_SHOW_WARNING': {
        const settings = await getSettings();
        settings.showRiskWarning = Boolean(message.value);
        await saveSettings(settings);
        if (settings.showRiskWarning) await scheduleActiveScan();
        sendResponse({ ok: true, settings });
        return;
      }

      case 'SET_LANGUAGE': {
        const settings = await getSettings();
        settings.language = ['auto', 'zh-CN', 'en'].includes(message.value) ? message.value : 'auto';
        await saveSettings(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'APPLY_HARDENING': {
        const settings = await getSettings();
        if (!settings.hardeningActive) {
          settings.hardeningSnapshot = {
            sendGPC: settings.sendGPC !== false,
            blockWebrtc: settings.blockWebrtc !== false,
            blockTrackers: Boolean(settings.blockTrackers),
            httpsAutoUpgrade: Boolean(settings.httpsAutoUpgrade)
          };
        }
        settings.sendGPC = true;
        settings.blockWebrtc = true;
        settings.blockTrackers = true;
        settings.httpsAutoUpgrade = true;
        settings.hardeningActive = true;
        await saveSettings(settings);
        await syncWebrtcGuard(settings);
        await syncNetworkRules(settings);
        if (settings.consent) await injectWebrtcGuardIntoActiveTab();
        sendResponse({ ok: true, settings });
        return;
      }

      case 'UNDO_HARDENING': {
        const settings = await getSettings();
        const snapshot = settings.hardeningSnapshot || {};
        settings.sendGPC = snapshot.sendGPC !== false;
        settings.blockWebrtc = snapshot.blockWebrtc !== false;
        settings.blockTrackers = Boolean(snapshot.blockTrackers);
        settings.httpsAutoUpgrade = Boolean(snapshot.httpsAutoUpgrade);
        settings.hardeningActive = false;
        settings.hardeningSnapshot = null;
        await saveSettings(settings);
        await syncWebrtcGuard(settings);
        await syncNetworkRules(settings);
        if (settings.consent) await injectWebrtcGuardIntoActiveTab();
        sendResponse({ ok: true, settings });
        return;
      }

      case 'SET_HTTPS_AUTO': {
        const settings = await getSettings();
        settings.httpsAutoUpgrade = Boolean(message.value);
        if (settings.hardeningActive) {
          settings.hardeningActive = false;
          settings.hardeningSnapshot = null;
        }
        await saveSettings(settings);
        await syncNetworkRules(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'IMPORT_LOCAL_RULES': {
        const parsed = parseRulesFile(message.data);
        if (!parsed.ok) {
          sendResponse({ ok: false, error: parsed.error });
          return;
        }
        const settings = await getSettings();
        settings.whitelist = parsed.whitelist;
        settings.splitDomains = parsed.proxyDomains;
        settings.localBlocklist = parsed.localBlocklist;
        settings.hardeningActive = false;
        settings.hardeningSnapshot = null;
        await saveSettings(settings);
        await syncNetworkRules(settings);
        sendResponse({ ok: true, settings, counts: parsed.counts });
        return;
      }

      case 'SET_BLOCK_WEBRTC': {
        const settings = await getSettings();
        settings.blockWebrtc = Boolean(message.value);
        if (settings.hardeningActive) {
          settings.hardeningActive = false;
          settings.hardeningSnapshot = null;
        }
        await saveSettings(settings);
        await syncWebrtcGuard(settings);
        if (settings.blockWebrtc && settings.consent) await injectWebrtcGuardIntoActiveTab();
        sendResponse({ ok: true, settings });
        return;
      }

      case 'SET_BLOCK_TRACKERS': {
        const settings = await getSettings();
        settings.blockTrackers = Boolean(message.value);
        if (settings.hardeningActive) {
          settings.hardeningActive = false;
          settings.hardeningSnapshot = null;
        }
        await saveSettings(settings);
        await syncNetworkRules(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'SET_GPC': {
        const settings = await getSettings();
        settings.sendGPC = Boolean(message.value);
        if (settings.hardeningActive) {
          settings.hardeningActive = false;
          settings.hardeningSnapshot = null;
        }
        await saveSettings(settings);
        await syncNetworkRules(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'RUN_WEBRTC_PROBE': {
        try {
          const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
          if (!tab || !tab.id) {
            sendResponse({ ok: false, ips: [] });
            return;
          }
          const settings = await getSettings();
          if (settings.consent && settings.blockWebrtc !== false) {
            await injectWebrtcGuard(tab.id);
          }
          const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            world: 'MAIN',
            func: webrtcProbeInPage
          });
          const value = results && results[0] ? results[0].result : [];
          sendResponse({ ok: true, ips: Array.isArray(value) ? value : [] });
        } catch (error) {
          sendResponse({
            ok: false,
            ips: [],
            error: String(error && error.message ? error.message : error)
          });
        }
        return;
      }

      case 'SET_AUTOSCAN': {
        const settings = await getSettings();
        settings.autoScan = Boolean(message.value);
        await saveSettings(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'SET_PROXY_MODE': {
        const settings = await getSettings();
        const allowed = new Set(['auto', 'global', 'split', 'direct']);
        const mode = allowed.has(message.mode) ? message.mode : 'auto';
        settings.proxyMode = mode;
        const raw = Array.isArray(message.splitDomains)
          ? message.splitDomains.join('\n')
          : String(message.splitDomains || '');
        settings.splitDomains = raw
          .split(/[\n,;]+/)
          .map((item) => cleanHostPattern(item))
          .filter(Boolean)
          .slice(0, 200);
        await saveSettings(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'SET_ENHANCED_QUERY': {
        const settings = await getSettings();
        settings.enhancedQuery = Boolean(message.value);
        await saveSettings(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'SET_LOCAL_BLOCKLIST': {
        const settings = await getSettings();
        const raw = String(message.value || '');
        settings.localBlocklist = raw
          .split(/[\n,;]+/)
          .map((item) => cleanHostPattern(item))
          .filter(Boolean)
          .slice(0, 500);
        await saveSettings(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'CLEAR_PRECHECK_CACHE': {
        try {
          await chrome.storage.local.remove(PRECHECK_CACHE_KEY);
        } catch (_) {
          /* ignore */
        }
        sendResponse({ ok: true });
        return;
      }

      case 'PRECHECK_URL': {
        const settings = await getSettings();
        if (!settings.consent) {
          sendResponse({ ok: false, error: '请先同意权限说明并开启扩展' });
          return;
        }
        const target = normalizeTarget(message.input);
        if (!target.ok) {
          sendResponse({ ok: false, error: target.error });
          return;
        }
        const cache = await getPrecheckCache();
        const cached = cache[target.rootDomain];
        const cacheValid =
          cached &&
          cached.report &&
          cached.report.ok &&
          Date.now() - Number(cached.fetchedAt || 0) < PRECHECK_CACHE_TTL;
        const canUseCache =
          cacheValid &&
          !message.force &&
          (Boolean(cached.report.enhancedUsed) || !settings.enhancedQuery);
        if (canUseCache) {
          sendResponse({ ok: true, report: cached.report, cached: true });
          return;
        }
        const report = await buildDomainReport(target, settings, {
          network: Boolean(settings.enhancedQuery)
        });
        if (report && report.ok) {
          cache[target.rootDomain] = {
            fetchedAt: Date.now(),
            report
          };
          await savePrecheckCache(cache);
        }
        sendResponse({ ok: Boolean(report && report.ok), report, cached: false, error: report && report.error });
        return;
      }

      case 'SCAN_ACTIVE_TAB': {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (!tab || !tab.id) {
          sendResponse({ error: 'NO_TAB', message: '找不到当前标签页' });
          return;
        }
        const result = await scanTab(tab.id);
        sendResponse(result);
        return;
      }

      case 'SCAN_TAB': {
        const result = await scanTab(message.tabId);
        sendResponse(result);
        return;
      }

      case 'GET_LAST_SCAN': {
        sendResponse(latestByTab.get(message.tabId) || null);
        return;
      }

      case 'SET_WHITELIST': {
        const settings = await getSettings();
        const host = cleanHostPattern(message.host);
        if (!host) {
          sendResponse({ ok: false });
          return;
        }
        const set = new Set(settings.whitelist || []);
        if (message.add) set.add(host);
        else set.delete(host);
        settings.whitelist = [...set];
        await saveSettings(settings);
        await syncNetworkRules(settings);
        sendResponse({ ok: true, settings });
        return;
      }

      case 'CLEAR_HISTORY': {
        await chrome.storage.local.set({ history: [] });
        sendResponse({ ok: true });
        return;
      }

      case 'ENV_UPDATED': {
        const envReport = message.envReport || null;
        await chrome.storage.local.set({ envReport });
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (tab && tab.id) {
          const settings = await getSettings();
          if (settings.consent) await scanTab(tab.id, { silentHistory: true });
        }
        sendResponse({ ok: true });
        return;
      }

      case 'SPEED_TEST': {
        try {
          const speed = await runSpeedTest();
          const current = (await getEnvReport()) || {};
          const updated = {
            ...current,
            checkedAt: current.checkedAt || speed.at,
            speedAt: speed.at,
            speedPingMs: speed.pingMs,
            speedJitterMs: speed.jitterMs,
            downloadMbps: speed.downloadMbps,
            uploadMbps: speed.uploadMbps,
            speedErrors: speed.errors
          };
          await chrome.storage.local.set({ envReport: updated });
          sendResponse({ ok: true, speed, envReport: updated });
        } catch (error) {
          sendResponse({ ok: false, error: String(error && error.message ? error.message : error) });
        }
        return;
      }

      default:
        sendResponse({ error: 'UNKNOWN_MESSAGE' });
    }
  })().catch((error) => {
    sendResponse({ error: 'INTERNAL_ERROR', message: String(error && error.message ? error.message : error) });
  });
  return true;
});
