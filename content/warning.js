(() => {
  if (globalThis.__safeWebWarningLoaded) return;
  globalThis.__safeWebWarningLoaded = true;

  const HOST_ID = 'safe-web-warning-host';

  function removeWarning() {
    const old = document.getElementById(HOST_ID);
    if (old) old.remove();
  }

  function showWarning(data) {
    removeWarning();
    const host = document.createElement('div');
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });
    const en = data.lang === 'en';
    const level = data.level || 'high';
    const color = level === 'critical' ? '#a371f7' : level === 'high' ? '#e5534b' : '#d4a72c';
    const findings = Array.isArray(data.findings) ? data.findings : [];
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .backdrop { position: fixed; inset: 0; z-index: 2147483647; background: rgba(8, 12, 20, .88); display: flex; align-items: center; justify-content: center; padding: 24px; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #eef2f7; }
        .card { width: min(560px, 100%); max-height: 90vh; overflow: auto; background: #161b22; border: 1px solid ${color}; border-radius: 14px; padding: 24px; box-shadow: 0 20px 80px rgba(0,0,0,.5); box-sizing: border-box; }
        .eyebrow { color: ${color}; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
        h1 { font-size: 22px; margin: 10px 0 6px; }
        .host { color: #9fb0c4; font-size: 14px; word-break: break-all; }
        .summary { margin: 14px 0; line-height: 1.6; }
        .finding { border-top: 1px solid #2a3441; padding: 10px 0; font-size: 13px; line-height: 1.55; }
        .finding strong { color: #fff; }
        .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
        button { border: 1px solid #3a4757; border-radius: 8px; padding: 10px 14px; cursor: pointer; font-size: 13px; background: #212a35; color: #eef2f7; }
        button.primary { background: ${color}; border-color: ${color}; color: #09111a; font-weight: 700; }
        button:hover { filter: brightness(1.12); }
        .note { margin-top: 14px; color: #8d9bad; font-size: 12px; line-height: 1.5; }
      </style>
      <div class="backdrop" role="presentation">
        <section class="card" role="dialog" aria-modal="true" aria-labelledby="swg-title">
          <div class="eyebrow">Safe Web Guard · ${level === 'critical' ? (en ? 'Critical risk' : '严重风险') : (en ? 'High risk' : '高风险')}</div>
          <h1 id="swg-title">${en ? 'This page may be unsafe' : '这个页面可能不安全'}</h1>
          <div class="host">${escapeHtml(data.host || '未知站点')}</div>
          <p class="summary">${escapeHtml(data.summary || '本机规则检测到高风险特征，请谨慎提交信息。')}</p>
          ${findings.map((item) => `<div class="finding"><strong>${escapeHtml(item.title || '风险')}（${escapeHtml(item.severityLabel || '提示')}）</strong><br>${escapeHtml(item.advice || '')}</div>`).join('')}
          <div class="actions">
            <button type="button" id="swg-back" class="primary">${en ? 'Go back' : '返回上一页'}</button>
            <button type="button" id="swg-continue">${en ? 'Continue once' : '继续访问（仅本次）'}</button>
            <button type="button" id="swg-trust">${en ? 'Trust this site and continue' : '信任此站点并继续'}</button>
          </div>
          <div class="note">${en ? 'This warning is based on local checks. Verify the site before continuing. Do not enter passwords, codes or payment information here.' : '这是本地规则给出的风险提示，不是安全认证。确认站点可信后再继续；不要在此页面输入密码、验证码或支付信息。'}</div>
        </section>
      </div>
    `;
    document.documentElement.appendChild(host);

    shadow.getElementById('swg-back').addEventListener('click', () => {
      if (history.length > 1) history.back();
      else location.href = 'about:blank';
    });
    shadow.getElementById('swg-continue').addEventListener('click', () => {
      try {
        chrome.runtime.sendMessage({ type: 'DISMISS_WARNING' });
      } catch (_) { /* ignore */ }
      removeWarning();
    });
    shadow.getElementById('swg-trust').addEventListener('click', () => {
      try {
        chrome.runtime.sendMessage({ type: 'TRUST_SITE', host: data.host }, () => {
          removeWarning();
        });
      } catch (_) {
        removeWarning();
      }
    });
    const first = shadow.getElementById('swg-back');
    if (first && typeof first.focus === 'function') first.focus();
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || message.type !== 'SAFE_WEB_WARNING') return;
    showWarning(message.data || {});
  });

  globalThis.__safeWebShowWarning = showWarning;
})();
