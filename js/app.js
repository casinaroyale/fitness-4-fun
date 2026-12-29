import { APP_CONFIG } from './config.js';
import {
  EXERCISES,
  MAX_DAILY_REPS,
  addParticipant,
  createEmptyLogs,
  createFreshDay1SeedState,
  createFull5DaySeedState,
  createInitialState,
  createNearGoalDay3SeedState,
  escapeHtml,
  extractSpreadsheetId,
  formatParticipantNamesList,
  getChallengeDayInfo,
  getExerciseProgress,
  getParticipantTotalReps,
  getRepCount,
  getTotalLoggedReps,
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
  clearPendingSyncs,
  createChallengeSpreadsheet,
  emitSyncStatus,
  fetchStateFromSheet,
  flushPendingLogSaves,
  getSyncLog,
  isMockSheetsMode,
  isSignedIn,
  isValidSheetId,
  parseUrlParams,
  queueLogSave,
  runLiveRoundTripTest,
  saveAllToSheet,
  saveConfigToSheet,
  saveSettingsToSheet,
  setAuthExpiredListener,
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
import { patchTrackerView, renderTrackerView } from './views/trackerView.js';
import { renderRecapView } from './views/recapView.js';
import { renderSetupView } from './views/setupView.js';
import { renderAdminModal, updateAdminSyncTable } from './views/adminModal.js';

const dom = {
  brandHeart: document.getElementById('brand-heart'),
  headerTitle: document.getElementById('header-title'),
  headerSubtitle: document.getElementById('header-subtitle'),
  headerControls: document.getElementById('header-controls'),
  syncPill: document.getElementById('sync-pill'),
  syncPillLabel: document.getElementById('sync-pill-label'),
  soundToggle: document.getElementById('sound-toggle'),
  soundIcon: document.getElementById('sound-toggle-icon'),
  soundLabel: document.getElementById('sound-toggle-label'),
  navButtons: Array.from(document.querySelectorAll('.nav-pill[data-nav]')),
  main: document.getElementById('app-main'),
  undoBarRoot: document.getElementById('undo-bar-root'),
  confettiCanvas: document.getElementById('confetti-canvas'),
  toastStack: document.getElementById('toast-stack'),
  adminRoot: document.getElementById('admin-modal-root')
};

const envConfig = loadEnvConfig();
setSoundEnabled(envConfig.soundEnabled);

// Parse optional ?sheet=, ?clientId=, and localhost-only ?mockSheetsApi= params.
// If APP_CONFIG.defaultSheetId is pre-configured, ignore ?sheet= URL overrides
// so only the Hidden Admin Console can override the backing sheet.
const urlParams = parseUrlParams();
const defaultSheetId = extractSpreadsheetId(APP_CONFIG.defaultSheetId || '');
const hasDefaultSheet = isValidSheetId(defaultSheetId);
let configChanged = false;
if (!hasDefaultSheet && urlParams.sheetId) {
  envConfig.sheetId = urlParams.sheetId;
  configChanged = true;
}
if (urlParams.clientId && !APP_CONFIG.googleClientId) {
  envConfig.googleClientId = urlParams.clientId;
  configChanged = true;
}
if (configChanged) {
  saveEnvConfig(envConfig);
}

function getActiveSheetId() {
  return envConfig.sheetId;
}

let state = loadEnvState(getActiveSheetId());
let currentTab = hasAnyConfiguredParticipant(state) ? 'tracker' : 'setup';
let activeDay = getChallengeDayInfo(state.startDate).clampedDay;
let activeMobileParticipantId = state.participants[0]?.id || '';
let recapFilter = 'all';
let lastUndo = null;
let undoTimer = null;
let celebrationBanner = null;
const dismissedSyncDays = new Set();
let pendingStartDateSheetId = '';
let glowKey = '';
let glowTimer = null;
let syncSeq = 0;

// Admin console & save state
let adminOpen = false;
let adminBusy = false;
let savingSetup = false;
let provisioning = false;
let roundTripRunning = false;
let roundTripResult = null;
let heartClicks = [];
let lastFocusedBeforeAdmin = null;

const isAdminLocked = () => Boolean(adminBusy || roundTripRunning || provisioning);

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
  }, 3200);
}

function clearUndoState() {
  if (undoTimer) {
    clearTimeout(undoTimer);
    undoTimer = null;
  }
  lastUndo = null;
  renderUndoBar();
}

function scheduleUndoAutoClear() {
  if (undoTimer) {
    clearTimeout(undoTimer);
  }
  undoTimer = setTimeout(() => {
    undoTimer = null;
    lastUndo = null;
    renderUndoBar();
  }, 7000);
}

function renderUndoBar() {
  if (!dom.undoBarRoot) return;
  const visible = Boolean(lastUndo && isSignedIn() && currentTab === 'tracker');
  document.body.classList.toggle('has-undo-bar', visible);
  if (!visible) {
    dom.undoBarRoot.innerHTML = '';
    return;
  }
  const desc = lastUndo.label || 'Last update saved';
  const existingBar = dom.undoBarRoot.querySelector('.undo-bar');
  if (existingBar) {
    const textEl = existingBar.querySelector('.undo-bar-text');
    if (textEl) textEl.textContent = desc;
    return;
  }
  dom.undoBarRoot.innerHTML = `
    <div class="undo-bar" style="animation:toastIn 0.22s ease-out both;" role="status">
      <span class="undo-bar-text">${escapeHtml(desc)}</span>
      <button type="button" id="floating-undo-btn" class="undo-bar-btn tap-spring">Undo</button>
    </div>
  `;
  dom.undoBarRoot.querySelector('#floating-undo-btn')?.addEventListener('click', handleUndo);
}

function updateSyncPill(status, label) {
  if (!dom.syncPill || !dom.syncPillLabel) return;
  dom.syncPill.className = `sync-pill sync-${status}`;
  dom.syncPillLabel.textContent = label;
}

function refreshIdleSyncPill() {
  if (!isSignedIn()) {
    updateSyncPill('demo', 'Sign in required');
  } else if (!isValidSheetId(getActiveSheetId())) {
    updateSyncPill('demo', 'Connect Sheet');
  } else {
    updateSyncPill('synced', 'Sheet Ready');
  }
}

function updateHeader() {
  const signedIn = isSignedIn();
  const challenge = state.challengeTitle || 'Welcome 2027 Fitness Challenge';
  const names = formatParticipantNamesList(state.participants);
  document.title = `${challenge} · Fitness 4 Fun`;

  if (dom.headerTitle) {
    dom.headerTitle.textContent = challenge;
  }
  if (dom.headerSubtitle) {
    dom.headerSubtitle.textContent = `Fitness 4 Fun · ${names}`;
  }
  dom.headerControls?.classList.toggle('hidden', !signedIn);

  if (dom.soundIcon) {
    dom.soundIcon.textContent = envConfig.soundEnabled ? '🔊' : '🔇';
  }
  if (dom.soundLabel) {
    dom.soundLabel.textContent = envConfig.soundEnabled ? 'Sound' : 'Muted';
  }
  dom.soundToggle?.setAttribute('aria-pressed', String(envConfig.soundEnabled));

  dom.navButtons.forEach(btn => {
    const target = btn.getAttribute('data-nav');
    const isActive = signedIn && target === currentTab;
    btn.classList.toggle('active', isActive);
    if (isActive) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
    btn.disabled = !signedIn;
  });

  if (!signedIn) {
    updateSyncPill('demo', 'Sign in required');
  } else if (!isValidSheetId(getActiveSheetId())) {
    updateSyncPill('demo', 'Connect Sheet');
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

function buildTrackerContext() {
  return {
    state,
    activeDay,
    activeMobileParticipantId,
    celebrationBanner,
    dismissedSyncDays,
    glowKey,
    onSelectDay: handleSelectDay,
    onSelectMobileParticipant: handleSelectMobileParticipant,
    onUpdateReps: handleUpdateReps,
    onDismissBanner: handleDismissBanner,
    onGoToSetup: () => navigateTo('setup'),
    onGoToRecap: () => navigateTo('recap'),
    onToast: showToast
  };
}

function renderSignInGate() {
  const challenge = state.challengeTitle || 'Welcome 2027 Fitness Challenge';
  const names = formatParticipantNamesList(state.participants);
  const hasSheet = isValidSheetId(getActiveSheetId());
  const btnLabel = provisioning
    ? (hasSheet ? 'Signing in…' : 'Setting up your Sheet…')
    : (hasSheet ? 'Sign in with Google' : 'Sign in with Google & Set Up Sheet');

  dom.main.innerHTML = `
    <div style="max-width:520px;margin:28px auto;">
      <section class="card stack-md" style="text-align:center;padding:34px 28px;align-items:center;">
        <span class="recap-eyebrow" style="color:var(--muted);">Fitness 4 Fun</span>
        <h1 class="section-heading" style="font-size:clamp(26px, 4.5vw, 32px);line-height:1.15;">
          ${escapeHtml(challenge)}
        </h1>
        <p class="section-sub" style="max-width:410px;font-size:14px;margin:0;">
          Sign in with Google to view the shared 5-day sheet for ${escapeHtml(names)}, set your daily targets, and track Pushups, Pullups &amp; Squats together.
        </p>
        <div style="margin-top:6px;">
          <button
            id="btn-gate-google-signin"
            type="button"
            class="btn btn-teal tap-spring"
            style="padding:12px 24px;font-size:14px;min-height:46px;"
            ${provisioning ? 'disabled' : ''}
          >${escapeHtml(btnLabel)}</button>
        </div>
      </section>
    </div>
  `;

  dom.main.querySelector('#btn-gate-google-signin')?.addEventListener('click', () => {
    handleSignIn({
      autoProvisionIfEmpty: !hasSheet,
      autoSyncIfLinked: hasSheet
    });
  });
}

function renderActiveView() {
  ensureValidMobileParticipant();
  updateHeader();
  renderUndoBar();

  dom.main.onclick = null;
  dom.main.onsubmit = null;
  dom.main.onkeydown = null;

  if (!isSignedIn()) {
    renderSignInGate();
    return;
  }

  if (currentTab === 'tracker') {
    renderTrackerView(dom.main, buildTrackerContext());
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
      activeSheetId: getActiveSheetId(),
      provisioning,
      saving: savingSetup,
      onSaveTargets: handleSaveTargets,
      onAddParticipant: handleAddParticipant,
      onRemoveParticipant: handleRemoveParticipant,
      onGuidedSignInAndSetup: clientIdOverride =>
        handleSignIn({ autoProvisionIfEmpty: true, autoSyncIfLinked: true, clientIdOverride }),
      onSignInToSync: clientIdOverride =>
        handleSignIn({ autoProvisionIfEmpty: false, autoSyncIfLinked: true, clientIdOverride }),
      onSignOut: handleSignOut,
      onSyncNow: handleSyncNow,
      onToast: showToast
    });
  }
}

function renderAdmin() {
  renderAdminModal(dom.adminRoot, {
    isOpen: adminOpen,
    envConfig,
    defaultSheetId,
    provisioning,
    adminBusy,
    adminLocked: isAdminLocked(),
    roundTripResult,
    roundTripRunning,
    syncLog: getSyncLog(),
    onClose: closeAdmin,
    onSaveClientId: handleSaveClientId,
    onSignIn: clientIdOverride =>
      handleSignIn({ autoProvisionIfEmpty: false, autoSyncIfLinked: false, clientIdOverride }),
    onSignOut: handleSignOut,
    onUseSheetId: handleUseSheetId,
    onCreateSheet: handleCreateSheet,
    onResetDefaultSheet: handleResetDefaultSheet,
    onRunRoundTrip: handleRunRoundTrip,
    onSeedFreshDay1: handleSeedFreshDay1,
    onSeedNearGoalDay3: handleSeedNearGoalDay3,
    onSeedFull5Day: handleSeedFull5Day,
    onPreviewTier: handlePreviewTier,
    onClearLogs: handleClearLogs
  });
}

function navigateTo(tab) {
  currentTab = tab;
  if (tab !== 'tracker') {
    celebrationBanner = null;
    clearUndoState();
  }
  renderActiveView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function handleSelectDay(day) {
  const next = Math.max(1, Math.min(5, Number(day) || 1));
  if (next === activeDay) return;
  activeDay = next;
  celebrationBanner = null;
  clearUndoState();
  renderActiveView();
}

function handleSelectMobileParticipant(pid) {
  activeMobileParticipantId = pid;
  renderActiveView();
}

function handleDismissBanner() {
  dismissedSyncDays.add(activeDay);
  celebrationBanner = null;
  renderActiveView();
}

function handleUpdateReps(arg1, arg2, arg3, arg4, arg5) {
  if (!isSignedIn()) {
    showToast('Please sign in with Google first.', 'error');
    return;
  }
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
      nextCount = Math.min(MAX_DAILY_REPS, Math.max(0, Math.floor(Number(arg1.exactValue) || 0)));
    } else if (arg1.delta !== undefined) {
      nextCount = Math.min(MAX_DAILY_REPS, Math.max(0, prevCount + Math.floor(Number(arg1.delta) || 0)));
    } else if (arg1.newValue !== undefined) {
      nextCount = Math.min(MAX_DAILY_REPS, Math.max(0, Math.floor(Number(arg1.newValue) || 0)));
    } else if (arg1.value !== undefined) {
      nextCount = Math.min(MAX_DAILY_REPS, Math.max(0, Math.floor(Number(arg1.value) || 0)));
    } else {
      return;
    }
  } else {
    day = arg1;
    participantId = arg2;
    exercise = arg3;
    prevCount = getRepCount(state, day, participantId, exercise);
    nextCount = Math.min(MAX_DAILY_REPS, Math.max(0, Math.floor(Number(arg4) || 0)));
    sourceEl = arg5;
  }

  if (nextCount === prevCount) return;

  const participant = state.participants.find(p => p.id === participantId);
  const exMeta = EXERCISES.find(e => e.key === exercise);
  const pName = participant?.name || 'Member';
  const exLabel = exMeta?.label || exercise;

  const prevProg = getExerciseProgress(state, day, participantId, exercise);
  const prevExDone = prevProg.completed;
  const prevPartnerDone = isPartnerDayDone(state, day, participantId);
  const prevTeamSync = isTeamSyncDay(state, day);
  const prevDay5Done = isDay5Complete(state);
  const prevStartDate = state.startDate || '';
  const diff = nextCount - prevCount;

  lastUndo = {
    day,
    participantId,
    exercise,
    prevCount,
    newCount: nextCount,
    prevStartDate,
    participantName: pName,
    exerciseLabel: exLabel,
    delta: diff,
    label: `${pName} · ${exLabel}: ${prevCount} → ${nextCount} (${diff > 0 ? `+${diff}` : diff})`
  };
  scheduleUndoAutoClear();

  let autoFilledStartDate = false;
  if (!state.startDate && nextCount > 0) {
    state.startDate = getLocalIsoDate(-(Number(day) - 1));
    autoFilledStartDate = true;
  }

  if (nextCount < prevCount) {
    celebrationBanner = null;
  }

  const updatedCounts = setRepCount(state, day, participantId, exercise, nextCount);
  const activeSheetId = getActiveSheetId();
  saveEnvState(state, activeSheetId);

  if (autoFilledStartDate && isValidSheetId(activeSheetId) && isSignedIn()) {
    saveSettingsToSheet({ sheetId: activeSheetId, state })
      .then(() => {
        if (pendingStartDateSheetId === activeSheetId) {
          pendingStartDateSheetId = '';
        }
      })
      .catch(err => {
        pendingStartDateSheetId = activeSheetId;
        showToast(`Could not save start date: ${err.message}`, 'error');
      });
  }
  queueLogSave({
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

  if (currentTab === 'tracker') {
    renderUndoBar();
  }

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
    dismissedSyncDays.delete(Number(day));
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
    // Tier 1 stays as floating toast + card glow (zero layout shift!)
    showToast(`🎉 ${pName} hit ${exLabel}! (${nextProg.count}/${nextProg.target})`, 'success');
  } else if (nextCount > prevCount) {
    const ratio = nextProg.target ? nextProg.count / nextProg.target : 0.5;
    playRepPop(ratio);
  }

  const patched = currentTab === 'tracker' && patchTrackerView(dom.main, buildTrackerContext(), {
    participantId,
    exercise,
    prevCompleted: prevExDone,
    prevBonus: prevProg.bonus,
    autoFilledStartDate
  });
  if (!patched) {
    renderActiveView();
  } else {
    glowKey = '';
    if (glowTimer) {
      clearTimeout(glowTimer);
      glowTimer = null;
    }
  }
}

function handleUndo() {
  if (!isSignedIn()) {
    showToast('Please sign in with Google first.', 'error');
    return;
  }
  if (!lastUndo) return;
  const {
    day,
    participantId,
    exercise,
    prevCount,
    prevStartDate,
    participantName,
    exerciseLabel
  } = lastUndo;
  const prevProg = getExerciseProgress(state, day, participantId, exercise);
  const restoredCounts = setRepCount(state, day, participantId, exercise, prevCount);
  const activeSheetId = getActiveSheetId();

  let revertedStartDate = false;
  if (prevStartDate === '' && getTotalLoggedReps(state) === 0 && state.startDate !== '') {
    state.startDate = '';
    revertedStartDate = true;
    if (isValidSheetId(activeSheetId)) {
      saveSettingsToSheet({ sheetId: activeSheetId, state })
        .then(() => {
          if (pendingStartDateSheetId === activeSheetId) {
            pendingStartDateSheetId = '';
          }
        })
        .catch(err => {
          pendingStartDateSheetId = activeSheetId;
          showToast(`Could not reset start date: ${err.message}`, 'error');
        });
    }
  }

  saveEnvState(state, activeSheetId);
  queueLogSave({
    sheetId: activeSheetId,
    day,
    participantId,
    counts: restoredCounts
  });
  playUndo();
  celebrationBanner = null;
  clearUndoState();
  showToast(`Undid ${participantName}'s ${exerciseLabel} change`);

  const patched = currentTab === 'tracker' && patchTrackerView(dom.main, buildTrackerContext(), {
    participantId,
    exercise,
    prevCompleted: prevProg.completed,
    prevBonus: prevProg.bonus,
    autoFilledStartDate: revertedStartDate
  });
  if (!patched) {
    renderActiveView();
  }
}

function applyDraftToState(draft) {
  if (!draft) return;
  state.startDate = draft.startDate;
  draft.participants.forEach(dp => {
    const existing = state.participants.find(p => p.id === dp.id);
    if (existing) {
      existing.name = dp.name;
      existing.targets = { ...dp.targets };
    }
  });
}

async function handleSaveTargets({ startDate, participants }) {
  if (!isSignedIn()) {
    showToast('Please sign in with Google first.', 'error');
    return;
  }
  const sheetId = getActiveSheetId();
  if (!isValidSheetId(sheetId)) {
    showToast('Connect a Google Sheet to save targets.', 'error');
    return;
  }
  if (savingSetup) return;
  savingSetup = true;
  state.startDate = startDate;
  state.participants = participants.map(p => ({
    id: p.id,
    name: p.name,
    colorIndex: p.colorIndex,
    targets: { ...p.targets }
  }));
  saveEnvState(state, sheetId);
  clearUndoState();
  renderActiveView();

  try {
    await saveConfigToSheet({ sheetId, state });
    if (hasAnyConfiguredParticipant(state)) {
      showToast('Targets saved & synced!', 'success');
      savingSetup = false;
      navigateTo('tracker');
      return;
    }
    showToast('Saved! Enter at least one daily target to unlock Daily Log.');
  } catch (err) {
    showToast(`Sheet sync failed: ${err.message}`, 'error');
  } finally {
    savingSetup = false;
    if (currentTab === 'setup') {
      renderActiveView();
    }
  }
}

async function handleAddParticipant(name, draft) {
  if (!isSignedIn()) {
    showToast('Please sign in with Google first.', 'error');
    return;
  }
  if (savingSetup) return;
  savingSetup = true;
  applyDraftToState(draft);
  const added = addParticipant(state, name);
  if (!added) {
    savingSetup = false;
    return;
  }
  const sheetId = getActiveSheetId();
  saveEnvState(state, sheetId);
  clearUndoState();
  showToast(`Added ${added.name} with blank targets.`);
  renderActiveView();

  try {
    if (isValidSheetId(sheetId)) {
      await saveConfigToSheet({ sheetId, state });
    }
  } catch (err) {
    showToast(`Could not sync new participant: ${err.message}`, 'error');
  } finally {
    savingSetup = false;
    if (currentTab === 'setup') {
      renderActiveView();
    }
  }
}

async function handleRemoveParticipant(participantId, draft) {
  if (!isSignedIn()) {
    showToast('Please sign in with Google first.', 'error');
    return;
  }
  if (savingSetup) return;
  const target = state.participants.find(p => p.id === participantId);
  if (!target) return;
  if (state.participants.length <= 1) {
    showToast('At least one participant is required.', 'error');
    return;
  }

  const loggedReps = getParticipantTotalReps(state, participantId);
  const msg = loggedReps > 0
    ? `Remove ${target.name}? This will also delete their ${loggedReps.toLocaleString()} logged reps from the shared Google Sheet.`
    : `Remove ${target.name} from this challenge?`;
  if (!window.confirm(msg)) return;

  savingSetup = true;
  applyDraftToState(draft);
  const sheetId = getActiveSheetId();
  clearPendingSyncs(sheetId, { participantId });

  const removed = removeParticipant(state, participantId);
  if (!removed) {
    savingSetup = false;
    return;
  }

  saveEnvState(state, sheetId);
  clearUndoState();
  ensureValidMobileParticipant();
  showToast(`Removed ${target.name}.`);
  renderActiveView();

  try {
    if (isValidSheetId(sheetId)) {
      if (loggedReps > 0) {
        await saveAllToSheet({ sheetId, state });
      } else {
        await saveConfigToSheet({ sheetId, state });
      }
    }
  } catch (err) {
    showToast(`Could not sync removal: ${err.message}`, 'error');
  } finally {
    savingSetup = false;
    if (currentTab === 'setup') {
      renderActiveView();
    }
  }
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
  if (provisioning) return false;

  const trimmedOverride = String(clientIdOverride || '').trim();
  if (trimmedOverride) {
    envConfig.googleClientId = trimmedOverride;
    saveEnvConfig(envConfig);
  }

  provisioning = true;
  renderActiveView();
  if (adminOpen) renderAdmin();

  try {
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

    if (autoProvisionIfEmpty && !isValidSheetId(envConfig.sheetId)) {
      const sheetTitle = `${state.challengeTitle || 'Welcome 2027 Fitness Challenge'} — ${formatParticipantNamesList(state.participants)}`;
      const res = await createChallengeSpreadsheet({
        title: sheetTitle,
        initialState: state
      });
      envConfig.sheetId = res.spreadsheetId;
      envConfig.sheetOverride = true;
      saveEnvConfig(envConfig);
      saveEnvState(state, res.spreadsheetId);
      emitSyncStatus('synced', 'Synced ✓');
      showToast('Signed in & created your Google Sheet!', 'success');
    } else if (autoSyncIfLinked && isValidSheetId(getActiveSheetId())) {
      await syncActiveSheet({ silent: false, autoSwitchTab: true, autoSelectToday: true });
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
  if (isAdminLocked()) return;
  syncSeq += 1;
  pendingStartDateSheetId = '';
  clearPendingSyncs();
  clearUndoState();
  signOutGoogle();
  refreshIdleSyncPill();
  showToast('Signed out of Google.');
  renderActiveView();
  if (adminOpen) renderAdmin();
}

async function handleSyncNow(rawInput) {
  if (savingSetup) return;
  const sheetId = extractSpreadsheetId(rawInput || getActiveSheetId());
  if (!isValidSheetId(sheetId)) {
    showToast('Connect a valid Google Sheet first.', 'error');
    return;
  }
  if (!isSignedIn()) {
    await handleSignIn({ autoProvisionIfEmpty: false, autoSyncIfLinked: true });
    return;
  }
  savingSetup = true;
  renderActiveView();
  try {
    await syncActiveSheet({ silent: false, autoSwitchTab: false, autoSelectToday: false });
  } finally {
    savingSetup = false;
    if (currentTab === 'setup') {
      renderActiveView();
    }
  }
}

async function syncActiveSheet({ silent = false, autoSwitchTab = false, autoSelectToday = false } = {}) {
  const expectedSheetId = getActiveSheetId();
  if (!isSignedIn() || !isValidSheetId(expectedSheetId)) {
    refreshIdleSyncPill();
    return false;
  }
  const reqSeq = ++syncSeq;
  try {
    const flushed = await flushPendingLogSaves(expectedSheetId);
    if (!flushed) {
      if (!silent) {
        showToast("Pending reps couldn't sync yet — local changes kept.", 'error');
      }
      return false;
    }
    if (pendingStartDateSheetId === expectedSheetId && state.startDate) {
      await saveSettingsToSheet({ sheetId: expectedSheetId, state });
      pendingStartDateSheetId = '';
    }
    const { state: remoteState } = await fetchStateFromSheet(expectedSheetId);
    if (reqSeq !== syncSeq || getActiveSheetId() !== expectedSheetId) {
      return false;
    }
    state = remoteState;
    saveEnvState(state, expectedSheetId);
    clearUndoState();
    ensureValidMobileParticipant();
    if (autoSelectToday) {
      activeDay = getChallengeDayInfo(state.startDate).clampedDay;
    }
    if (autoSwitchTab) {
      currentTab = hasAnyConfiguredParticipant(state) ? 'tracker' : 'setup';
    } else if (!hasAnyConfiguredParticipant(state)) {
      currentTab = 'setup';
    }
    if (!silent) {
      showToast('Synced with Google Sheet!', 'success');
    }
    renderActiveView();
    if (adminOpen) renderAdmin();
    return true;
  } catch (err) {
    if (reqSeq === syncSeq && getActiveSheetId() === expectedSheetId) {
      showToast(`Could not load Google Sheet: ${err.message}`, 'error');
    }
    return false;
  }
}

function setBackgroundInert(flag) {
  [document.querySelector('header'), dom.main, dom.undoBarRoot].forEach(el => {
    if (el) el.inert = flag;
  });
}

function openAdmin() {
  if (!adminOpen) {
    lastFocusedBeforeAdmin = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  }
  adminOpen = true;
  document.body.style.overflow = 'hidden';
  setBackgroundInert(true);
  renderAdmin();
  dom.adminRoot?.querySelector('#admin-close-btn')?.focus();
}

function closeAdmin() {
  if (isAdminLocked()) return;
  adminOpen = false;
  document.body.style.overflow = '';
  setBackgroundInert(false);
  renderAdmin();
  if (lastFocusedBeforeAdmin?.isConnected) {
    lastFocusedBeforeAdmin.focus();
  } else {
    dom.main?.focus();
  }
  lastFocusedBeforeAdmin = null;
}

async function handleCreateSheet() {
  if (!isSignedIn()) {
    showToast('Sign in with Google first.', 'error');
    return;
  }
  if (isAdminLocked()) return;
  provisioning = true;
  syncSeq += 1;
  pendingStartDateSheetId = '';
  clearPendingSyncs();
  renderAdmin();
  try {
    const initial = createInitialState();
    const sheetTitle = `${state.challengeTitle || 'Welcome 2027 Fitness Challenge'} — ${formatParticipantNamesList(state.participants)}`;
    const res = await createChallengeSpreadsheet({
      title: sheetTitle,
      initialState: initial
    });
    envConfig.sheetId = res.spreadsheetId;
    envConfig.sheetOverride = true;
    saveEnvConfig(envConfig);
    saveEnvState(initial, res.spreadsheetId);
    state = initial;
    currentTab = 'setup';
    activeDay = 1;
    recapFilter = 'all';
    clearUndoState();
    celebrationBanner = null;
    dismissedSyncDays.clear();
    roundTripResult = null;
    ensureValidMobileParticipant();
    refreshIdleSyncPill();
    showToast('Created and connected new Google Sheet!', 'success');
  } catch (err) {
    showToast(`Could not create Google Sheet: ${err.message}`, 'error');
  } finally {
    provisioning = false;
    renderActiveView();
    renderAdmin();
  }
}

function handleUseSheetId(rawInput) {
  if (isAdminLocked()) return;
  const extracted = extractSpreadsheetId(rawInput || '');
  if (!isValidSheetId(extracted)) {
    showToast('Paste a valid Google Sheet URL or ID first.', 'error');
    return;
  }
  syncSeq += 1;
  pendingStartDateSheetId = '';
  clearPendingSyncs();
  envConfig.sheetId = extracted;
  envConfig.sheetOverride = extracted !== defaultSheetId;
  saveEnvConfig(envConfig);
  state = loadEnvState(extracted);
  activeDay = getChallengeDayInfo(state.startDate).clampedDay;
  recapFilter = 'all';
  clearUndoState();
  celebrationBanner = null;
  dismissedSyncDays.clear();
  roundTripResult = null;
  currentTab = hasAnyConfiguredParticipant(state) ? 'tracker' : 'setup';
  ensureValidMobileParticipant();
  refreshIdleSyncPill();
  updateHeader();
  showToast('Active Google Sheet updated.', 'success');
  renderActiveView();
  renderAdmin();
  if (isSignedIn()) {
    syncActiveSheet({ silent: false, autoSwitchTab: true, autoSelectToday: true });
  }
}

function handleResetDefaultSheet() {
  if (isAdminLocked()) return;
  syncSeq += 1;
  pendingStartDateSheetId = '';
  clearPendingSyncs();
  envConfig.sheetId = defaultSheetId;
  envConfig.sheetOverride = false;
  saveEnvConfig(envConfig);
  state = loadEnvState(defaultSheetId);
  activeDay = getChallengeDayInfo(state.startDate).clampedDay;
  recapFilter = 'all';
  clearUndoState();
  celebrationBanner = null;
  dismissedSyncDays.clear();
  roundTripResult = null;
  currentTab = hasAnyConfiguredParticipant(state) ? 'tracker' : 'setup';
  ensureValidMobileParticipant();
  refreshIdleSyncPill();
  updateHeader();
  showToast('Reset to the default Google Sheet.', 'success');
  renderActiveView();
  renderAdmin();
  if (isSignedIn() && isValidSheetId(defaultSheetId)) {
    syncActiveSheet({ silent: false, autoSwitchTab: true, autoSelectToday: true });
  }
}

async function handleRunRoundTrip() {
  if (roundTripRunning || adminBusy) return;
  roundTripRunning = true;
  roundTripResult = null;
  renderAdmin();

  const sheetId = envConfig.sheetId;
  try {
    await flushPendingLogSaves(sheetId);
    const res = await runLiveRoundTripTest(sheetId, state);
    roundTripResult = res;
    if (res.ok) {
      showToast('Live round-trip test passed!', 'success');
    } else {
      showToast('Round-trip test failed.', 'error');
    }
  } finally {
    roundTripRunning = false;
    renderAdmin();
  }
}

async function applySeededState(nextState, targetTab, targetDay, label) {
  if (adminBusy) return;
  const sheetId = envConfig.sheetId;
  if (!isSignedIn() || !isValidSheetId(sheetId)) {
    showToast('Sign in with Google on an active Sheet first.', 'error');
    return;
  }

  adminBusy = true;
  syncSeq += 1;
  pendingStartDateSheetId = '';
  clearPendingSyncs(sheetId);
  renderAdmin();

  try {
    // Only mutate local state AFTER Google Sheet write succeeds
    await saveAllToSheet({ sheetId, state: nextState });
    state = nextState;
    saveEnvState(state, sheetId);
    clearUndoState();
    celebrationBanner = null;
    dismissedSyncDays.clear();
    ensureValidMobileParticipant();
    if (targetDay) activeDay = targetDay;
    if (targetTab) currentTab = targetTab;
    showToast(`${label} & pushed to Google Sheet.`, 'success');
    adminBusy = false;
    closeAdmin();
    renderActiveView();
  } catch (err) {
    adminBusy = false;
    showToast(`Sheet update failed (nothing changed): ${err.message}`, 'error');
    renderAdmin();
  }
}

function handleSeedFreshDay1(sheetLabel) {
  const ok = window.confirm(
    `Overwrite ${sheetLabel} with Fresh Day 1 (0 reps) and sample targets?\nThis affects everyone sharing this Sheet.`
  );
  if (!ok) return;
  const next = createFreshDay1SeedState(state.participants);
  applySeededState(next, 'tracker', 1, 'Seeded Fresh Day 1');
}

function handleSeedNearGoalDay3(sheetLabel) {
  const ok = window.confirm(
    `Overwrite ${sheetLabel} with Near-Goal Day 3 sample data?\nThis affects everyone sharing this Sheet.`
  );
  if (!ok) return;
  const next = createNearGoalDay3SeedState(state.participants);
  applySeededState(next, 'tracker', 3, 'Seeded Near-Goal Day 3');
}

function handleSeedFull5Day(sheetLabel) {
  const ok = window.confirm(
    `Overwrite ${sheetLabel} with Full 5-Day Completion sample data?\nThis affects everyone sharing this Sheet.`
  );
  if (!ok) return;
  const next = createFull5DaySeedState(state.participants);
  applySeededState(next, 'recap', 5, 'Seeded Full 5-Day Completion');
}

function handleClearLogs(sheetLabel) {
  const ok = window.confirm(
    `Clear ALL Days 1–5 logs and reset start date on ${sheetLabel}?\nThis cannot be undone and affects everyone sharing this Sheet.`
  );
  if (!ok) return;
  const cleared = {
    challengeTitle: state.challengeTitle || 'Welcome 2027 Fitness Challenge',
    startDate: '',
    participants: state.participants.map(p => ({
      ...p,
      targets: { ...p.targets }
    })),
    logs: createEmptyLogs()
  };
  applySeededState(cleared, 'tracker', 1, 'Cleared all logs');
}

function handlePreviewTier(tier) {
  if (tier === 1) {
    burstAtElement(dom.adminRoot?.querySelector('[data-preview-tier="1"]'), '#EF6348');
    playTargetHit();
    showToast('Preview · Tier 1 Target Hit!', 'success');
  } else if (tier === 2) {
    celebrateSweep();
    playDailySweep();
    celebrationBanner = {
      tier: 2,
      title: 'Preview · Tier 2 Daily Sweep!',
      subtitle: 'Warm falling confetti + arpeggio flourish for hitting all daily moves.'
    };
    showToast('Previewing Tier 2 celebration!', 'success');
  } else if (tier === 3) {
    celebrateTeamSync();
    playTeamSync();
    celebrationBanner = {
      tier: 3,
      title: 'Preview · Tier 3 Team Sync Day! ★',
      subtitle: 'Side heart/star cannons + rich harmonic duo chord.'
    };
    showToast('Previewing Tier 3 celebration!', 'success');
  } else if (tier === 4) {
    celebrateFinale();
    playFinale();
    celebrationBanner = {
      tier: 4,
      title: 'Preview · Tier 4 5-Day Finale!',
      subtitle: 'Grand celebration sweep + side cannons + finale fanfare!',
      ctaLabel: 'View 5-Day Recap'
    };
    showToast('Previewing Tier 4 celebration!', 'success');
  }
  if (currentTab === 'tracker' && tier !== 1) {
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
  if (provisioning) return;
  refreshIdleSyncPill();
  renderActiveView();
  if (adminOpen) renderAdmin();
});
setAuthExpiredListener(() => {
  showToast('Google sign-in expired — sign in again to sync your latest reps.', 'error');
});

initConfetti(dom.confettiCanvas);

dom.navButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    if (!isSignedIn()) {
      showToast('Please sign in with Google first.', 'error');
      return;
    }
    const target = btn.getAttribute('data-nav');
    if (target) navigateTo(target);
  });
});

dom.soundToggle?.addEventListener('click', () => {
  envConfig.soundEnabled = !envConfig.soundEnabled;
  saveEnvConfig(envConfig);
  setSoundEnabled(envConfig.soundEnabled);
  updateHeader();
  showToast(envConfig.soundEnabled ? 'Sound effects on' : 'Sound effects muted');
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
    if (adminOpen) {
      if (!isAdminLocked()) closeAdmin();
    } else {
      openAdmin();
    }
    return;
  }
  if (e.key === 'Escape' && adminOpen) {
    if (isAdminLocked()) return;
    e.preventDefault();
    closeAdmin();
  }
});

// Initial render
refreshIdleSyncPill();
renderActiveView();

// Auto-sync from active Sheet when already signed in on load
if (isValidSheetId(getActiveSheetId()) && isSignedIn()) {
  syncActiveSheet({ silent: false, autoSwitchTab: true, autoSelectToday: true });
}
