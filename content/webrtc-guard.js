(() => {
  if (window.__safeWebWebrtcGuardInstalled) return;
  window.__safeWebWebrtcGuardInstalled = true;

  const BLOCKED = function RTCPeerConnectionBlocked() {
    throw new DOMException('WebRTC 已被安全上网插件阻止，以防止真实 IP 泄露', 'NotSupportedError');
  };

  try {
    const original = window.RTCPeerConnection || window.webkitRTCPeerConnection;
    if (original && original.prototype) {
      BLOCKED.prototype = original.prototype;
    }
  } catch (_) {
    /* ignore prototype access issues */
  }

  try {
    Object.defineProperty(window, 'RTCPeerConnection', {
      configurable: true,
      enumerable: true,
      writable: true,
      value: BLOCKED
    });
  } catch (_) {
    try {
      window.RTCPeerConnection = BLOCKED;
    } catch (_) {
      /* ignore */
    }
  }

  try {
    if ('webkitRTCPeerConnection' in window) {
      Object.defineProperty(window, 'webkitRTCPeerConnection', {
        configurable: true,
        enumerable: true,
        writable: true,
        value: BLOCKED
      });
    }
  } catch (_) {
    try {
      window.webkitRTCPeerConnection = BLOCKED;
    } catch (_) {
      /* ignore */
    }
  }

  try {
    if (window.RTCDataChannel) {
      /* Data channels alone do not expose IP addresses without RTCPeerConnection. */
    }
  } catch (_) {
    /* ignore */
  }
})();
