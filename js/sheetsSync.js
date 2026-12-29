import { APP_CONFIG } from './config.js';
import {
  buildSpreadsheetWebUrl,
  createInitialState,
  extractSpreadsheetId,
  getParticipantDayCounts,
  normalizeState,
  normalizeTargetValue
} from './state.js';

const DEFAULT_SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const TOKEN_STORAGE_KEY = 'couple_fit_google_token_v1';
const REQUIRED_TABS = ['Settings', 'Participants', 'Logs'];

const syncLog = [];
const pendingLogTimers = new Map();
const offlineQueue = new Map();
let statusListener = null;
let syncLogListener = null;
let authListener = null;

let authState = {
  accessToken: '',
  expiresAt: 0,
  mode: ''
};

function nowTimeStr() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function isLocalhost() {
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1';
}

function loadStoredToken() {
  try {
    const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.accessToken === 'string' &&
      parsed.accessToken &&
      Number(parsed.expiresAt) > Date.now() + 15000
    ) {
      authState = {
        accessToken: parsed.accessToken,
        expiresAt: Number(parsed.expiresAt),
        mode: parsed.mode === 'mock' ? 'mock' : 'google'
      };
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function persistToken() {
  try {
    if (authState.accessToken && authState.expiresAt > Date.now()) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(authState));
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

loadStoredToken();

export function parseUrlParams() {
  try {
    const params = new URLSearchParams(window.location.search);
    const sheetId = extractSpreadsheetId(params.get('sheet') || '');
    const clientId = String(params.get('clientId') || '').trim();
    let mockSheetsApi = '';
    if (isLocalhost()) {
      const candidate = String(params.get('mockSheetsApi') || '').trim();
      if (/^https?:\/\/.+/i.test(candidate)) {
        mockSheetsApi = candidate.replace(/\/+$/, '');
      }
    }
    return { sheetId, clientId, mockSheetsApi };
  } catch {
    return { sheetId: '', clientId: '', mockSheetsApi: '' };
  }
}

function getSheetsApiBase() {
  const { mockSheetsApi } = parseUrlParams();
  if (mockSheetsApi) return mockSheetsApi;
  const cfgBase = String(APP_CONFIG.sheetsApiBaseUrl || '').trim().replace(/\/+$/, '');
  if (cfgBase && /^https?:\/\/.+/i.test(cfgBase)) return cfgBase;
  return DEFAULT_SHEETS_API_BASE;
}

export function isMockSheetsMode() {
  return Boolean(isLocalhost() && parseUrlParams().mockSheetsApi);
}

export function isSignedIn() {
  if (!authState.accessToken) return false;
  if (Date.now() >= authState.expiresAt - 15000) {
    authState = { accessToken: '', expiresAt: 0, mode: '' };
    persistToken();
    return false;
  }
  return true;
}

export function getAuthInfo() {
  const signedIn = isSignedIn();
  return {
    signedIn,
    expiresAt: signedIn ? authState.expiresAt : 0,
    mock: isMockSheetsMode(),
    mode: signedIn ? authState.mode : ''
  };
}

function notifyAuthChange() {
  if (typeof authListener === 'function') {
    authListener(getAuthInfo());
  }
}

function clearAuthToken() {
  authState = { accessToken: '', expiresAt: 0, mode: '' };
  persistToken();
  notifyAuthChange();
}

export function setAuthListener(fn) {
  authListener = fn;
}

export async function signInWithGoogle(clientId = '') {
  if (isMockSheetsMode()) {
    authState = {
      accessToken: 'mock-local-oauth-token',
      expiresAt: Date.now() + 3600 * 1000,
      mode: 'mock'
    };
    persistToken();
    notifyAuthChange();
    return authState.accessToken;
  }

  const resolvedClientId = String(clientId || APP_CONFIG.googleClientId || '').trim();
  if (!resolvedClientId) {
    throw new Error('Google OAuth Client ID is required before signing in.');
  }

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2 || typeof oauth2.initTokenClient !== 'function') {
    throw new Error('Google Identity Services script has not loaded yet. Please check your connection and try again.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: resolvedClientId,
        scope: SHEETS_SCOPE,
        callback: (resp) => {
          if (settled) return;
          settled = true;
          if (!resp || resp.error || !resp.access_token) {
            const msg = resp?.error === 'access_denied'
              ? 'Google sign-in was cancelled.'
              : (resp?.error_description || resp?.error || 'Google sign-in failed.');
            reject(new Error(msg));
            return;
          }
          const expiresInSec = Number(resp.expires_in) || 3600;
          authState = {
            accessToken: resp.access_token,
            expiresAt: Date.now() + expiresInSec * 1000,
            mode: 'google'
          };
          persistToken();
          notifyAuthChange();
          resolve(authState.accessToken);
        },
        error_callback: (err) => {
          if (settled) return;
          settled = true;
          const type = err?.type || '';
          const msg = type === 'popup_closed'
            ? 'Google sign-in popup was closed before completing.'
            : (type === 'popup_failed_to_open'
              ? 'Google sign-in popup was blocked by the browser.'
              : 'Google sign-in could not be completed.');
          reject(new Error(msg));
        }
      });
      tokenClient.requestAccessToken({ prompt: '' });
    } catch (err) {
      if (!settled) {
        settled = true;
        reject(new Error(err?.message || 'Unable to start Google sign-in.'));
      }
    }
  });
}

export function signOutGoogle() {
  const token = authState.accessToken;
  const wasGoogle = authState.mode === 'google';
  clearAuthToken();
  if (wasGoogle && token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token, () => {});
    } catch {
      // Best-effort revoke
    }
  }
}

export function setSyncStatusListener(fn) {
  statusListener = fn;
}

export function setSyncLogListener(fn) {
  syncLogListener = fn;
}

export function emitSyncStatus(status, label) {
  if (typeof statusListener === 'function') {
    statusListener(status, label);
  }
}

export function getSyncLog() {
  return [...syncLog];
}

export function recordSyncEvent({ env, action, status, latencyMs, detail = '' }) {
  syncLog.unshift({
    time: nowTimeStr(),
    env: env === 'test' ? 'TEST' : 'PROD',
    action,
    status,
    latencyMs: typeof latencyMs === 'number' ? `${Math.round(latencyMs)}ms` : String(latencyMs || '—'),
    detail
  });
  if (syncLog.length > 20) syncLog.length = 20;
  if (typeof syncLogListener === 'function') {
    syncLogListener(getSyncLog());
  }
}

export function isValidSheetId(id) {
  return Boolean(extractSpreadsheetId(id));
}

export function buildPartnerShareUrl(sheetId, clientId = '') {
  const id = extractSpreadsheetId(sheetId);
  const base = window.location.origin + window.location.pathname;
  const params = new URLSearchParams();
  if (id) {
    params.set('sheet', id);
  }
  const trimmedCid = String(clientId || '').trim();
  const defaultCid = String(APP_CONFIG.googleClientId || '').trim();
  if (trimmedCid && trimmedCid !== defaultCid) {
    params.set('clientId', trimmedCid);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

function formatTargetCell(val) {
  const n = normalizeTargetValue(val);
  return n === null ? '' : n;
}

function parseStartDateCell(val) {
  const s = String(val ?? '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

function buildSettingsRows(state) {
  return [
    ['Key', 'Value'],
    ['challengeTitle', state.challengeTitle || 'Welcome 2027 Fitness Challenge'],
    ['startDate', state.startDate || '']
  ];
}

function buildParticipantsRows(state) {
  const rows = [['Id', 'Name', 'ColorIndex', 'PushupsTarget', 'PullupsTarget', 'SquatsTarget', 'Order']];
  (state.participants || []).forEach((p, idx) => {
    rows.push([
      p.id,
      p.name,
      Number.isInteger(p.colorIndex) ? p.colorIndex : idx,
      formatTargetCell(p.targets?.pushups),
      formatTargetCell(p.targets?.pullups),
      formatTargetCell(p.targets?.squats),
      idx
    ]);
  });
  return rows;
}

function buildLogsRows(state) {
  const rows = [['Day', 'ParticipantId', 'Pushups', 'Pullups', 'Squats', 'UpdatedAt']];
  const ts = new Date().toISOString();
  for (let d = 1; d <= 5; d += 1) {
    const dayObj = state.logs?.[d] || {};
    Object.keys(dayObj).forEach(pid => {
      const entry = dayObj[pid];
      if (!entry) return;
      const push = Math.max(0, Math.floor(Number(entry.pushups) || 0));
      const pull = Math.max(0, Math.floor(Number(entry.pullups) || 0));
      const sq = Math.max(0, Math.floor(Number(entry.squats) || 0));
      if (push > 0 || pull > 0 || sq > 0) {
        rows.push([d, pid, push, pull, sq, ts]);
      }
    });
  }
  return rows;
}

function buildAllValueRanges(state) {
  return [
    { range: 'Settings!A1', values: buildSettingsRows(state) },
    { range: 'Participants!A1', values: buildParticipantsRows(state) },
    { range: 'Logs!A1', values: buildLogsRows(state) }
  ];
}

function parseValueRangesToState(valueRanges = []) {
  const byTab = {};
  valueRanges.forEach(vr => {
    const rangeName = String(vr?.range || '');
    const tabName = rangeName.split('!')[0].replace(/^'|'$/g, '');
    byTab[tabName] = Array.isArray(vr?.values) ? vr.values : [];
  });

  // 1. Settings
  const settings = {};
  const settingsRows = byTab.Settings || [];
  settingsRows.forEach((row, idx) => {
    if (!Array.isArray(row) || row.length === 0) return;
    const key = String(row[0] ?? '').trim();
    if (!key || (idx === 0 && key.toLowerCase() === 'key')) return;
    settings[key] = row[1] !== undefined ? String(row[1]).trim() : '';
  });

  // 2. Participants (blank targets MUST remain null, never 0)
  const rawPartRows = byTab.Participants || [];
  const parsedParts = [];
  rawPartRows.forEach((row, idx) => {
    if (!Array.isArray(row) || row.length === 0) return;
    const id = String(row[0] ?? '').trim();
    const name = String(row[1] ?? '').trim();
    if (idx === 0 && id.toLowerCase() === 'id') return;
    if (!id && !name) return;
    const colorIndex = row[2] !== undefined && row[2] !== '' && Number.isFinite(Number(row[2]))
      ? Math.floor(Number(row[2]))
      : parsedParts.length;
    const order = row[6] !== undefined && row[6] !== '' && Number.isFinite(Number(row[6]))
      ? Number(row[6])
      : idx;
    parsedParts.push({
      order,
      rowIdx: idx,
      participant: {
        id: id || undefined,
        name: name || id,
        colorIndex,
        targets: {
          pushups: normalizeTargetValue(row[3]),
          pullups: normalizeTargetValue(row[4]),
          squats: normalizeTargetValue(row[5])
        }
      }
    });
  });

  parsedParts.sort((a, b) => (a.order - b.order) || (a.rowIdx - b.rowIdx));
  const participants = parsedParts.map(x => x.participant);

  // 3. Logs
  const logs = { 1: {}, 2: {}, 3: {}, 4: {}, 5: {} };
  const logRows = byTab.Logs || [];
  logRows.forEach((row, idx) => {
    if (!Array.isArray(row) || row.length < 2) return;
    const rawDay = String(row[0] ?? '').trim();
    if (idx === 0 && rawDay.toLowerCase() === 'day') return;
    const day = Math.floor(Number(rawDay));
    const pid = String(row[1] ?? '').trim();
    if (day >= 1 && day <= 5 && pid) {
      logs[day][pid] = {
        pushups: Math.max(0, Math.floor(Number(row[2]) || 0)),
        pullups: Math.max(0, Math.floor(Number(row[3]) || 0)),
        squats: Math.max(0, Math.floor(Number(row[4]) || 0))
      };
    }
  });

  return normalizeState({
    challengeTitle: settings.challengeTitle,
    startDate: parseStartDateCell(settings.startDate),
    participants: participants.length > 0 ? participants : undefined,
    logs
  });
}

async function sheetsFetch(url, { method = 'GET', body = null, env = 'prod', actionLabel = 'API', silentError = false } = {}) {
  if (!isSignedIn()) {
    emitSyncStatus('error', 'Sign-in Needed');
    const err = new Error('Please sign in with Google to sync with Google Sheets.');
    err.code = 'AUTH_REQUIRED';
    throw err;
  }

  const started = performance.now();
  const headers = {
    Authorization: `Bearer ${authState.accessToken}`
  };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      cache: 'no-store'
    });
    const latencyMs = performance.now() - started;

    let data = null;
    const text = await res.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
    }

    if (res.status === 401) {
      clearAuthToken();
      recordSyncEvent({ env, action: actionLabel, status: 'HTTP 401', latencyMs, detail: 'Token expired' });
      emitSyncStatus('error', 'Sign-in Needed');
      const err = new Error('Google sign-in expired. Please sign in again.');
      err.status = 401;
      err.code = 'AUTH_EXPIRED';
      throw err;
    }

    if (!res.ok) {
      if (!silentError) {
        recordSyncEvent({
          env,
          action: actionLabel,
          status: `HTTP ${res.status}`,
          latencyMs,
          detail: data?.error?.message || ''
        });
        emitSyncStatus('error', 'Sync Error');
      }
      const err = new Error(data?.error?.message || `Google Sheets API returned HTTP ${res.status}`);
      err.status = res.status;
      err.body = data;
      throw err;
    }

    recordSyncEvent({ env, action: actionLabel, status: '200 OK', latencyMs });
    return { data, latencyMs };
  } catch (err) {
    if (err.status || err.code) throw err;
    const latencyMs = performance.now() - started;
    if (!navigator.onLine) {
      recordSyncEvent({ env, action: actionLabel, status: 'OFFLINE', latencyMs });
      emitSyncStatus('offline', 'Offline');
    } else {
      recordSyncEvent({ env, action: actionLabel, status: 'NETWORK ERR', latencyMs });
      emitSyncStatus('error', 'Sync Error');
    }
    throw err;
  }
}

async function ensureRequiredTabs(id, env) {
  const apiBase = getSheetsApiBase();
  const metaRes = await sheetsFetch(`${apiBase}/${id}?fields=sheets.properties.title`, {
    method: 'GET',
    env,
    actionLabel: 'GET sheetMeta'
  });
  const existingTitles = new Set(
    (metaRes.data?.sheets || []).map(s => s?.properties?.title).filter(Boolean)
  );
  const missing = REQUIRED_TABS.filter(t => !existingTitles.has(t));

  if (missing.length > 0) {
    await sheetsFetch(`${apiBase}/${id}:batchUpdate`, {
      method: 'POST',
      body: {
        requests: missing.map(title => ({
          addSheet: { properties: { title } }
        }))
      },
      env,
      actionLabel: `addSheets (${missing.join(',')})`
    });

    const seed = createInitialState();
    const initRanges = [];
    if (missing.includes('Settings')) {
      initRanges.push({ range: 'Settings!A1', values: buildSettingsRows(seed) });
    }
    if (missing.includes('Participants')) {
      initRanges.push({ range: 'Participants!A1', values: buildParticipantsRows(seed) });
    }
    if (missing.includes('Logs')) {
      initRanges.push({ range: 'Logs!A1', values: buildLogsRows(seed) });
    }
    if (initRanges.length > 0) {
      await sheetsFetch(`${apiBase}/${id}/values:batchUpdate`, {
        method: 'POST',
        body: { valueInputOption: 'USER_ENTERED', data: initRanges },
        env,
        actionLabel: 'batchUpdate initTabs'
      });
    }
  }
}

export async function createChallengeSpreadsheet({ title, env = 'prod', initialState } = {}) {
  const apiBase = getSheetsApiBase();
  const startedAll = performance.now();
  const sheetTitle = String(title || 'Welcome 2027 Fitness Challenge').trim() || 'Welcome 2027 Fitness Challenge';
  const seedState = initialState ? normalizeState(initialState) : createInitialState();

  emitSyncStatus('syncing', 'Creating Sheet…');
  const createdRes = await sheetsFetch(apiBase, {
    method: 'POST',
    body: {
      properties: { title: sheetTitle },
      sheets: REQUIRED_TABS.map(t => ({ properties: { title: t } }))
    },
    env,
    actionLabel: 'POST createSheet'
  });

  const spreadsheetId = createdRes.data?.spreadsheetId;
  if (!spreadsheetId) {
    emitSyncStatus('error', 'Sync Error');
    throw new Error('Google Sheets API did not return a spreadsheetId.');
  }

  await sheetsFetch(`${apiBase}/${spreadsheetId}/values:batchUpdate`, {
    method: 'POST',
    body: {
      valueInputOption: 'USER_ENTERED',
      data: buildAllValueRanges(seedState)
    },
    env,
    actionLabel: 'batchUpdate init'
  });

  emitSyncStatus('synced', 'Synced ✓');
  return {
    spreadsheetId,
    spreadsheetUrl: createdRes.data?.spreadsheetUrl || buildSpreadsheetWebUrl(spreadsheetId),
    latencyMs: Math.round(performance.now() - startedAll)
  };
}

export async function fetchStateFromSheet(sheetId, env = 'prod') {
  const id = extractSpreadsheetId(sheetId);
  if (!id) {
    throw new Error('Please enter a valid Google Sheet ID or URL.');
  }
  const apiBase = getSheetsApiBase();
  const batchGetUrl = `${apiBase}/${id}/values:batchGet?ranges=Settings!A1:B20&ranges=Participants!A1:G100&ranges=Logs!A1:F200`;

  emitSyncStatus('syncing', 'Syncing…');
  let res;
  try {
    res = await sheetsFetch(batchGetUrl, {
      method: 'GET',
      env,
      actionLabel: 'GET batchGet',
      silentError: true
    });
  } catch (err) {
    if (err.status === 400) {
      await ensureRequiredTabs(id, env);
      res = await sheetsFetch(batchGetUrl, {
        method: 'GET',
        env,
        actionLabel: 'GET batchGet'
      });
    } else {
      if (err.status && err.status !== 401) {
        recordSyncEvent({
          env,
          action: 'GET batchGet',
          status: `HTTP ${err.status}`,
          latencyMs: 0,
          detail: err.message
        });
        emitSyncStatus('error', 'Sync Error');
      }
      throw err;
    }
  }

  const normalized = parseValueRangesToState(res.data?.valueRanges || []);
  emitSyncStatus('synced', 'Synced ✓');
  return { state: normalized, raw: res.data, latencyMs: res.latencyMs };
}

async function upsertLogRow({ env, sheetId, day, participantId, counts, actionLabel }) {
  const apiBase = getSheetsApiBase();
  const startedAll = performance.now();
  const getRes = await sheetsFetch(`${apiBase}/${sheetId}/values/Logs!A1:F200`, {
    method: 'GET',
    env,
    actionLabel: `GET Logs (${actionLabel})`
  });

  const rows = Array.isArray(getRes.data?.values) ? getRes.data.values : [];
  let matchRowNumber = -1;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 2) continue;
    if (i === 0 && String(row[0]).trim().toLowerCase() === 'day') continue;
    if (Math.floor(Number(row[0])) === Number(day) && String(row[1]).trim() === String(participantId)) {
      matchRowNumber = i + 1;
      break;
    }
  }

  const rowValues = [
    Number(day),
    String(participantId),
    Math.max(0, Math.floor(Number(counts?.pushups) || 0)),
    Math.max(0, Math.floor(Number(counts?.pullups) || 0)),
    Math.max(0, Math.floor(Number(counts?.squats) || 0)),
    new Date().toISOString()
  ];

  let writeRes;
  if (matchRowNumber > 0) {
    const range = `Logs!A${matchRowNumber}:F${matchRowNumber}`;
    writeRes = await sheetsFetch(
      `${apiBase}/${sheetId}/values/${range}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        body: { range, values: [rowValues] },
        env,
        actionLabel: `PUT ${actionLabel}`
      }
    );
  } else {
    writeRes = await sheetsFetch(
      `${apiBase}/${sheetId}/values/Logs!A:F:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        body: { values: [rowValues] },
        env,
        actionLabel: `APPEND ${actionLabel}`
      }
    );
  }

  emitSyncStatus('synced', 'Synced ✓');
  return {
    data: writeRes.data,
    latencyMs: performance.now() - startedAll
  };
}

export function queueLogSave({ env = 'prod', sheetId, day, participantId, counts }) {
  const id = extractSpreadsheetId(sheetId);
  if (!id) {
    emitSyncStatus('demo', 'Sign in required');
    return;
  }
  if (!isSignedIn()) {
    emitSyncStatus('error', 'Sign-in Needed');
    return;
  }

  const key = `${env}:${day}:${participantId}`;
  if (pendingLogTimers.has(key)) {
    clearTimeout(pendingLogTimers.get(key));
  }
  emitSyncStatus('syncing', 'Saving…');

  const countsSnapshot = {
    pushups: Math.max(0, Math.floor(Number(counts?.pushups) || 0)),
    pullups: Math.max(0, Math.floor(Number(counts?.pullups) || 0)),
    squats: Math.max(0, Math.floor(Number(counts?.squats) || 0))
  };

  const timer = setTimeout(async () => {
    pendingLogTimers.delete(key);
    const label = `D${day}·${participantId}`;
    try {
      await upsertLogRow({
        env,
        sheetId: id,
        day,
        participantId,
        counts: countsSnapshot,
        actionLabel: label
      });
      offlineQueue.delete(key);
    } catch (err) {
      if (err?.status !== 401 && err?.code !== 'AUTH_REQUIRED' && err?.code !== 'AUTH_EXPIRED') {
        offlineQueue.set(key, {
          env,
          sheetId: id,
          day,
          participantId,
          counts: countsSnapshot,
          actionLabel: label
        });
        if (!navigator.onLine) {
          emitSyncStatus('offline', 'Offline · Queued');
        }
      }
    }
  }, 600);

  pendingLogTimers.set(key, timer);
}

export async function saveConfigToSheet({ env = 'prod', sheetId, state }) {
  const id = extractSpreadsheetId(sheetId);
  if (!id) return null;
  const apiBase = getSheetsApiBase();
  const startedAll = performance.now();
  emitSyncStatus('syncing', 'Saving…');

  const clearBody = { ranges: ['Settings!A1:B20', 'Participants!A1:G100'] };
  try {
    await sheetsFetch(`${apiBase}/${id}/values:batchClear`, {
      method: 'POST',
      body: clearBody,
      env,
      actionLabel: 'batchClear config',
      silentError: true
    });
  } catch (err) {
    if (err.status === 400) {
      await ensureRequiredTabs(id, env);
      await sheetsFetch(`${apiBase}/${id}/values:batchClear`, {
        method: 'POST',
        body: clearBody,
        env,
        actionLabel: 'batchClear config'
      });
    } else {
      if (err.status && err.status !== 401) {
        recordSyncEvent({ env, action: 'batchClear config', status: `HTTP ${err.status}`, latencyMs: 0, detail: err.message });
        emitSyncStatus('error', 'Sync Error');
      }
      throw err;
    }
  }

  const res = await sheetsFetch(`${apiBase}/${id}/values:batchUpdate`, {
    method: 'POST',
    body: {
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: 'Settings!A1', values: buildSettingsRows(state) },
        { range: 'Participants!A1', values: buildParticipantsRows(state) }
      ]
    },
    env,
    actionLabel: 'saveConfig'
  });

  emitSyncStatus('synced', 'Synced ✓');
  return { data: res.data, latencyMs: performance.now() - startedAll };
}

export async function saveAllToSheet({ env = 'prod', sheetId, state }) {
  const id = extractSpreadsheetId(sheetId);
  if (!id) return null;
  const apiBase = getSheetsApiBase();
  const startedAll = performance.now();
  emitSyncStatus('syncing', 'Saving…');

  const clearBody = { ranges: ['Settings!A1:B20', 'Participants!A1:G100', 'Logs!A1:F200'] };
  try {
    await sheetsFetch(`${apiBase}/${id}/values:batchClear`, {
      method: 'POST',
      body: clearBody,
      env,
      actionLabel: 'batchClear all',
      silentError: true
    });
  } catch (err) {
    if (err.status === 400) {
      await ensureRequiredTabs(id, env);
      await sheetsFetch(`${apiBase}/${id}/values:batchClear`, {
        method: 'POST',
        body: clearBody,
        env,
        actionLabel: 'batchClear all'
      });
    } else {
      if (err.status && err.status !== 401) {
        recordSyncEvent({ env, action: 'batchClear all', status: `HTTP ${err.status}`, latencyMs: 0, detail: err.message });
        emitSyncStatus('error', 'Sync Error');
      }
      throw err;
    }
  }

  const res = await sheetsFetch(`${apiBase}/${id}/values:batchUpdate`, {
    method: 'POST',
    body: {
      valueInputOption: 'USER_ENTERED',
      data: buildAllValueRanges(state)
    },
    env,
    actionLabel: 'saveAll'
  });

  emitSyncStatus('synced', 'Synced ✓');
  return { data: res.data, latencyMs: performance.now() - startedAll };
}

export async function flushOfflineQueue() {
  if (offlineQueue.size === 0 || !isSignedIn()) return;
  const items = Array.from(offlineQueue.entries());
  for (const [key, item] of items) {
    try {
      await upsertLogRow({
        ...item,
        actionLabel: `retry:${item.actionLabel}`
      });
      offlineQueue.delete(key);
    } catch {
      // Leave in queue for next online event
    }
  }
}

export async function runLiveRoundTripTest(testSheetId, testState) {
  const startedAll = performance.now();
  const steps = [];
  const id = extractSpreadsheetId(testSheetId);
  if (!id) {
    return {
      ok: false,
      steps: [],
      totalMs: 0,
      error: 'Please create or enter a valid Test Backing Sheet ID first.'
    };
  }
  if (!isSignedIn()) {
    return {
      ok: false,
      steps: [],
      totalMs: 0,
      error: 'Please sign in with Google before running the round-trip test.'
    };
  }

  const participant = testState.participants?.[0] || { id: 'rudra', name: 'Rudra' };
  const pid = participant.id;
  const day = 1;
  const originalCounts = getParticipantDayCounts(testState, day, pid);
  const sentinelValue = originalCounts.pushups === 777 ? 778 : 777;
  const sentinelCounts = { ...originalCounts, pushups: sentinelValue };

  try {
    // 1. Write sentinel row via Sheets v4 row upsert
    const r1 = await upsertLogRow({
      env: 'test',
      sheetId: id,
      day,
      participantId: pid,
      counts: sentinelCounts,
      actionLabel: `RT-WRITE (${pid} push=${sentinelValue})`
    });
    steps.push(`1. Write sentinel (D1·${pid} pushups=${sentinelValue}) — OK (${Math.round(r1.latencyMs)}ms)`);

    // 2. Read back via batchGet & assert equality
    const r2 = await fetchStateFromSheet(id, 'test');
    const fetchedVal = r2.state.logs?.[day]?.[pid]?.pushups;
    if (fetchedVal !== sentinelValue) {
      recordSyncEvent({
        env: 'test',
        action: 'RT-ASSERT',
        status: 'FAIL',
        latencyMs: 0,
        detail: `expected ${sentinelValue}, got ${fetchedVal}`
      });
      throw new Error(`Round-trip mismatch: expected ${sentinelValue}, read back ${fetchedVal}.`);
    }
    recordSyncEvent({
      env: 'test',
      action: 'RT-ASSERT',
      status: 'PASS',
      latencyMs: 0,
      detail: `${pid}.pushups === ${sentinelValue}`
    });
    steps.push(`2. Read back & assert equality (${fetchedVal} === ${sentinelValue}) — PASS (${Math.round(r2.latencyMs)}ms)`);

    // 3. Restore original snapshot counts
    const r3 = await upsertLogRow({
      env: 'test',
      sheetId: id,
      day,
      participantId: pid,
      counts: originalCounts,
      actionLabel: `RT-RESTORE (${pid})`
    });
    steps.push(`3. Restore original snapshot — OK (${Math.round(r3.latencyMs)}ms)`);

    return {
      ok: true,
      steps,
      totalMs: Math.round(performance.now() - startedAll),
      error: ''
    };
  } catch (err) {
    return {
      ok: false,
      steps,
      totalMs: Math.round(performance.now() - startedAll),
      error: err?.message || 'Round-trip test failed.'
    };
  }
}

window.addEventListener('online', () => {
  flushOfflineQueue();
});
