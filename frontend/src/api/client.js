import { handleLocalApi } from './localApi';

const TOKEN_KEY = 'rural_edelivery_token';
const SENDER_TOKEN_KEY = 'rural_edelivery_sender_token';
const SERVER_URL_KEY = 'rural_edelivery_server_url';
const FORCE_OFFLINE_KEY = 'rural_edelivery_force_offline';
export const DEFAULT_PUBLIC_SERVER = 'https://resilient-rural-edelivery.onrender.com';
export const DEFAULT_SHARED_SERVER = DEFAULT_PUBLIC_SERVER;
export const DEFAULT_LAN_SERVER = 'http://10.95.46.214:5001';

export function isApkRuntime() {
  if (typeof window === 'undefined') return false;
  const { hostname, protocol } = window.location;
  return hostname === 'appassets.androidplatform.net' || protocol === 'file:';
}

export function normalizeServerUrl(url) {
  return String(url || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/, '');
}

export function getServerUrl() {
  if (typeof window === 'undefined') return '';
  if (localStorage.getItem(FORCE_OFFLINE_KEY) === '1') return '';
  return normalizeServerUrl(localStorage.getItem(SERVER_URL_KEY) || '');
}

export function setServerUrl(url) {
  const clean = normalizeServerUrl(url);
  if (clean) {
    localStorage.removeItem(FORCE_OFFLINE_KEY);
    localStorage.setItem(SERVER_URL_KEY, clean);
  } else {
    localStorage.removeItem(SERVER_URL_KEY);
  }
}

export function setForceOffline(offline) {
  if (offline) {
    localStorage.setItem(FORCE_OFFLINE_KEY, '1');
  } else {
    localStorage.removeItem(FORCE_OFFLINE_KEY);
  }
}

export function isUsingOfflineEngine() {
  if (typeof window === 'undefined') return false;
  if (localStorage.getItem(FORCE_OFFLINE_KEY) === '1') return true;
  if (isApkRuntime()) {
    return !getServerUrl();
  }
  return false;
}

export function buildApiUrl(path) {
  const base = getServerUrl();
  return base ? `${base}/api${path}` : `/api${path}`;
}

export function buildStreamUrl(state, district, block, token) {
  return buildApiUrl(
    `/deliveries/stream?state=${encodeURIComponent(state)}&district=${encodeURIComponent(
      district
    )}&block=${encodeURIComponent(block)}&token=${encodeURIComponent(token)}`
  );
}

export function buildTrackStreamUrl(codes) {
  const list = Array.isArray(codes) ? codes : [codes];
  return buildApiUrl(`/deliveries/public/track/stream?codes=${encodeURIComponent(list.join(','))}`);
}

export async function testServerHealth(candidateUrl, timeoutMs = 8000) {
  const clean = normalizeServerUrl(candidateUrl);
  const url = clean ? `${clean}/api/health` : '/api/health';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.status !== 'ok') {
      throw new Error('Server did not return healthy status.');
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function autoDetectSharedServer() {
  if (typeof window === 'undefined') return { connected: false, mode: 'offline', url: '' };
  if (localStorage.getItem(FORCE_OFFLINE_KEY) === '1') {
    return { connected: false, mode: 'offline', url: '' };
  }

  const saved = getServerUrl();
  if (saved) {
    try {
      await testServerHealth(saved, 8000);
      return { connected: true, mode: 'server', url: saved };
    } catch {
      if (!isApkRuntime() || !saved.includes('trycloudflare.com')) {
        return { connected: false, mode: isApkRuntime() ? 'offline' : 'error', url: saved };
      }
      // Clear expired quick-tunnel URL on APK and fall through to permanent Render server
      setServerUrl('');
    }
  }

  if (isApkRuntime()) {
    try {
      await testServerHealth(DEFAULT_PUBLIC_SERVER, 10000);
      setServerUrl(DEFAULT_PUBLIC_SERVER);
      return { connected: true, mode: 'server', url: DEFAULT_PUBLIC_SERVER };
    } catch {
      // fallback to LAN
    }
    try {
      await testServerHealth(DEFAULT_LAN_SERVER, 1500);
      setServerUrl(DEFAULT_LAN_SERVER);
      return { connected: true, mode: 'server', url: DEFAULT_LAN_SERVER };
    } catch {
      return { connected: false, mode: 'offline', url: '' };
    }
  }

  try {
    const health = await testServerHealth('');
    return {
      connected: true,
      mode: 'server',
      url: window.location.origin,
      networkUrls: health.networkUrls || [],
    };
  } catch {
    return { connected: false, mode: 'error', url: window.location.origin };
  }
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getSenderToken() {
  return localStorage.getItem(SENDER_TOKEN_KEY) || '';
}

export function setSenderToken(token) {
  if (token) {
    localStorage.setItem(SENDER_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(SENDER_TOKEN_KEY);
  }
}

async function requestWithToken(path, options = {}, token = '') {
  if (isUsingOfflineEngine()) {
    return handleLocalApi(path, options, token);
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 65000) : null;
  try {
    response = await fetch(buildApiUrl(path), {
      ...options,
      headers,
      signal: controller ? controller.signal : undefined,
    });
  } catch (err) {
    const target = getServerUrl() || window.location.origin;
    if (err?.name === 'AbortError') {
      throw new Error(
        `Server (${target}) took too long to wake up. Please tap Login again in a few seconds.`
      );
    }
    throw new Error(
      `Cannot reach shared server (${target}). If using the cloud server, wait 20–30s for it to wake up or check Server Sync settings.`
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status >= 502 && response.status <= 504) {
      throw new Error('Cloud server is still waking up or redeploying. Please try again in 15–30 seconds.');
    }
    if (response.status === 401 && token && typeof window !== 'undefined') {
      const role = token === getSenderToken() ? 'sender' : 'partner';
      window.dispatchEvent(
        new CustomEvent('resilient-session-expired', {
          detail: {
            role,
            code: data.code || 'SESSION_EXPIRED',
            message:
              data.error || 'Logged out because this account was signed in on another device.',
          },
        })
      );
    }
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export function apiFetch(path, options = {}) {
  return requestWithToken(path, options, getToken());
}

export function senderApiFetch(path, options = {}) {
  return requestWithToken(path, options, getSenderToken());
}
