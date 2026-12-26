(() => {
  if (window.__safeWebLinkGuardInstalled) return;
  window.__safeWebLinkGuardInstalled = true;

  let hostEl = null;
  let shadow = null;
  let tipEl = null;
  let hideTimer = null;
  let hoverTimer = null;
  let lastHref = '';
  let requestSeq = 0;

  function ensureTip() {
    if (hostEl && hostEl.isConnected) return;
    hostEl = document.createElement('div');
    hostEl.id = 'safe-web-link-tip-host';
    hostEl.style.position = 'fixed';
    hostEl.style.zIndex = '2147483647';
    hostEl.style.pointerEvents = 'none';
    hostEl.style.display = 'none';
    hostEl.style.left = '0';
    hostEl.style.top = '0';
    shadow = hostEl.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .tip {
          max-width: 300px;
          padding: 8px 10px;
          border-radius: 9px;
          border: 1px solid #3a4452;
          background: #11161d;
          color: #e6edf3;
          font: 12px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
          box-shadow: 0 8px 24px rgba(0,0,0,0.45);
        }
        .host { font-weight: 700; word-break: break-all; margin-bottom: 2px; }
        .score { font-weight: 700; }
        .summary { color: #9aa7b6; margin-top: 3px; }
        .note { color: #7f8b99; margin-top: 4px; font-size: 11px; }
        .low { color: #2ea44f; }
        .medium { color: #d4a72c; }
        .high { color: #e5534b; }
        .critical { color: #a371f7; }
      </style>
      <div class="tip" role="status"></div>
    `;
    tipEl = shadow.querySelector('.tip');
    (document.documentElement || document.body).appendChild(hostEl);
  }

  function hideTip() {
    if (hostEl) hostEl.style.display = 'none';
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideTip, 180);
  }

  function showTip(data, x, y) {
    ensureTip();
    if (!tipEl) return;
    tipEl.textContent = '';
    const host = document.createElement('div');
    host.className = 'host';
    host.textContent = data.rootDomain || data.host || '未知域名';
    tipEl.appendChild(host);

    const score = document.createElement('div');
    score.className = `score ${data.level || 'low'}`;
    score.textContent = `${data.label || '未知'} · ${data.score ?? '--'} 分`;
    tipEl.appendChild(score);

    const summary = document.createElement('div');
    summary.className = 'summary';
    summary.textContent = data.summary || '本地规则检查结果';
    tipEl.appendChild(summary);

    const note = document.createElement('div');
    note.className = 'note';
    note.textContent = data.enhancedUsed
      ? '本机规则 + 已缓存的补充查询结果（未联网）'
      : '仅本机规则，未联网';
    tipEl.appendChild(note);

    hostEl.style.display = 'block';
    const padding = 12;
    const rect = tipEl.getBoundingClientRect();
    let left = x + 14;
    let top = y + 16;
    if (left + rect.width + padding > window.innerWidth) left = Math.max(padding, window.innerWidth - rect.width - padding);
    if (top + rect.height + padding > window.innerHeight) top = Math.max(padding, y - rect.height - 12);
    hostEl.style.left = `${left}px`;
    hostEl.style.top = `${top}px`;
  }

  function checkLink(anchor, x, y) {
    const rawHref = anchor.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('#')) return;
    let url;
    try {
      url = new URL(anchor.href, location.href);
    } catch (_) {
      return;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    if (url.href === location.href) return;
    if (url.href === lastHref) return;
    lastHref = url.href;
    const seq = ++requestSeq;
    chrome.runtime
      .sendMessage({ type: 'LOCAL_LINK_CHECK', url: url.href })
      .then((res) => {
        if (seq !== requestSeq || !res || !res.ok) return;
        showTip(res, x, y);
      })
      .catch(() => {});
  }

  document.addEventListener(
    'mouseover',
    (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const anchor = target.closest('a[href]');
      if (!anchor) return;
      const x = event.clientX;
      const y = event.clientY;
      clearTimeout(hideTimer);
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => checkLink(anchor, x, y), 260);
    },
    true
  );

  document.addEventListener(
    'mouseout',
    (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('a[href]')) {
        clearTimeout(hoverTimer);
        lastHref = '';
        scheduleHide();
      }
    },
    true
  );

  window.addEventListener('scroll', hideTip, true);
  window.addEventListener('resize', hideTip);
  document.addEventListener('visibilitychange', hideTip);
})();
