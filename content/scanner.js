(() => {
  if (globalThis.SafeWebScanner) return;

  let imeUsed = false;

  document.addEventListener(
    'compositionstart',
    () => {
      imeUsed = true;
    },
    true
  );

  const FIELD_PATTERNS = {
    email: /(e-?mail|邮箱|电子邮件|邮件地址|email|correo)/i,
    phone: /(手机|手机号|手机号码|电话|联系电话|phone|mobile|tel|联络)/i,
    code: /(验证码|校验码|动态码|短信码|verification\s*code|one[- ]?time|otp|sms\s*code)/i,
    username: /(用户名|账号|账户|username|user\s*name|login|account)/i
  };

  const THIRD_PARTY_LOGIN = [
    { name: 'Google', pattern: /google|谷歌/i },
    { name: 'Apple', pattern: /apple|苹果/i },
    { name: 'Microsoft', pattern: /microsoft|微软/i },
    { name: 'GitHub', pattern: /github/i },
    { name: '微信', pattern: /微信|wechat/i },
    { name: 'QQ', pattern: /qq\s*(登录|账号|互联)?|腾讯/i },
    { name: '微博', pattern: /微博|weibo/i },
    { name: 'Facebook', pattern: /facebook|脸书/i },
    { name: 'X (Twitter)', pattern: /twitter|\bx\b/i },
    { name: 'Telegram', pattern: /telegram|电报/i }
  ];

  const SKIP_INPUT_TYPES = new Set([
    'hidden',
    'submit',
    'button',
    'reset',
    'image',
    'file',
    'checkbox',
    'radio',
    'range',
    'color',
    'date',
    'datetime-local',
    'month',
    'week',
    'time'
  ]);

  const RESOURCE_SELECTOR = [
    'script[src]',
    'iframe[src]',
    'img[src]',
    'link[href]',
    'source[src]',
    'video[src]',
    'audio[src]'
  ].join(',');
  const MAX_INPUTS = 200;
  const MAX_FORMS = 30;
  const MAX_LOGIN_CANDIDATES = 300;
  const MAX_RESOURCES = 500;
  const MAX_THIRD_PARTY_HOSTS = 40;

  const ACTIVE_LINK_RELS = new Set([
    'stylesheet',
    'preload',
    'modulepreload',
    'icon',
    'shortcut',
    'apple-touch-icon'
  ]);

  const SAME_ORG_GROUPS = [
    ['google.com', 'googleapis.com', 'gstatic.com', 'googleusercontent.com', 'youtube.com', 'youtu.be', 'ytimg.com', 'googlevideo.com', 'ggpht.com', 'gvt1.com', 'gvt2.com'],
    ['instagram.com', 'cdninstagram.com', 'facebook.com', 'fbcdn.net', 'meta.com', 'whatsapp.com'],
    ['x.com', 'twitter.com', 'twimg.com', 't.co', 'x.ai', 'grok.com'],
    ['github.com', 'githubassets.com', 'githubusercontent.com'],
    ['apple.com', 'icloud.com', 'mzstatic.com', 'apple-cloudkit.com'],
    ['microsoft.com', 'microsoftonline.com', 'live.com', 'msn.com', 'bing.com', 'office.com', 'windows.net', 'windows.com', 'azureedge.net', 'sfx.ms'],
    ['amazon.com', 'amazonaws.com', 'cloudfront.net', 'media-amazon.com', 'ssl-images-amazon.com'],
    ['cloudflare.com', 'cloudflareinsights.com', 'cfassets.com', 'cdnjs.cloudflare.com'],
    ['bilibili.com', 'hdslb.com', 'biliapi.net', 'bilivideo.com', 'acg.tv'],
    ['qq.com', 'gtimg.com', 'qlogo.cn', 'qpic.cn', 'tencent.com', 'weixin.qq.com'],
    ['netflix.com', 'nflxvideo.net', 'nflximg.net', 'nflxext.com', 'nflxso.net'],
    ['reddit.com', 'redd.it', 'redditmedia.com', 'redditstatic.com'],
    ['spotify.com', 'scdn.co', 'spotifycdn.com'],
    ['wikipedia.org', 'wikimedia.org', 'w.wiki']
  ];

  const MULTI_LABEL_SUFFIXES = [
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
    'com.cn', 'net.cn', 'org.cn', 'gov.cn',
    'com.au', 'net.au', 'org.au',
    'co.jp', 'ne.jp', 'or.jp',
    'com.br', 'com.tw', 'com.hk', 'co.kr',
    'com.sg', 'co.in'
  ];

  function baseDomain(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
    if (!host || /^\d+(\.\d+){3}$/.test(host)) return host;
    const parts = host.split('.');
    if (parts.length <= 2) return host;
    const lastTwo = parts.slice(-2).join('.');
    if (MULTI_LABEL_SUFFIXES.includes(lastTwo) && parts.length >= 3) {
      return parts.slice(-3).join('.');
    }
    return lastTwo;
  }

  function orgGroup(hostname) {
    const host = String(hostname || '').toLowerCase();
    for (const group of SAME_ORG_GROUPS) {
      for (const domain of group) {
        if (host === domain || host.endsWith('.' + domain)) return 'org:' + group[0];
      }
    }
    return 'site:' + baseDomain(host);
  }

  function isThirdPartyHost(resourceHost, pageHost) {
    if (!resourceHost || !pageHost) return false;
    if (resourceHost === pageHost) return false;
    return orgGroup(resourceHost) !== orgGroup(pageHost);
  }

  function cleanText(value, max = 140) {
    return String(value || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max);
  }

  function labelForField(el) {
    const parts = [];

    if (el.id) {
      try {
        const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (label) parts.push(label.innerText || label.textContent || '');
      } catch (_) {
        /* ignore invalid selectors */
      }
    }

    const wrappingLabel = el.closest('label');
    if (wrappingLabel) {
      parts.push(wrappingLabel.innerText || wrappingLabel.textContent || '');
    }

    for (const attr of ['aria-label', 'placeholder', 'name', 'id', 'autocomplete', 'title']) {
      const value = el.getAttribute(attr);
      if (value) parts.push(value);
    }

    return cleanText(parts.join(' '));
  }

  function classifyField(el) {
    const tag = (el.tagName || '').toLowerCase();
    const type = (el.getAttribute('type') || (tag === 'input' ? 'text' : tag)).toLowerCase();

    if (tag === 'input' && SKIP_INPUT_TYPES.has(type)) return null;

    const descriptor = labelForField(el);
    const autocomplete = String(el.getAttribute('autocomplete') || '').toLowerCase();

    if (type === 'password') return 'password';
    if (type === 'email' || autocomplete.includes('email') || FIELD_PATTERNS.email.test(descriptor)) {
      return 'email';
    }
    if (type === 'tel' || autocomplete.includes('tel') || FIELD_PATTERNS.phone.test(descriptor)) {
      return 'phone';
    }
    if (autocomplete.includes('one-time-code') || FIELD_PATTERNS.code.test(descriptor)) {
      return 'code';
    }
    if (FIELD_PATTERNS.username.test(descriptor)) return 'username';

    return null;
  }

  function hasVisibleFormControl(form) {
    return [...form.querySelectorAll('input, textarea, select')].some((el) => {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      if (type === 'hidden' || el.disabled || el.hidden) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      return el.getClientRects().length > 0;
    });
  }

  function scanDocument() {
    const protocol = location.protocol;
    const host = location.hostname.toLowerCase();
    const origin = location.origin;

    const fields = [];
    const counts = { email: 0, phone: 0, code: 0, password: 0, username: 0 };
    const allInputs = [...document.querySelectorAll('input, textarea, select')].slice(0, MAX_INPUTS);

    for (const el of allInputs) {
      const category = classifyField(el);
      if (!category) continue;
      counts[category] = (counts[category] || 0) + 1;
      fields.push({
        category,
        tag: el.tagName.toLowerCase(),
        type: cleanText(el.getAttribute('type') || '', 20),
        label: labelForField(el)
      });
      if (fields.length >= 60) break;
    }

    const forms = [];
    let formIndex = 0;
    for (const form of [...document.forms].slice(0, MAX_FORMS)) {
      const formFields = [...form.querySelectorAll('input, textarea, select')]
        .map((el) => classifyField(el))
        .filter(Boolean);
      const actionAttr = form.getAttribute('action') || location.href;
      let actionUrl = null;
      try {
        actionUrl = new URL(actionAttr, location.href);
      } catch (_) {
        actionUrl = null;
      }
      const actionHost = actionUrl ? actionUrl.hostname.toLowerCase() : '';
      const visible = hasVisibleFormControl(form);
      const external = Boolean(visible && actionUrl && actionHost && actionHost !== host);
      const insecure = Boolean(visible && actionUrl && protocol === 'https:' && actionUrl.protocol === 'http:');
      forms.push({
        index: formIndex++,
        actionOrigin: actionUrl ? actionUrl.origin : '',
        actionHost,
        external,
        insecure,
        hasPassword: formFields.includes('password'),
        hasEmail: formFields.includes('email'),
        hasPhone: formFields.includes('phone'),
        hasCode: formFields.includes('code'),
        fieldCount: formFields.length
      });
      if (forms.length >= 40) break;
    }

    const loginMatches = [];
    const seenLoginNames = new Set();
    const clickCandidates = [...document.querySelectorAll(
      'button, a, [role="button"], input[type="submit"], input[type="button"]'
    )].slice(0, MAX_LOGIN_CANDIDATES);
    for (const el of clickCandidates) {
      const text = cleanText(
        `${el.innerText || el.getAttribute('value') || ''} ${el.getAttribute('aria-label') || ''}`,
        80
      );
      if (!text) continue;
      for (const rule of THIRD_PARTY_LOGIN) {
        if (!seenLoginNames.has(rule.name) && rule.pattern.test(text)) {
          seenLoginNames.add(rule.name);
          loginMatches.push({ name: rule.name, label: text.slice(0, 60) });
        }
      }
      if (loginMatches.length >= 8) break;
    }

    const resourceHosts = new Map();
    const mixedSamples = [];
    let totalResources = 0;
    let thirdPartyResourceCount = 0;
    let mixedContentCount = 0;

    for (const el of document.querySelectorAll(RESOURCE_SELECTOR)) {
      if ((el.tagName || '').toLowerCase() === 'link') {
        const rels = String(el.getAttribute('rel') || '')
          .toLowerCase()
          .split(/\s+/)
          .filter(Boolean);
        if (!rels.some((rel) => ACTIVE_LINK_RELS.has(rel))) continue;
      }
      const raw = el.getAttribute('src') || el.getAttribute('href');
      if (!raw) continue;

      let url;
      try {
        url = new URL(raw, location.href);
      } catch (_) {
        continue;
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;

      totalResources += 1;
      const resourceHost = url.hostname.toLowerCase();

      if (protocol === 'https:' && url.protocol === 'http:') {
        mixedContentCount += 1;
        if (mixedSamples.length < 10) {
          mixedSamples.push({
            host: resourceHost,
            kind: (el.tagName || '').toLowerCase()
          });
        }
      }

      if (resourceHost && isThirdPartyHost(resourceHost, host)) {
        thirdPartyResourceCount += 1;
        const item = resourceHosts.get(resourceHost) || { count: 0, kinds: new Set(), http: false };
        item.count += 1;
        item.kinds.add((el.tagName || '').toLowerCase());
        if (url.protocol === 'http:') item.http = true;
        resourceHosts.set(resourceHost, item);
      }

      if (totalResources >= MAX_RESOURCES) break;
    }

    const thirdPartyHosts = [...resourceHosts.entries()]
      .map(([resourceHost, info]) => ({
        host: resourceHost,
        count: info.count,
        kinds: [...info.kinds].slice(0, 5),
        http: info.http
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_THIRD_PARTY_HOSTS);

    const privacyLinkFound = [...document.querySelectorAll('a')].some((a) => {
      const text = `${a.innerText || ''} ${a.getAttribute('href') || ''}`;
      return /隐私|privacy/i.test(text);
    });

    return {
      url: location.origin + location.pathname,
      title: cleanText(document.title, 120),
      host,
      origin,
      protocol,
      counts,
      fields,
      forms,
      thirdPartyLogin: loginMatches,
      totalResources,
      thirdPartyResourceCount,
      thirdPartyHosts,
      mixedContent: { count: mixedContentCount, samples: mixedSamples },
      ime: { used: imeUsed },
      privacyLinkFound
    };
  }

  globalThis.SafeWebScanner = { scan: scanDocument };

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || message.type !== 'SAFE_WEB_SCAN') return;
      try {
        sendResponse(scanDocument());
      } catch (error) {
        sendResponse({ error: String(error && error.message ? error.message : error) });
      }
    });
  }
})();
