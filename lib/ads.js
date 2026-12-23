export const POPUNDER_SRC = "https://sufae.com/1/f7ca677060b4e353c45afc71db2997ac";
export const SOCIAL_BAR_SRC = "https://carwheelcn.com/14/4570bf24b1dd1367fb699674d4d92553";
export const POPUNDER_KEY = "f7ca677060b4e353c45afc71db2997ac";

export const COOLDOWN_KEY = "nba2k27:popunder_last_fired";
export const COOLDOWN_MS = 30 * 60 * 1000;

const CAPTURE_GUARD_KEY = "__nba2k27PopunderCapture";
const SAME_GESTURE_MS = 1500;

function getState() {
  if (typeof window === "undefined") return null;
  return window[CAPTURE_GUARD_KEY] || null;
}

function normalizeUrl(rawUrl) {
  if (!rawUrl) return "";
  try {
    return typeof rawUrl === "string" ? rawUrl : String(rawUrl);
  } catch {
    return "";
  }
}

function shouldCaptureUrl(urlStr) {
  if (!urlStr) return false;
  if (urlStr.includes(POPUNDER_KEY)) return true;
  if (!/^https?:\/\//i.test(urlStr)) return false;
  try {
    const parsed = new URL(urlStr, window.location.href);
    return parsed.origin !== window.location.origin;
  } catch {
    return true;
  }
}

export function isPopunderInCooldown() {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.sessionStorage.getItem(COOLDOWN_KEY);
    if (!raw) return false;
    const lastFired = Number(raw);
    if (!Number.isFinite(lastFired) || lastFired <= 0) return false;
    return Date.now() - lastFired < COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function markPopunderFired() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(COOLDOWN_KEY, String(Date.now()));
  } catch {
    // Ignore storage access errors in restricted/private contexts.
  }
}

function storeCapturedUrl(state, urlStr) {
  state.armed = false;
  state.capturedAt = Date.now();
  if (!isPopunderInCooldown()) {
    state.capturedAdUrl = urlStr;
    return true;
  }
  return false;
}

/**
 * Installs single window.open and HTMLAnchorElement.prototype.click interceptors
 * guarded on window.__nba2k27PopunderCapture.
 * Holds popunder URLs triggered during Play Now instead of interrupting fullscreen playback.
 */
export function installPopunderCapture() {
  if (typeof window === "undefined") return;
  if (window[CAPTURE_GUARD_KEY]?.installed) return;

  const rawWindowOpen = window.open.bind(window);
  const rawAnchorClick =
    typeof HTMLAnchorElement !== "undefined" ? HTMLAnchorElement.prototype.click : null;

  const state = {
    installed: true,
    rawWindowOpen,
    rawAnchorClick,
    armed: false,
    armedAt: 0,
    capturedAt: 0,
    capturedAdUrl: null,
  };

  window.open = function interceptedOpen(url, target, features) {
    const urlStr = normalizeUrl(url);
    if (state.armed && shouldCaptureUrl(urlStr)) {
      storeCapturedUrl(state, urlStr);
      return null;
    }
    return rawWindowOpen(url, target, features);
  };

  if (typeof rawAnchorClick === "function") {
    HTMLAnchorElement.prototype.click = function interceptedAnchorClick() {
      const urlStr = normalizeUrl(this?.href);
      if (state.armed && shouldCaptureUrl(urlStr)) {
        storeCapturedUrl(state, urlStr);
        return undefined;
      }
      return rawAnchorClick.call(this);
    };
  }

  window[CAPTURE_GUARD_KEY] = state;
}

export function capturePopunderUrl(rawUrl) {
  installPopunderCapture();
  const state = getState();
  if (!state) return false;
  const urlStr = normalizeUrl(rawUrl);
  if (!shouldCaptureUrl(urlStr)) return false;
  return storeCapturedUrl(state, urlStr);
}

/**
 * Arms popunder capture for the active Play Now / Back to Main Page gesture.
 * Preserves a URL already captured earlier in the same pointerdown -> mousedown -> click gesture.
 */
export function armPopunderCapture({ reset = false } = {}) {
  installPopunderCapture();
  const state = getState();
  if (!state) return;

  const now = Date.now();
  const inSameGesture =
    state.capturedAt > 0 && now - state.capturedAt < SAME_GESTURE_MS && Boolean(state.capturedAdUrl);

  if (reset && !inSameGesture) {
    state.capturedAdUrl = null;
    state.capturedAt = 0;
  }

  if (!inSameGesture) {
    state.armed = true;
    state.armedAt = now;
  }
}

export function disarmPopunderCapture({ clear = false } = {}) {
  const state = getState();
  if (!state) return;
  state.armed = false;
  if (clear) {
    state.capturedAdUrl = null;
    state.capturedAt = 0;
  }
}

function openWithAnchorFallback(url) {
  try {
    const state = getState();
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.style.position = "fixed";
    a.style.width = "1px";
    a.style.height = "1px";
    a.style.opacity = "0";
    a.style.pointerEvents = "none";
    document.body.appendChild(a);
    if (state?.rawAnchorClick) {
      state.rawAnchorClick.call(a);
    } else {
      a.click();
    }
    a.remove();
    return true;
  } catch {
    return false;
  }
}

/**
 * Releases any held popunder URL when exiting the end screen.
 * Returns true if a held ad was opened (caller should stopPropagation to avoid a duplicate fire).
 */
export function releaseExitPopunder() {
  const state = getState();
  if (!state) return false;

  state.armed = false;
  const url = state.capturedAdUrl;
  state.capturedAdUrl = null;
  state.capturedAt = 0;

  if (!url || isPopunderInCooldown()) return false;

  markPopunderFired();

  let opened = false;
  if (typeof state.rawWindowOpen === "function") {
    try {
      // With "noopener", window.open() always returns null even when the tab opens;
      // only fall back to anchor click if calling rawWindowOpen throws.
      state.rawWindowOpen(url, "_blank", "noopener,noreferrer");
      opened = true;
    } catch {
      opened = false;
    }
  }

  if (!opened) {
    openWithAnchorFallback(url);
  }

  return true;
}
