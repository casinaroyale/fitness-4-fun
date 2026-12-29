import { APP_CONFIG } from './config.js';
import {
  EXERCISES,
  addParticipant,
  createEmptyLogs,
  createFreshDay1TestState,
  createFull5DayTestState,
  createInitialState,
  createNearGoalDay3TestState,
  escapeHtml,
  extractSpreadsheetId,
  formatParticipantNamesList,
  getExerciseProgress,
  getRepCount,
  hasAnyConfiguredParticipant,
  isDay5Complete,
  isPartnerDayDone,
  isTeamSyncDay,
  loadEnvConfig,
  loadEnvState,
  removeParticipant,
  saveEnvConfig,
  saveEnvState,
  setRepCount
} from './state.js';
import {
  createChallengeSpreadsheet,
  emitSyncStatus,
  fetchStateFromSheet,
  getSyncLog,
  isMockSheetsMode,
  isSignedIn,
  isValidSheetId,
  parseUrlParams,
  queueLogSave,
  runLiveRoundTripTest,
  saveAllToSheet,
  saveConfigToSheet,
  setAuthListener,
  setSyncLogListener,
  setSyncStatusListener,
  signInWithGoogle,
  signOutGoogle
} from './sheetsSync.js';
import {
  playDailySweep,
  playFinale,
  playRepPop,
  playTargetHit,
  playTeamSync,
  playUndo,
  setSoundEnabled
} from './audio.js';
import {
  burstAtElement,
  celebrateFinale,
  celebrateSweep,
  celebrateTeamSync,
  initConfetti
} from './confetti.js';
import { exportRecapPng } from './exportCard.js';
import { renderTrackerView } from './views/trackerView.js';
import { renderRecapView } from './views/recapView.js';
import { renderSetupView } from './views/setupView.js';
import { renderAdminModal, updateAdminSyncTable } from './views/adminModal.js';

const dom = {
  ribbon: document.getElementById('test-mode-ribbon'),
  ribbonExit: document.getElementById('ribbon-exit-test'),
  brandHeart: document.getElementById('brand-heart'),
  headerTitle: document.getElementById('header-title'),
  headerSubtitle: document.getElementById('header-subtitle'),
  syncPill: document.getElementById('sync-pill'),
  syncPillLabel: document.getElementById('sync-pill-label'),
  soundToggle: document.getElementById('sound-toggle'),
  soundIcon: document.getElementById('sound-toggle-icon'),
  soundLabel: document.getElementById('sound-toggle-label'),
  navButtons: Array.from(document.querySelectorAll('.nav-pill[data-nav]')),
  main: document.getElementById('app-main'),
  confettiCanvas: document.getElementById('confetti-canvas'),
  toastStack: document.getElementById('toast-stack'),
  adminRoot: document.getElementById('admin-modal-root')
};

const envConfig = loadEnvConfig();
setSoundEnabled(envConfig.soundEnabled);

// Parse optional ?sheet=, ?clientId=, and localhost-only ?mockSheetsApi= params.
// If APP_CONFIG.defaultProdSheetId is pre-configured, ignore ?sheet= URL overrides
// so only the Hidden Admin Console can override the backing sheet.
const urlParams = parseUrlParams();
const hasDefaultProdSheet = isValidSheetId(extractSpreadsheetId(APP_CONFIG.defaultProdSheetId || ''));
let configChanged = false;
if (!hasDefaultProdSheet && urlParams.sheetId) {
  envConfig.prodSheetId = urlParams.sheetId;
  configChanged = true;
}
if (urlParams.clientId && !APP_CONFIG.googleClientId) {
  envConfig.googleClientId = urlParams.clientId;
  configChanged = true;
}
if (configChanged) {
  saveEnvConfig(envConfig);
}

let state = loadEnvState(envConfig.env);
let currentTab = hasAnyConfiguredParticipant(state) ? 'tracker' : 'setup';
let activeDay = 1;
let activeMobileParticipantId = state.participants[0]?.id || '';
let recapFilter = 'all';
let lastUndo = null;
let celebrationBanner = null;
let glowKey = '';
let glowTimer = null;
let prodViewSnapshot = { activeDay: 1, currentTab: null };

// Admin console local UI state
let adminOpen = false;
let provisioning = false;
let roundTripRunning = false;
let roundTripResult = null;
let heartClicks = [];

function getActiveSheetId() {
  return envConfig.env === 'test' ? envConfig.testSheetId : envConfig.prodSheetId;
}

function getLocalIsoDate(offsetDays = 0) {
  const dt = new Date();
  dt.setHours(12, 0, 0, 0);
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function showToast(message, type = 'info') {
  if (!dom.toastStack) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'success' ? 'toast-success' : (type === 'error' ? 'toast-error' : '')}`;
  el.innerHTML = `<span>${escapeHtml(message)}</span>`;
  dom.toastStack.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3000);
}

function updateSyncPill(status, label) {
  if (!dom.syncPill || !dom.syncPillLabel) return;
  dom.syncPill.className = `sync-pill sync-${status}`;
  dom.syncPillLabel.textContent = label;
}

function refreshIdleSyncPill() {
  const sheetId = getActiveSheetId();
  if (!isValidSheetId(sheetId)) {
    updateSyncPill('demo', 'Local Mode');
  } else if (!isSignedIn()) {
    updateSyncPill('demo', 'Sign in to Sync');
  } else {
    updateSyncPill('synced', 'Sheet Ready');
  }
}

function updateHeaderAndRibbon() {
  const isTest = envConfig.env === 'test';
  dom.ribbon?.classList.toggle('hidden', !isTest);

  const challenge = state.challengeTitle || 'Welcome 2027 Fitness Challenge';
  const names = formatParticipantNamesList(state.participants);
  document.title = `${challenge} · Fitness 4 Fun`;

  if (dom.headerTitle) {
    dom.headerTitle.textContent = challenge;
  }
  if (dom.headerSubtitle) {
    dom.headerSubtitle.textContent = `Fitness 4 Fun · ${names}`;
  }
  if (dom.soundIcon) {
    dom.soundIcon.textContent = envConfig.soundEnabled ? '🔊' : '🔇';
  }
  if (dom.soundLabel) {
    dom.soundLabel.textContent = envConfig.soundEnabled ? 'Sound' : 'Muted';
  }
  dom.soundToggle?.setAttribute('aria-pressed', String(!envConfig.soundEnabled));

  dom.navButtons.forEach(btn => {
    const target = btn.getAttribute('data-nav');
    btn.classList.toggle('active', target === currentTab);
  });

  if (!isValidSheetId(getActiveSheetId())) {
    updateSyncPill('demo', 'Local Mode');
  }
}

function ensureValidMobileParticipant() {
  if (!state.participants.some(p => p.id === activeMobileParticipantId)) {
    activeMobileParticipantId = state.participants[0]?.id || '';
  }
}

function setGlow(key) {
  glowKey = key;
  if (glowTimer) clearTimeout(glowTimer);
  glowTimer = setTimeout(() => {
    glowKey = '';
  }, 950);
}

function renderActiveView() {
  ensureValidMobileParticipant();
  updateHeaderAndRibbon();

  dom.main.onclick = null;
  dom.main.onsubmit = null;

  if (currentTab === 'tracker') {
    renderTrackerView(dom.main, {
      state,
      activeDay,
      activeMobileParticipantId,
      lastUndo,
      celebrationBanner,
      glowKey,
      onSelectDay: handleSelectDay,
      onSelectMobileParticipant: handleSelectMobileParticipant,
      onUpdateReps: handleUpdateReps,
      onUndo: handleUndo,
      onDismissBanner: handleDismissBanner,
      onGoToSetup: () => navigateTo('setup'),
      onGoToRecap: () => navigateTo('recap')
    });
  } else if (currentTab === 'recap') {
    renderRecapView(dom.main, {
      state,
      recapFilter,
      onSelectFilter: filter => {
        recapFilter = filter;
        renderActiveView();
      },
      onExportPng: () => {
        try {
          exportRecapPng(state);
          showToast('Keepsake PNG downloaded!', 'success');
        } catch {
          showToast('Could not generate recap image.', 'error');
        }
      },
      onGoToSetup: () => navigateTo('setup'),
      onGoToTracker: () => navigateTo('tracker')
    });
  } else {
    renderSetupView(dom.main, {
      state,
      envConfig,
      activeSheetId: getActiveSheetId(),
      provisioning,
      onSaveTargets: handleSaveTargets,
      onAddParticipant: handleAddParticipant,
      onRemoveParticipant: handleRemoveParticipant,
      onStartLogging: () => navigateTo('tracker'),
      onSaveClientId: handleSaveClientId,
      onGuidedSignInAndSetup: clientIdOverride =>
        handleSignIn({ autoProvisionIfEmpty: true, autoSyncIfLinked: true, clientIdOverride }),
      onSignInToSync: clientIdOverride =>
        handleSignIn({ autoProvisionIfEmpty: false, autoSyncIfLinked: true, clientIdOverride }),
      onSignOut: handleSignOut,
      onSaveSheetId: handleSaveSheetId,
      onSyncNow: handleSyncNow,
      onPushLocalData: handlePushLocalData,
      onToast: showToast
    });
  }
}

function renderAdmin() {
  renderAdminModal(dom.adminRoot, {
    isOpen: adminOpen,
    state,
    envConfig,
    provisioning,
    roundTripResult,
    roundTripRunning,
    syncLog: getSyncLog(),
    onClose: closeAdmin,
    onSaveClientId: handleSaveClientId,
    onSignIn: clientIdOverride =>
      handleSignIn({ autoProvisionIfEmpty: false, autoSyncIfLinked: false, clientIdOverride }),
    onSignOut: handleSignOut,
    onCreateBothSheets: handleCreateBothSheets,
    onCreateFinalSheet: handleCreateFinalSheet,
    onCreateTestSheet: handleCreateTestSheet,
    onSwitchToTest: handleSwitchToTest,
    onReturnToProd: handleReturnToProd,
    onUpdateProdSheetId: handleUpdateProdSheetId,
    onUpdateTestSheetId: handleUpdateTestSheetId,
    onRunRoundTrip: handleRunRoundTrip,
    onSeedFreshDay1: handleSeedFreshDay1,
    onSeedNearGoalDay3: handleSeedNearGoalDay3,
    onSeedFull5Day: handleSeedFull5Day,
    onPreviewTier: handlePreviewTier,
    onWipeTestSheet: handleWipeTestSheet
  });
}

function navigateTo(tab) {
  currentTab = tab;
  if (tab !== 'tracker') {
    celebrationBanner = null;
  }
  renderActiveView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function handleSelectDay(day) {
  const next = Math.max(1, Math.min(5, Number(day) || 1));
  if (next === activeDay) return;
  activeDay = next;
  lastUndo = null;
  celebrationBanner = null;
  renderActiveView();
}

function handleSelectMobileParticipant(pid) {
  activeMobileParticipantId = pid;
  renderActiveView();
}

function handleDismissBanner() {
  celebrationBanner = null;
  renderActiveView();
}

function handleUpdateReps(arg1, arg2, arg3, arg4, arg5) {
  // Accept object payload from trackerView ({ day, participantId, exercise, delta | exactValue | newValue | value, anchorEl | sourceEl })
  // as well as positional (day, participantId, exercise, newValue, sourceEl).
  let day;
  let participantId;
  let exercise;
  let prevCount;
  let nextCount;
  let sourceEl;

  if (arg1 && typeof arg1 === 'object') {
    day = arg1.day;
    participantId = arg1.participantId;
    exercise = arg1.exercise;
    sourceEl = arg1.anchorEl || arg1.sourceEl;
    prevCount = getRepCount(state, day, participantId, exercise);
    if (arg1.exactValue !== undefined) {
      nextCount = Math.max(0, Math.floor(Number(arg1.exactValue) || 0));
    } else if (arg1.delta !== undefined) {
      nextCount = Math.max(0, prevCount + Math.floor(Number(arg1.delta) || 0));
    } else if (arg1.newValue !== undefined) {
      nextCount = Math.max(0, Math.floor(Number(arg1.newValue) || 0));
    } else if (arg1.value !== undefined) {
      nextCount = Math.max(0, Math.floor(Number(arg1.value) || 0));
    } else {
      return;
    }
  } else {
    day = arg1;
    participantId = arg2;
    exercise = arg3;
    prevCount = getRepCount(state, day, participantId, exercise);
    nextCount = Math.max(0, Math.floor(Number(arg4) || 0));
    sourceEl = arg5;
  }

  if (nextCount === prevCount) return;

  const participant = state.participants.find(p => p.id === participantId);
  const exMeta = EXERCISES.find(e => e.key === exercise);
  const pName = participant?.name || 'Member';
  const exLabel = exMeta?.label || exercise;

  const prevExDone = getExerciseProgress(state, day, participantId, exercise).completed;
  const prevPartnerDone = isPartnerDayDone(state, day, participantId);
  const prevTeamSync = isTeamSyncDay(state, day);
  const prevDay5Done = isDay5Complete(state);
  const diff = nextCount - prevCount;

  lastUndo = {
    day,
    participantId,
    exercise,
    prevCount,
    newCount: nextCount,
    participantName: pName,
    exerciseLabel: exLabel,
    delta: diff,
    label: `${pName} · ${exLabel}: ${prevCount} → ${nextCount} (${diff > 0 ? `+${diff}` : diff})`
  };

  let autoFilledStartDate = false;
  if (!state.startDate && nextCount > 0) {
    state.startDate = getLocalIsoDate(-(Number(day) - 1));
    autoFilledStartDate = true;
  }

  const updatedCounts = setRepCount(state, day, participantId, exercise, nextCount);
  saveEnvState(envConfig.env, state);
  const activeSheetId = getActiveSheetId();
  if (autoFilledStartDate && isValidSheetId(activeSheetId) && isSignedIn()) {
    saveConfigToSheet({ env: envConfig.env, sheetId: activeSheetId, state }).catch(() => {});
  }
  queueLogSave({
    env: envConfig.env,
    sheetId: activeSheetId,
    day,
    participantId,
    counts: updatedCounts
  });

  const nextProg = getExerciseProgress(state, day, participantId, exercise);
  const nextPartnerDone = isPartnerDayDone(state, day, participantId);
  const nextTeamSync = isTeamSyncDay(state, day);
  const nextDay5Done = isDay5Complete(state);
  const cardGlowKey = `${day}-${participantId}-${exercise}`;

  if (!prevDay5Done && nextDay5Done && Number(day) === 5) {
    setGlow(cardGlowKey);
    celebrateFinale();
    playFinale();
    celebrationBanner = {
      tier: 4,
      title: '5-Day Challenge Complete!',
      subtitle: `${formatParticipantNamesList(state.participants)} crushed all 5 days! Open 5-Day Recap to celebrate and save your keepsake.`,
      ctaLabel: 'View 5-Day Recap'
    };
  } else if (!prevTeamSync && nextTeamSync) {
    setGlow(cardGlowKey);
    celebrateTeamSync();
    playTeamSync();
    celebrationBanner = {
      tier: 3,
      title: `Team Sync Day ${day}! ★`,
      subtitle: `Every configured teammate hit all their daily targets on Day ${day}!`
    };
  } else if (!prevPartnerDone && nextPartnerDone) {
    setGlow(cardGlowKey);
    celebrateSweep();
    playDailySweep();
    celebrationBanner = {
      tier: 2,
      title: `${pName} swept Day ${day}!`,
      subtitle: `All daily targets completed for Day ${day}. Keep that warm momentum going!`
    };
  } else if (!prevExDone && nextProg.completed) {
    setGlow(cardGlowKey);
    burstAtElement(sourceEl, exMeta?.color);
    playTargetHit();
    celebrationBanner = {
      tier: 1,
      title: `${pName} hit ${exLabel}!`,
      subtitle: `Day ${day} target reached (${nextProg.count} / ${nextProg.target}).`
    };
  } else if (nextCount > prevCount) {
    const ratio = nextProg.target ? nextProg.count / nextProg.target : 0.5;
    playRepPop(ratio);
  }

  renderActiveView();
}

function handleUndo() {
  if (!lastUndo) return;
  const { day, participantId, exercise, prevCount, participantName, exerciseLabel } = lastUndo;
  const restoredCounts = setRepCount(state, day, participantId, exercise, prevCount);
  saveEnvState(envConfig.env, state);
  queueLogSave({
    env: envConfig.env,
    sheetId: getActiveSheetId(),
    day,
    participantId,
    counts: restoredCounts
  });
  playUndo();
  lastUndo = null;
  celebrationBanner = null;
  showToast(`Undid ${participantName}'s ${exerciseLabel} change`);
  renderActiveView();
}

function applyDraftToState(draft) {
  if (!draft) return;
  state.challengeTitle = draft.challengeTitle;
  state.startDate = draft.startDate;
  draft.participants.forEach(dp => {
    const existing = state.participants.find(p => p.id === dp.id);
    if (existing) {
      existing.name = dp.name;
      existing.targets = { ...dp.targets };
    }
  });
}

async function handleSaveTargets({ challengeTitle, startDate, participants }) {
  state.challengeTitle = challengeTitle;
  state.startDate = startDate;
  state.participants = participants.map(p => ({
    id: p.id,
    name: p.name,
    colorIndex: p.colorIndex,
    targets: { ...p.targets }
  }));
  saveEnvState(envConfig.env, state);
  renderActiveView();

  const sheetId = getActiveSheetId();
  if (isValidSheetId(sheetId)) {
    if (!isSignedIn()) {
      showToast('Targets saved locally. Sign in with Google to sync to Sheet.');
      return;
    }
    try {
      await saveConfigToSheet({ env: envConfig.env, sheetId, state });
      showToast('Targets saved & synced to Sheet!', 'success');
    } catch (err) {
      showToast(`Saved locally. Sheet sync failed: ${err.message}`, 'error');
    }
  } else {
    showToast('Targets saved locally!', 'success');
  }
}

function handleAddParticipant(name, draft) {
  applyDraftToState(draft);
  const added = addParticipant(state, name);
  if (!added) return;
  saveEnvState(envConfig.env, state);
  showToast(`Added ${added.name} with blank targets.`);
  renderActiveView();
}

function handleRemoveParticipant(participantId, draft) {
  applyDraftToState(draft);
  const target = state.participants.find(p => p.id === participantId);
  const removed = removeParticipant(state, participantId);
  if (!removed) {
    showToast('At least one participant is required.', 'error');
    return;
  }
  saveEnvState(envConfig.env, state);
  ensureValidMobileParticipant();
  showToast(`Removed ${target?.name || 'participant'}.`);
  renderActiveView();
}

// Google OAuth & Sheet Sync handlers
function handleSaveClientId(clientId, { silent = false, rerender = true } = {}) {
  envConfig.googleClientId = String(clientId || '').trim();
  saveEnvConfig(envConfig);
  if (!silent) {
    showToast('Google OAuth Client ID saved.', 'success');
  }
  if (rerender) {
    renderActiveView();
    if (adminOpen) renderAdmin();
  }
}

async function handleSignIn({
  autoProvisionIfEmpty = false,
  autoSyncIfLinked = true,
  clientIdOverride = ''
} = {}) {
  const trimmedOverride = String(clientIdOverride || '').trim();
  if (trimmedOverride) {
    envConfig.googleClientId = trimmedOverride;
    saveEnvConfig(envConfig);
  }

  if (!isSignedIn()) {
    if (!envConfig.googleClientId && !isMockSheetsMode()) {
      showToast('Enter a Google OAuth Client ID first.', 'error');
      return false;
    }
    try {
      await signInWithGoogle(envConfig.googleClientId);
    } catch (err) {
      showToast(`Google Sign-In failed: ${err.message}`, 'error');
      return false;
    }
  }

  provisioning = true;
  renderActiveView();
  if (adminOpen) renderAdmin();

  try {
    if (autoProvisionIfEmpty && envConfig.env === 'prod' && !isValidSheetId(envConfig.prodSheetId)) {
      const sheetTitle = `${state.challengeTitle || 'Welcome 2027 Fitness Challenge'} — ${formatParticipantNamesList(state.participants)}`;
      const res = await createChallengeSpreadsheet({
        title: sheetTitle,
        env: 'prod',
        initialState: state
      });
      envConfig.prodSheetId = res.spreadsheetId;
      saveEnvConfig(envConfig);
      emitSyncStatus('synced', 'Synced ✓');
      showToast('Signed in & created your Google Sheet!', 'success');
    } else if (autoSyncIfLinked && isValidSheetId(getActiveSheetId())) {
      const activeId = getActiveSheetId();
      try {
        const { state: remoteState } = await fetchStateFromSheet(activeId, envConfig.env);
        state = remoteState;
        saveEnvState(envConfig.env, state);
        ensureValidMobileParticipant();
        if (currentTab === 'setup' && hasAnyConfiguredParticipant(state)) {
          currentTab = 'tracker';
        }
        showToast('Signed in & synced!', 'success');
      } catch (err) {
        showToast(`Signed in, but sheet sync failed: ${err.message}`, 'error');
      }
    } else {
      refreshIdleSyncPill();
      showToast('Signed in with Google!', 'success');
    }
    return true;
  } catch (err) {
    showToast(`Could not set up Google Sheet: ${err.message}`, 'error');
    return false;
  } finally {
    provisioning = false;
    renderActiveView();
    if (adminOpen) renderAdmin();
  }
}

function handleSignOut() {
  signOutGoogle();
  refreshIdleSyncPill();
  showToast('Signed out of Google.');
  renderActiveView();
  if (adminOpen) renderAdmin();
}

function handleSaveSheetId(rawInput, { rerender = false } = {}) {
  const extracted = extractSpreadsheetId(rawInput || '');
  if (envConfig.env === 'test') {
    envConfig.testSheetId = extracted;
  } else {
    envConfig.prodSheetId = extracted;
  }
  saveEnvConfig(envConfig);
  refreshIdleSyncPill();
  updateHeaderAndRibbon();
  if (rerender) {
    renderActiveView();
    if (adminOpen) renderAdmin();
  }
}

async function handleSyncNow(rawInput) {
  const sheetId = extractSpreadsheetId(rawInput || getActiveSheetId());
  if (!isValidSheetId(sheetId)) {
    showToast('Paste a valid Google Sheet URL or ID first.', 'error');
    return;
  }
  handleSaveSheetId(sheetId);
  if (!isSignedIn()) {
    const ok = await handleSignIn({ autoProvisionIfEmpty: false, autoSyncIfLinked: false });
    if (!ok) return;
  }
  try {
    const { state: remoteState } = await fetchStateFromSheet(sheetId, envConfig.env);
    state = remoteState;
    saveEnvState(envConfig.env, state);
    ensureValidMobileParticipant();
    showToast('Synced latest data from Google Sheet!', 'success');
    renderActiveView();
  } catch (err) {
    showToast(`Sync failed: ${err.message}`, 'error');
  }
}

async function handlePushLocalData(rawInput) {
  const sheetId = extractSpreadsheetId(rawInput || getActiveSheetId());
  if (!isValidSheetId(sheetId)) {
    showToast('Paste a valid Google Sheet URL or ID first.', 'error');
    return;
  }
  handleSaveSheetId(sheetId);
  if (!isSignedIn()) {
    const ok = await handleSignIn({ autoProvisionIfEmpty: false, autoSyncIfLinked: false });
    if (!ok) return;
  }
  try {
    await saveAllToSheet({ env: envConfig.env, sheetId, state });
    showToast('Local data pushed to Google Sheet!', 'success');
  } catch (err) {
    showToast(`Push failed: ${err.message}`, 'error');
  }
}

// Hidden Admin Console actions
function openAdmin() {
  adminOpen = true;
  renderAdmin();
}

function closeAdmin() {
  adminOpen = false;
  renderAdmin();
}

async function handleCreateBothSheets() {
  if (!isSignedIn()) {
    showToast('Sign in with Google first.', 'error');
    return;
  }
  if (provisioning) return;
  provisioning = true;
  renderAdmin();
  try {
    const finalInitial = createInitialState();
    const prodRes = await createChallengeSpreadsheet({
      title: 'Welcome 2027 Fitness Challenge — Rudra & Anu',
      env: 'prod',
      initialState: finalInitial
    });

    const testInitial = createInitialState();
    testInitial.challengeTitle = 'Welcome 2027 Fitness Challenge — Test Sandbox';
    const testRes = await createChallengeSpreadsheet({
      title: 'Welcome 2027 Fitness Challenge — Test Sandbox',
      env: 'test',
      initialState: testInitial
    });

    envConfig.prodSheetId = prodRes.spreadsheetId;
    envConfig.testSheetId = testRes.spreadsheetId;
    saveEnvConfig(envConfig);
    refreshIdleSyncPill();
    showToast('Created Final & Test Sheets and saved both IDs!', 'success');
  } catch (err) {
    showToast(`Sheet creation failed: ${err.message}`, 'error');
  } finally {
    provisioning = false;
    renderActiveView();
    renderAdmin();
  }
}

async function handleCreateFinalSheet() {
  if (!isSignedIn()) {
    showToast('Sign in with Google first.', 'error');
    return;
  }
  if (provisioning) return;
  provisioning = true;
  renderAdmin();
  try {
    const finalInitial = createInitialState();
    const res = await createChallengeSpreadsheet({
      title: 'Welcome 2027 Fitness Challenge — Rudra & Anu',
      env: 'prod',
      initialState: finalInitial
    });
    envConfig.prodSheetId = res.spreadsheetId;
    saveEnvConfig(envConfig);
    refreshIdleSyncPill();
    showToast('Created new Final Sheet!', 'success');
  } catch (err) {
    showToast(`Could not create Final Sheet: ${err.message}`, 'error');
  } finally {
    provisioning = false;
    renderActiveView();
    renderAdmin();
  }
}

async function handleCreateTestSheet() {
  if (!isSignedIn()) {
    showToast('Sign in with Google first.', 'error');
    return;
  }
  if (provisioning) return;
  provisioning = true;
  renderAdmin();
  try {
    const testInitial = createInitialState();
    testInitial.challengeTitle = 'Welcome 2027 Fitness Challenge — Test Sandbox';
    const res = await createChallengeSpreadsheet({
      title: 'Welcome 2027 Fitness Challenge — Test Sandbox',
      env: 'test',
      initialState: testInitial
    });
    envConfig.testSheetId = res.spreadsheetId;
    saveEnvConfig(envConfig);
    refreshIdleSyncPill();
    showToast('Created new Test Sandbox Sheet!', 'success');
  } catch (err) {
    showToast(`Could not create Test Sheet: ${err.message}`, 'error');
  } finally {
    provisioning = false;
    renderActiveView();
    renderAdmin();
  }
}

function switchEnvironment(nextEnv) {
  const targetEnv = nextEnv === 'test' ? 'test' : 'prod';
  const prevEnv = envConfig.env;

  if (prevEnv === 'prod' && targetEnv === 'test') {
    prodViewSnapshot = { activeDay, currentTab };
  }

  envConfig.env = targetEnv;
  saveEnvConfig(envConfig);
  state = loadEnvState(envConfig.env);

  if (targetEnv === 'prod') {
    activeDay = prodViewSnapshot.activeDay || 1;
    currentTab = hasAnyConfiguredParticipant(state)
      ? (prodViewSnapshot.currentTab || 'tracker')
      : 'setup';
  } else {
    activeDay = 1;
    if (!hasAnyConfiguredParticipant(state)) {
      currentTab = 'setup';
    }
  }

  recapFilter = 'all';
  lastUndo = null;
  celebrationBanner = null;
  roundTripResult = null;
  ensureValidMobileParticipant();
  refreshIdleSyncPill();
  renderActiveView();
  renderAdmin();
}

function handleSwitchToTest(rawTestId) {
  const extracted = extractSpreadsheetId(rawTestId || '');
  if (extracted) {
    envConfig.testSheetId = extracted;
  }
  switchEnvironment('test');
  showToast('Switched to Admin Test Sandbox.');
}

function handleReturnToProd() {
  switchEnvironment('prod');
  showToast('Returned to Final Sheet environment.');
}

function handleUpdateProdSheetId(rawProdId) {
  envConfig.prodSheetId = extractSpreadsheetId(rawProdId || '');
  saveEnvConfig(envConfig);
  refreshIdleSyncPill();
  updateHeaderAndRibbon();
  showToast(
    envConfig.prodSheetId ? 'Final Sheet ID saved.' : 'Final Sheet ID cleared.',
    'success'
  );
  renderActiveView();
  renderAdmin();
}

function handleUpdateTestSheetId(rawTestId) {
  envConfig.testSheetId = extractSpreadsheetId(rawTestId || '');
  saveEnvConfig(envConfig);
  refreshIdleSyncPill();
  updateHeaderAndRibbon();
  showToast('Test Backing Sheet ID saved.', 'success');
  renderAdmin();
}

async function handleRunRoundTrip(rawTestId) {
  if (envConfig.env !== 'test') return;
  const extracted = extractSpreadsheetId(rawTestId || envConfig.testSheetId || '');
  if (extracted) {
    envConfig.testSheetId = extracted;
    saveEnvConfig(envConfig);
  }

  roundTripRunning = true;
  roundTripResult = null;
  renderAdmin();

  const res = await runLiveRoundTripTest(envConfig.testSheetId, state);
  roundTripRunning = false;
  roundTripResult = res;
  renderAdmin();

  if (res.ok) {
    showToast('Live round-trip test passed!', 'success');
  } else {
    showToast('Round-trip test failed.', 'error');
  }
}

async function applySeededTestState(nextState, targetTab, targetDay, label) {
  if (envConfig.env !== 'test') return;
  state = nextState;
  saveEnvState('test', state);
  lastUndo = null;
  celebrationBanner = null;
  ensureValidMobileParticipant();
  if (targetDay) activeDay = targetDay;
  if (targetTab) currentTab = targetTab;

  const testSheetId = envConfig.testSheetId;
  if (isValidSheetId(testSheetId) && isSignedIn()) {
    try {
      await saveAllToSheet({ env: 'test', sheetId: testSheetId, state });
      showToast(`${label} & pushed to Test Sheet.`, 'success');
    } catch (err) {
      showToast(`${label} locally. Sheet push failed: ${err.message}`, 'error');
    }
  } else {
    showToast(`${label} locally.`, 'success');
  }

  adminOpen = false;
  renderAdmin();
  renderActiveView();
}

function handleSeedFreshDay1() {
  const next = createFreshDay1TestState(state.participants);
  applySeededTestState(next, 'tracker', 1, 'Seeded Fresh Day 1');
}

function handleSeedNearGoalDay3() {
  const next = createNearGoalDay3TestState(state.participants);
  applySeededTestState(next, 'tracker', 3, 'Seeded Near-Goal Day 3');
}

function handleSeedFull5Day() {
  const next = createFull5DayTestState(state.participants);
  applySeededTestState(next, 'recap', 5, 'Seeded Full 5-Day Completion');
}

function handleWipeTestSheet() {
  if (envConfig.env !== 'test') return;
  const wiped = {
    challengeTitle: state.challengeTitle || 'Welcome 2027 Fitness Challenge (Test)',
    startDate: '',
    participants: state.participants.map(p => ({
      ...p,
      targets: { ...p.targets }
    })),
    logs: createEmptyLogs()
  };
  applySeededTestState(wiped, 'tracker', 1, 'Wiped test logs');
}

function handlePreviewTier(tier) {
  if (envConfig.env !== 'test') return;
  if (tier === 1) {
    burstAtElement(dom.adminRoot?.querySelector('[data-preview-tier="1"]'), '#EF6348');
    playTargetHit();
    celebrationBanner = {
      tier: 1,
      title: 'Preview · Tier 1 Target Hit!',
      subtitle: 'Local burst confetti + ascending major triad chime.'
    };
  } else if (tier === 2) {
    celebrateSweep();
    playDailySweep();
    celebrationBanner = {
      tier: 2,
      title: 'Preview · Tier 2 Daily Sweep!',
      subtitle: 'Warm falling confetti + arpeggio flourish for hitting all daily moves.'
    };
  } else if (tier === 3) {
    celebrateTeamSync();
    playTeamSync();
    celebrationBanner = {
      tier: 3,
      title: 'Preview · Tier 3 Team Sync Day! ★',
      subtitle: 'Side heart/star cannons + rich harmonic duo chord.'
    };
  } else if (tier === 4) {
    celebrateFinale();
    playFinale();
    celebrationBanner = {
      tier: 4,
      title: 'Preview · Tier 4 5-Day Finale!',
      subtitle: 'Grand celebration sweep + side cannons + finale fanfare!',
      ctaLabel: 'View 5-Day Recap'
    };
  }
  showToast(`Previewing Tier ${tier} celebration!`, 'success');
  if (currentTab === 'tracker') {
    renderActiveView();
  }
}

// Wire listeners
setSyncStatusListener(updateSyncPill);
setSyncLogListener(log => {
  if (adminOpen) {
    updateAdminSyncTable(dom.adminRoot, log);
  }
});
setAuthListener(() => {
  refreshIdleSyncPill();
  renderActiveView();
  if (adminOpen) renderAdmin();
});

initConfetti(dom.confettiCanvas);

dom.navButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-nav');
    if (target) navigateTo(target);
  });
});

dom.soundToggle?.addEventListener('click', () => {
  envConfig.soundEnabled = !envConfig.soundEnabled;
  saveEnvConfig(envConfig);
  setSoundEnabled(envConfig.soundEnabled);
  updateHeaderAndRibbon();
  showToast(envConfig.soundEnabled ? 'Sound effects on' : 'Sound effects muted');
});

dom.ribbonExit?.addEventListener('click', () => {
  handleReturnToProd();
});

// Hidden Admin Trigger 1: 5 rapid clicks on #brand-heart within 2.5 seconds
dom.brandHeart?.addEventListener('click', () => {
  const now = Date.now();
  heartClicks = heartClicks.filter(ts => now - ts <= 2500);
  heartClicks.push(now);
  if (heartClicks.length >= 5) {
    heartClicks = [];
    openAdmin();
  }
});

// Hidden Admin Trigger 2: Ctrl/Cmd + Shift + A (and Escape to close)
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    if (adminOpen) closeAdmin();
    else openAdmin();
    return;
  }
  if (e.key === 'Escape' && adminOpen) {
    e.preventDefault();
    closeAdmin();
  }
});

// Initial render
refreshIdleSyncPill();
renderActiveView();

// Auto-sync from Final Sheet when already signed in on load
const initialProdSheetId = envConfig.env === 'prod' ? envConfig.prodSheetId : '';
if (isValidSheetId(initialProdSheetId) && isSignedIn()) {
  fetchStateFromSheet(initialProdSheetId, 'prod')
    .then(({ state: remoteState }) => {
      if (envConfig.env !== 'prod') return;
      state = remoteState;
      saveEnvState('prod', state);
      currentTab = hasAnyConfiguredParticipant(state) ? 'tracker' : 'setup';
      ensureValidMobileParticipant();
      renderActiveView();
      showToast('Synced with Google Sheet!', 'success');
    })
    .catch(err => {
      showToast(`Could not load Google Sheet: ${err.message}`, 'error');
    });
}
