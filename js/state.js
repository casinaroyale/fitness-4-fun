import { APP_CONFIG } from './config.js';

export const MAX_DAILY_REPS = 9999;

export const EXERCISES = [
  { key: 'pushups', label: 'Pushups', shortLabel: 'Push', color: '#356FBF', soft: '#EBF2FC', dark: '#214C8A', icon: '💪' },
  { key: 'pullups', label: 'Pullups', shortLabel: 'Pull', color: '#356FBF', soft: '#EBF2FC', dark: '#214C8A', icon: '🙌' },
  { key: 'squats', label: 'Squats', shortLabel: 'Squat', color: '#356FBF', soft: '#EBF2FC', dark: '#214C8A', icon: '🔥' }
];

export function renderExerciseIcon(key, size = 24) {
  const safeKey = EXERCISES.some(ex => ex.key === key) ? key : 'pushups';
  const px = Math.max(12, Math.floor(Number(size) || 24));
  let inner = '';
  if (safeKey === 'pushups') {
    inner =
      '<circle cx="-7" cy="-3.5" r="2.5" fill="currentColor" />' +
      '<path d="M-4 -1 L8 4 M-3 0 L-3 5.5 M8 4 L8 5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />';
  } else if (safeKey === 'pullups') {
    inner =
      '<path d="M-9 -6 L9 -6 M-5 -6 L-3 0 L3 0 L5 -6 M0 0 L0 6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" />' +
      '<circle cx="0" cy="-2.6" r="2.2" fill="currentColor" />';
  } else {
    inner =
      '<path d="M-6.5 5 L0 -1.5 L6.5 5 M-5.5 -0.5 L0 -6.5 L5.5 -0.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />';
  }
  return `<span class="ex-icon-badge ex-icon-${safeKey}" style="--ex-icon-size:${px}px" aria-hidden="true"><svg viewBox="-12 -12 24 24" focusable="false">${inner}</svg></span>`;
}

export const PARTICIPANT_PALETTE = [
  { name: 'Deep Terracotta', color: '#C94A2B', soft: '#FCFBF9', border: '#E5DFD4', dark: '#A6351A' },
  { name: 'Clay Terracotta', color: '#F0A892', soft: '#FCFBF9', border: '#E5DFD4', dark: '#A6351A' },
  { name: 'Dark Clay', color: '#9E371E', soft: '#FCFBF9', border: '#E5DFD4', dark: '#7D2A16' },
  { name: 'Medium Terracotta', color: '#E07356', soft: '#FCFBF9', border: '#E5DFD4', dark: '#A6351A' },
  { name: 'Espresso Clay', color: '#7D2A16', soft: '#FCFBF9', border: '#E5DFD4', dark: '#632010' },
  { name: 'Blush Clay', color: '#F5C4B5', soft: '#FCFBF9', border: '#E5DFD4', dark: '#A6351A' }
];

export const STORAGE_KEYS = {
  envConfig: 'couple_fit_env_config_v1',
  stateFallback: 'couple_fit_state_v1'
};

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugifyId(name, existingIds = []) {
  const base = String(name || 'friend')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'member';
  if (!existingIds.includes(base)) return base;
  let i = 2;
  while (existingIds.includes(`${base}-${i}`)) i += 1;
  return `${base}-${i}`;
}

export function createEmptyLogs() {
  return { 1: {}, 2: {}, 3: {}, 4: {}, 5: {} };
}

export function createInitialState() {
  return {
    challengeTitle: 'Welcome 2027 Fitness Challenge',
    startDate: '',
    participants: [
      {
        id: 'rudra',
        name: 'Rudra',
        colorIndex: 0,
        targets: { pushups: null, pullups: null, squats: null }
      },
      {
        id: 'anu',
        name: 'Anu',
        colorIndex: 1,
        targets: { pushups: null, pullups: null, squats: null }
      }
    ],
    logs: createEmptyLogs()
  };
}

export function extractSpreadsheetId(input) {
  if (!input || typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  return '';
}

export function buildSpreadsheetWebUrl(sheetId) {
  const id = extractSpreadsheetId(sheetId);
  return id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : '';
}

export function createDefaultEnvConfig() {
  return {
    googleClientId: String(APP_CONFIG.googleClientId || '').trim(),
    sheetId: extractSpreadsheetId(APP_CONFIG.defaultSheetId),
    sheetOverride: false,
    soundEnabled: true
  };
}

export function loadEnvConfig() {
  const defaults = createDefaultEnvConfig();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.envConfig);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const storedClientId = typeof parsed.googleClientId === 'string' ? parsed.googleClientId.trim() : '';
    const storedSheetId = extractSpreadsheetId(parsed.sheetId || parsed.prodSheetId || '');
    const sheetOverride = parsed.sheetOverride === true || parsed.prodSheetOverride === true;
    return {
      googleClientId: storedClientId || defaults.googleClientId,
      sheetId: sheetOverride
        ? (storedSheetId || defaults.sheetId)
        : (defaults.sheetId || storedSheetId),
      sheetOverride,
      soundEnabled: parsed.soundEnabled !== false
    };
  } catch {
    return defaults;
  }
}

export function saveEnvConfig(cfg) {
  try {
    localStorage.setItem(STORAGE_KEYS.envConfig, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function normalizeTargetValue(val) {
  if (val === '' || val === null || val === undefined) return null;
  const cleaned = typeof val === 'string' ? val.replace(/,/g, '').trim() : val;
  if (cleaned === '') return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.min(MAX_DAILY_REPS, Math.floor(num));
}

export function normalizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;

  const rawTitle = typeof raw.challengeTitle === 'string' && raw.challengeTitle.trim()
    ? raw.challengeTitle.trim()
    : base.challengeTitle;
  const challengeTitle = rawTitle === '5-Day Together'
    ? 'Welcome 2027 Fitness Challenge'
    : rawTitle;
  const startDate = typeof raw.startDate === 'string' ? raw.startDate.trim() : '';

  const rawParticipants = Array.isArray(raw.participants) && raw.participants.length > 0
    ? raw.participants
    : base.participants;

  const seenIds = [];
  const participants = rawParticipants.map((p, idx) => {
    const name = typeof p?.name === 'string' && p.name.trim() ? p.name.trim() : `Participant ${idx + 1}`;
    const rawId = typeof p?.id === 'string' && p.id.trim() ? p.id.trim() : slugifyId(name, seenIds);
    const id = seenIds.includes(rawId) ? slugifyId(rawId, seenIds) : rawId;
    seenIds.push(id);
    const colorIndex = Number.isInteger(p?.colorIndex) ? p.colorIndex % PARTICIPANT_PALETTE.length : idx % PARTICIPANT_PALETTE.length;
    const t = p?.targets || {};
    return {
      id,
      name,
      colorIndex: Math.abs(colorIndex),
      targets: {
        pushups: normalizeTargetValue(t.pushups),
        pullups: normalizeTargetValue(t.pullups),
        squats: normalizeTargetValue(t.squats)
      }
    };
  });

  const logs = createEmptyLogs();
  for (let d = 1; d <= 5; d += 1) {
    const dayObj = raw.logs?.[d] || raw.logs?.[String(d)] || {};
    if (dayObj && typeof dayObj === 'object') {
      Object.keys(dayObj).forEach(pid => {
        const entry = dayObj[pid];
        if (entry && typeof entry === 'object') {
          logs[d][pid] = {
            pushups: Math.min(MAX_DAILY_REPS, Math.max(0, Math.floor(Number(entry.pushups) || 0))),
            pullups: Math.min(MAX_DAILY_REPS, Math.max(0, Math.floor(Number(entry.pullups) || 0))),
            squats: Math.min(MAX_DAILY_REPS, Math.max(0, Math.floor(Number(entry.squats) || 0)))
          };
        }
      });
    }
  }

  return { challengeTitle, startDate, participants, logs };
}

function getStateStorageKey(sheetId = '') {
  const id = extractSpreadsheetId(sheetId);
  if (id) {
    return `couple_fit_state_${id}_v3`;
  }
  return STORAGE_KEYS.stateFallback;
}

export function loadEnvState(sheetId = '') {
  const key = getStateStorageKey(sheetId);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return createInitialState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return createInitialState();
  }
}

export function saveEnvState(state, sheetId = '') {
  const key = getStateStorageKey(sheetId);
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function getParticipantPalette(participant) {
  const idx = Math.abs(Number(participant?.colorIndex) || 0) % PARTICIPANT_PALETTE.length;
  return PARTICIPANT_PALETTE[idx];
}

export function addParticipant(state, name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const existingIds = state.participants.map(p => p.id);
  const id = slugifyId(trimmed, existingIds);
  const usedIndices = new Set(state.participants.map(p => p.colorIndex % PARTICIPANT_PALETTE.length));
  let colorIndex = state.participants.length % PARTICIPANT_PALETTE.length;
  for (let i = 0; i < PARTICIPANT_PALETTE.length; i += 1) {
    if (!usedIndices.has(i)) {
      colorIndex = i;
      break;
    }
  }
  const participant = {
    id,
    name: trimmed,
    colorIndex,
    targets: { pushups: null, pullups: null, squats: null }
  };
  state.participants.push(participant);
  return participant;
}

export function removeParticipant(state, participantId) {
  if (state.participants.length <= 1) return false;
  const idx = state.participants.findIndex(p => p.id === participantId);
  if (idx === -1) return false;
  state.participants.splice(idx, 1);
  for (let d = 1; d <= 5; d += 1) {
    if (state.logs?.[d] && Object.prototype.hasOwnProperty.call(state.logs[d], participantId)) {
      delete state.logs[d][participantId];
    }
  }
  return true;
}

export function getParticipantTotalReps(state, participantId) {
  let total = 0;
  for (let d = 1; d <= 5; d += 1) {
    const entry = state.logs?.[d]?.[participantId];
    if (!entry) continue;
    total += (Number(entry.pushups) || 0) + (Number(entry.pullups) || 0) + (Number(entry.squats) || 0);
  }
  return Math.max(0, Math.floor(total));
}

export function getTotalLoggedReps(state) {
  let total = 0;
  for (let d = 1; d <= 5; d += 1) {
    const dayObj = state.logs?.[d] || {};
    Object.keys(dayObj).forEach(pid => {
      const entry = dayObj[pid];
      if (!entry) return;
      total += (Number(entry.pushups) || 0) + (Number(entry.pullups) || 0) + (Number(entry.squats) || 0);
    });
  }
  return Math.max(0, Math.floor(total));
}

export function getChallengeDayInfo(startDateStr) {
  if (!startDateStr || typeof startDateStr !== 'string') {
    return { exactDay: null, clampedDay: 1, todayDay: null };
  }
  const parts = startDateStr.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) {
    return { exactDay: null, clampedDay: 1, todayDay: null };
  }
  const startMid = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(startMid.getTime())) {
    return { exactDay: null, clampedDay: 1, todayDay: null };
  }
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((todayMid - startMid) / 86400000) + 1;
  return {
    exactDay: diff,
    clampedDay: Math.max(1, Math.min(5, diff)),
    todayDay: diff >= 1 && diff <= 5 ? diff : null
  };
}

export function getActiveExercisesForParticipant(participant) {
  if (!participant?.targets) return [];
  return EXERCISES.filter(ex => normalizeTargetValue(participant.targets[ex.key]) !== null);
}

export function hasParticipantTargets(participant) {
  return getActiveExercisesForParticipant(participant).length > 0;
}

export function hasAnyConfiguredParticipant(state) {
  return state.participants.some(hasParticipantTargets);
}

export function getConfiguredParticipants(state) {
  return state.participants.filter(hasParticipantTargets);
}

export function formatDayDate(startDateStr, dayNumber) {
  if (!startDateStr) return '';
  const parts = startDateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + (dayNumber - 1));
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function getParticipantDayCounts(state, day, pid) {
  const entry = state.logs?.[day]?.[pid];
  return {
    pushups: Math.max(0, Math.floor(Number(entry?.pushups) || 0)),
    pullups: Math.max(0, Math.floor(Number(entry?.pullups) || 0)),
    squats: Math.max(0, Math.floor(Number(entry?.squats) || 0))
  };
}

export function getRepCount(state, day, pid, exercise) {
  return getParticipantDayCounts(state, day, pid)[exercise] || 0;
}

export function setRepCount(state, day, pid, exercise, value) {
  if (!state.logs[day]) state.logs[day] = {};
  if (!state.logs[day][pid]) {
    state.logs[day][pid] = { pushups: 0, pullups: 0, squats: 0 };
  }
  state.logs[day][pid][exercise] = Math.min(MAX_DAILY_REPS, Math.max(0, Math.floor(Number(value) || 0)));
  return { ...state.logs[day][pid] };
}

export function getExerciseProgress(state, day, pid, exercise) {
  const p = state.participants.find(x => x.id === pid);
  const count = getRepCount(state, day, pid, exercise);
  const target = normalizeTargetValue(p?.targets?.[exercise]);
  if (!target) {
    return { count, target: null, pct: 0, cappedPct: 0, completed: false, bonus: 0 };
  }
  const pct = Math.round((count / target) * 100);
  return {
    count,
    target,
    pct,
    cappedPct: Math.min(100, pct),
    completed: count >= target,
    bonus: Math.max(0, count - target)
  };
}

export function getPartnerDayPct(state, day, pid) {
  const p = state.participants.find(x => x.id === pid);
  const active = getActiveExercisesForParticipant(p);
  if (active.length === 0) return 0;
  let ratioSum = 0;
  active.forEach(ex => {
    const prog = getExerciseProgress(state, day, pid, ex.key);
    if (prog.target) {
      ratioSum += Math.min(1, prog.count / prog.target);
    }
  });
  return Math.round((ratioSum / active.length) * 100);
}

export function getPartnerDayGoalsHit(state, day, pid) {
  const p = state.participants.find(x => x.id === pid);
  const active = getActiveExercisesForParticipant(p);
  if (active.length === 0) return 0;
  return active.filter(ex => getExerciseProgress(state, day, pid, ex.key).completed).length;
}

export function isPartnerDayDone(state, day, pid) {
  const p = state.participants.find(x => x.id === pid);
  const active = getActiveExercisesForParticipant(p);
  if (active.length === 0) return false;
  return active.every(ex => getExerciseProgress(state, day, pid, ex.key).completed);
}

export function isTeamSyncDay(state, day) {
  const configured = getConfiguredParticipants(state);
  if (configured.length < 2) return false;
  return configured.every(p => isPartnerDayDone(state, day, p.id));
}

export function isAllParticipantsDayDone(state, day) {
  const configured = getConfiguredParticipants(state);
  if (configured.length === 0) return false;
  return configured.every(p => isPartnerDayDone(state, day, p.id));
}

export function isDay5Complete(state) {
  const configured = getConfiguredParticipants(state);
  if (configured.length === 0) return false;
  return isAllParticipantsDayDone(state, 5);
}

export function computeRecapMetrics(state) {
  const participants = state.participants;
  const configured = getConfiguredParticipants(state);

  const perParticipant = {};
  participants.forEach(p => {
    perParticipant[p.id] = {
      id: p.id,
      name: p.name,
      colorIndex: p.colorIndex,
      configured: hasParticipantTargets(p),
      activeExerciseCount: getActiveExercisesForParticipant(p).length,
      totals: { pushups: 0, pullups: 0, squats: 0 },
      targets5Day: {
        pushups: (normalizeTargetValue(p.targets.pushups) || 0) * 5,
        pullups: (normalizeTargetValue(p.targets.pullups) || 0) * 5,
        squats: (normalizeTargetValue(p.targets.squats) || 0) * 5
      },
      totalReps: 0,
      totalTarget5Day: 0,
      bonusReps: 0,
      daysCompleted: 0,
      longestStreak: 0,
      standout: null
    };
  });

  const exerciseTotals = { pushups: 0, pullups: 0, squats: 0 };
  let combinedReps = 0;
  let combinedTarget = 0;
  let totalBonusReps = 0;
  let teamSyncDays = 0;
  let peakDay = { day: 1, total: 0 };
  const daily = [];

  for (let d = 1; d <= 5; d += 1) {
    let dayCombined = 0;
    const byParticipant = {};

    participants.forEach(p => {
      const counts = getParticipantDayCounts(state, d, p.id);
      const pct = getPartnerDayPct(state, d, p.id);
      const done = isPartnerDayDone(state, d, p.id);
      byParticipant[p.id] = { ...counts, pct, done };

      const bucket = perParticipant[p.id];
      EXERCISES.forEach(ex => {
        const v = counts[ex.key];
        const t = normalizeTargetValue(p.targets[ex.key]);
        bucket.totals[ex.key] += v;
        bucket.totalReps += v;
        exerciseTotals[ex.key] += v;
        combinedReps += v;
        dayCombined += v;
        if (t) {
          bucket.totalTarget5Day += t;
          combinedTarget += t;
          if (v > t) {
            const b = v - t;
            bucket.bonusReps += b;
            totalBonusReps += b;
          }
        }
      });
      if (done) bucket.daysCompleted += 1;
    });

    if (isTeamSyncDay(state, d)) teamSyncDays += 1;
    if (dayCombined > peakDay.total) {
      peakDay = { day: d, total: dayCombined };
    }

    daily.push({ day: d, total: dayCombined, byParticipant });
  }

  participants.forEach(p => {
    const bucket = perParticipant[p.id];
    let bestStreak = 0;
    let cur = 0;
    for (let d = 1; d <= 5; d += 1) {
      if (isPartnerDayDone(state, d, p.id)) {
        cur += 1;
        bestStreak = Math.max(bestStreak, cur);
      } else {
        cur = 0;
      }
    }
    bucket.longestStreak = bestStreak;

    if (bucket.configured) {
      let bestEx = null;
      EXERCISES.forEach(ex => {
        const target5 = bucket.targets5Day[ex.key];
        if (!target5 || target5 <= 0) return;
        const pct = Math.round((bucket.totals[ex.key] / target5) * 100);
        if (!bestEx || pct > bestEx.pct) {
          bestEx = { key: ex.key, label: ex.label, pct };
        }
      });
      bucket.standout = bestEx;
    }
  });

  const combinedPct = combinedTarget > 0 ? Math.round((combinedReps / combinedTarget) * 100) : 0;

  return {
    participants,
    configuredCount: configured.length,
    perParticipant,
    exerciseTotals,
    combinedReps,
    combinedTarget,
    combinedPct,
    totalBonusReps,
    teamSyncDays,
    peakDay,
    daily
  };
}

export function formatParticipantNamesList(participants) {
  const names = participants.map(p => p.name);
  if (names.length === 0) return 'Everyone';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

/* =====================================================================
 * ADMIN SAMPLE SEED BUILDERS
 * Only ever invoked from the hidden Admin Console.
 * Never used to pre-populate or bias initial targets!
 * ===================================================================== */
function getLocalIsoDateString() {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function cloneParticipantsWithSampleTargets(existingParticipants) {
  const source = existingParticipants && existingParticipants.length > 0
    ? existingParticipants
    : createInitialState().participants;
  const presets = [
    { pushups: 40, pullups: 12, squats: 80 },
    { pushups: 30, pullups: 10, squats: 60 },
    { pushups: 35, pullups: 8, squats: 70 }
  ];
  return source.map((p, idx) => {
    const preset = presets[idx % presets.length];
    return {
      id: p.id,
      name: p.name,
      colorIndex: p.colorIndex,
      targets: {
        pushups: normalizeTargetValue(p.targets?.pushups) || preset.pushups,
        pullups: normalizeTargetValue(p.targets?.pullups) || preset.pullups,
        squats: normalizeTargetValue(p.targets?.squats) || preset.squats
      }
    };
  });
}

export function createFreshDay1SeedState(existingParticipants) {
  return {
    challengeTitle: 'Welcome 2027 Fitness Challenge',
    startDate: '',
    participants: cloneParticipantsWithSampleTargets(existingParticipants),
    logs: createEmptyLogs()
  };
}

export function createNearGoalDay3SeedState(existingParticipants) {
  const participants = cloneParticipantsWithSampleTargets(existingParticipants);
  const logs = createEmptyLogs();

  participants.forEach((p, idx) => {
    const t = p.targets;
    // Day 1: complete with small bonus
    logs[1][p.id] = {
      pushups: t.pushups + (idx % 2 === 0 ? 5 : 2),
      pullups: t.pullups,
      squats: t.squats + 5
    };
    // Day 2: complete
    logs[2][p.id] = {
      pushups: t.pushups,
      pullups: t.pullups + 1,
      squats: t.squats
    };
    // Day 3: one tap away from Tier 1 / 2 / 3 celebrations!
    logs[3][p.id] = {
      pushups: Math.max(0, t.pushups - 5),
      pullups: Math.max(0, t.pullups - 2),
      squats: t.squats
    };
  });

  return {
    challengeTitle: 'Welcome 2027 Fitness Challenge',
    startDate: getLocalIsoDateString(),
    participants,
    logs
  };
}

export function createFull5DaySeedState(existingParticipants) {
  const participants = cloneParticipantsWithSampleTargets(existingParticipants);
  const logs = createEmptyLogs();
  const multipliers = [
    { pushups: 1.1, pullups: 1.0, squats: 1.05 },
    { pushups: 1.0, pullups: 1.08, squats: 1.0 },
    { pushups: 1.0, pullups: 0.9, squats: 1.02 },
    { pushups: 1.12, pullups: 1.15, squats: 1.1 },
    { pushups: 1.25, pullups: 1.25, squats: 1.22 }
  ];

  for (let d = 1; d <= 5; d += 1) {
    const m = multipliers[d - 1];
    participants.forEach((p, idx) => {
      const t = p.targets;
      // Let Day 3 hit slightly under for first participant to show realistic partial dot
      const pullMult = d === 3 && idx === 0 ? 0.92 : m.pullups;
      logs[d][p.id] = {
        pushups: Math.round(t.pushups * m.pushups),
        pullups: Math.max(1, Math.round(t.pullups * pullMult)),
        squats: Math.round(t.squats * m.squats)
      };
    });
  }

  return {
    challengeTitle: 'Welcome 2027 Fitness Challenge',
    startDate: getLocalIsoDateString(),
    participants,
    logs
  };
}
