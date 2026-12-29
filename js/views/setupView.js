import {
  EXERCISES,
  escapeHtml,
  extractSpreadsheetId,
  formatParticipantNamesList,
  getActiveExercisesForParticipant,
  getParticipantPalette,
  hasAnyConfiguredParticipant,
  hasParticipantTargets
} from '../state.js';
import {
  isSignedIn,
  isValidSheetId
} from '../sheetsSync.js';

function parseTargetInput(raw) {
  const trimmed = String(raw ?? '').trim();
  if (trimmed === '') return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: 'Targets must be whole numbers (0 or blank to skip).' };
  }
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < 0) {
    return { ok: false, error: 'Targets must be whole numbers (0 or blank to skip).' };
  }
  if (num === 0) return { ok: true, value: null };
  return { ok: true, value: num };
}

function renderConnectSheetCard({ envConfig, activeSheetId, provisioning, signedIn }) {
  const isTest = envConfig.env === 'test';
  const normalizedSheetId = extractSpreadsheetId(activeSheetId);
  const hasSheet = isValidSheetId(normalizedSheetId);

  // Connected & ready (hasSheet && signedIn)
  if (hasSheet && signedIn) {
    return `
      <section class="card stack-md" aria-label="Connect Google Sheet">
        <div class="tracker-top-row">
          <h2 class="section-heading">Connect Google Sheet</h2>
          ${isTest ? `<span class="admin-env-badge admin-env-test">Test Sandbox Sheet</span>` : ''}
        </div>

        <div class="admin-result-box admin-result-pass" role="status" style="font-size:14px;">
          &#10003; Connected to Google Sheet
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <button id="btn-sheet-sync" type="button" class="btn btn-teal btn-sm tap-spring">
            Sync Now
          </button>
          <button id="btn-google-signout" type="button" class="btn btn-soft btn-sm tap-spring">
            Sign out
          </button>
        </div>
      </section>
    `;
  }

  // Default sheet configured, user not signed in (hasSheet && !signedIn)
  if (hasSheet && !signedIn) {
    return `
      <section class="card stack-md" aria-label="Connect Google Sheet">
        <div class="tracker-top-row">
          <div>
            <h2 class="section-heading">Connect Google Sheet</h2>
            <p class="section-sub">Sign in with Google to sync your targets and reps.</p>
          </div>
          ${isTest ? `<span class="admin-env-badge admin-env-test">Test Sandbox Sheet</span>` : ''}
        </div>

        <div>
          <button
            id="btn-google-signin-sync"
            type="button"
            class="btn btn-teal tap-spring"
            ${provisioning ? 'disabled' : ''}
          >${provisioning ? 'Signing in…' : 'Sign in with Google'}</button>
        </div>

        <p class="section-sub" style="margin:0;">
          Or track locally on this device below.
        </p>
      </section>
    `;
  }

  // Test sandbox without sheet ID configured
  if (isTest) {
    return `
      <section class="card stack-md" aria-label="Connect Google Sheet">
        <div class="tracker-top-row">
          <div>
            <h2 class="section-heading">Connect Google Sheet</h2>
            <p class="section-sub">Tracking locally in Test Sandbox mode.</p>
          </div>
          <span class="admin-env-badge admin-env-test">Test Sandbox Sheet</span>
        </div>
      </section>
    `;
  }

  // Fallback only if no default prod sheet is configured (!hasSheet && !isTest)
  return `
    <section class="card stack-md" aria-label="Connect Google Sheet">
      <div>
        <h2 class="section-heading">Connect Google Sheet</h2>
        <p class="section-sub">
          Sign in with Google to automatically create and connect your private 5-day spreadsheet.
        </p>
      </div>

      <div>
        <button
          id="btn-guided-setup-sheet"
          type="button"
          class="btn btn-teal tap-spring"
          ${provisioning ? 'disabled' : ''}
        >${provisioning ? 'Setting up your Sheet…' : 'Sign in with Google & Set Up Sheet'}</button>
      </div>

      <p class="section-sub" style="margin:0;">
        Or track locally on this device below.
      </p>
    </section>
  `;
}

export function renderSetupView(container, ctx) {
  const {
    state,
    envConfig,
    activeSheetId,
    provisioning = false,
    onSaveTargets,
    onAddParticipant,
    onRemoveParticipant,
    onStartLogging,
    onGuidedSignInAndSetup,
    onSignInToSync,
    onSignOut,
    onSyncNow,
    onToast
  } = ctx;

  const anyConfigured = hasAnyConfiguredParticipant(state);
  const namesList = formatParticipantNamesList(state.participants);
  const canRemove = state.participants.length > 1;
  const signedIn = isSignedIn();

  const participantCardsHtml = state.participants
    .map(p => {
      const pal = getParticipantPalette(p);
      const initial = (p.name.trim()[0] || '?').toUpperCase();
      const activeCount = getActiveExercisesForParticipant(p).length;
      const configured = hasParticipantTargets(p);
      const statusSubtitle = configured
        ? (activeCount < EXERCISES.length
          ? `Ready — tracking ${activeCount} of ${EXERCISES.length} moves across all 5 days.`
          : 'Ready — same daily target applies to all 5 days.')
        : "Enter your daily targets (leave blank or 0 for any move you're skipping).";
      const inputsHtml = EXERCISES.map(ex => {
        const val = p.targets?.[ex.key];
        const valueAttr = val === null || val === undefined ? '' : String(val);
        return `
          <div>
            <label class="field-label" for="target-${escapeHtml(p.id)}-${ex.key}" style="color:${ex.dark};">
              ${ex.icon} ${ex.label}
            </label>
            <input
              id="target-${escapeHtml(p.id)}-${ex.key}"
              type="number"
              min="0"
              step="1"
              inputmode="numeric"
              class="text-input tabular"
              data-participant-id="${escapeHtml(p.id)}"
              data-target-key="${ex.key}"
              value="${escapeHtml(valueAttr)}"
              placeholder="Target"
              aria-label="${escapeHtml(p.name)} daily ${ex.label} target"
            />
          </div>
        `;
      }).join('');

      return `
        <article
          class="setup-participant-card"
          data-participant-card="${escapeHtml(p.id)}"
          style="background:${pal.soft};border-color:${pal.border};"
        >
          <div class="participant-header">
            <div class="participant-identity" style="flex:1;">
              <div class="avatar-circle" style="background:${pal.color};">${escapeHtml(initial)}</div>
              <div style="flex:1;min-width:0;">
                <label class="field-label" for="name-${escapeHtml(p.id)}" style="margin-bottom:2px;">Name</label>
                <input
                  id="name-${escapeHtml(p.id)}"
                  type="text"
                  class="text-input"
                  style="padding:7px 10px;background:#FFFFFF;"
                  data-participant-id="${escapeHtml(p.id)}"
                  data-name-input="true"
                  value="${escapeHtml(p.name)}"
                  maxlength="32"
                  placeholder="Name"
                  aria-label="Participant name"
                />
              </div>
            </div>
            ${canRemove ? `
              <button
                type="button"
                class="btn btn-danger-soft btn-sm tap-spring"
                data-remove-participant="${escapeHtml(p.id)}"
                aria-label="Remove ${escapeHtml(p.name)}"
              >Remove</button>
            ` : ''}
          </div>
          <div class="target-inputs-grid">
            ${inputsHtml}
          </div>
          <div class="section-sub" style="margin:0;color:${configured ? pal.dark : 'var(--muted)'};">
            ${escapeHtml(statusSubtitle)}
          </div>
        </article>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="stack-lg">
      ${!anyConfigured ? `
        <section class="unbiased-banner" aria-label="Welcome">
          <h2>Welcome, ${escapeHtml(namesList)}</h2>
          <p>
            Pick your own pace for the next 5 days. Nothing is pre-filled — enter the daily
            pushups, pullups, and squats targets that feel right for each of you, then save to start logging together.
          </p>
        </section>
      ` : ''}

      ${renderConnectSheetCard({ envConfig, activeSheetId, provisioning, signedIn })}

      <section class="card stack-md">
        <div>
          <h2 class="section-heading">Challenge &amp; Daily Targets</h2>
          <p class="section-sub">
            Your same daily target applies across Days 1–5. Add more friends or edit names anytime.
          </p>
        </div>

        <div>
          <label class="field-label" for="setup-challenge-title">Challenge Title</label>
          <input
            id="setup-challenge-title"
            type="text"
            class="text-input"
            maxlength="48"
            value="${escapeHtml(state.challengeTitle)}"
            placeholder="Welcome 2027 Fitness Challenge"
          />
        </div>

        <div class="setup-participants-grid">
          ${participantCardsHtml}
        </div>

        <div class="add-participant-bar">
          <div style="flex:1;min-width:180px;">
            <label class="field-label" for="new-participant-name" style="margin-bottom:3px;">Invite someone else</label>
            <input
              id="new-participant-name"
              type="text"
              class="text-input"
              style="background:#FFFFFF;"
              maxlength="32"
              placeholder="Friend's name"
            />
          </div>
          <button
            id="btn-add-participant"
            type="button"
            class="btn btn-soft tap-spring"
            style="align-self:flex-end;"
          >+ Add Participant</button>
        </div>

        <div id="setup-validation-msg" class="admin-result-box admin-result-fail hidden" role="alert"></div>

        <div class="setup-actions-row">
          <button id="btn-save-targets" type="button" class="btn btn-primary tap-spring">
            Save Targets
          </button>
          ${anyConfigured ? `
            <button id="btn-start-logging" type="button" class="btn btn-teal tap-spring">
              Start Logging &rarr;
            </button>
          ` : `
            <span class="section-sub" style="margin:0;">Save at least one daily target to unlock Daily Log.</span>
          `}
        </div>
      </section>
    </div>
  `;

  const validationBox = container.querySelector('#setup-validation-msg');
  const titleInput = container.querySelector('#setup-challenge-title');
  const newNameInput = container.querySelector('#new-participant-name');
  const addBtn = container.querySelector('#btn-add-participant');
  const saveTargetsBtn = container.querySelector('#btn-save-targets');
  const startLoggingBtn = container.querySelector('#btn-start-logging');

  const showValidationError = msg => {
    if (!validationBox) return;
    validationBox.textContent = msg;
    validationBox.classList.remove('hidden');
  };

  const clearValidationError = () => {
    if (!validationBox) return;
    validationBox.textContent = '';
    validationBox.classList.add('hidden');
  };

  const collectDraft = ({ strict = true } = {}) => {
    const challengeTitle = (titleInput?.value || '').trim() || 'Welcome 2027 Fitness Challenge';
    const startDate = state.startDate || '';
    const participants = [];

    for (const p of state.participants) {
      const nameEl = container.querySelector(`input[data-name-input="true"][data-participant-id="${CSS.escape(p.id)}"]`);
      const name = (nameEl?.value || '').trim() || p.name;
      const targets = {};

      for (const ex of EXERCISES) {
        const el = container.querySelector(
          `input[data-target-key="${ex.key}"][data-participant-id="${CSS.escape(p.id)}"]`
        );
        const raw = el ? el.value : (p.targets?.[ex.key] ?? '');
        const parsed = parseTargetInput(raw);
        if (!parsed.ok) {
          if (strict) {
            return {
              ok: false,
              error: `${name}'s ${ex.label}: ${parsed.error}`,
              focusEl: el
            };
          }
          targets[ex.key] = p.targets?.[ex.key] ?? null;
        } else {
          targets[ex.key] = parsed.value;
        }
      }

      participants.push({
        id: p.id,
        name,
        colorIndex: p.colorIndex,
        targets
      });
    }

    return { ok: true, challengeTitle, startDate, participants };
  };

  container.querySelector('#btn-guided-setup-sheet')?.addEventListener('click', () => {
    onGuidedSignInAndSetup('');
  });

  container.querySelector('#btn-google-signin-sync')?.addEventListener('click', () => {
    onSignInToSync('');
  });

  container.querySelector('#btn-google-signout')?.addEventListener('click', () => {
    onSignOut();
  });

  container.querySelector('#btn-sheet-sync')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(activeSheetId || '');
    if (!isValidSheetId(extracted)) {
      onToast('No Google Sheet is configured yet.', 'error');
      return;
    }
    onSyncNow(extracted);
  });

  saveTargetsBtn?.addEventListener('click', () => {
    clearValidationError();
    const draft = collectDraft({ strict: true });
    if (!draft.ok) {
      showValidationError(draft.error);
      draft.focusEl?.focus();
      onToast(draft.error, 'error');
      return;
    }
    onSaveTargets({
      challengeTitle: draft.challengeTitle,
      startDate: draft.startDate,
      participants: draft.participants
    });
  });

  startLoggingBtn?.addEventListener('click', () => {
    onStartLogging();
  });

  const handleAddParticipant = () => {
    const name = (newNameInput?.value || '').trim();
    if (!name) {
      newNameInput?.focus();
      onToast('Enter a name first.', 'error');
      return;
    }
    const draft = collectDraft({ strict: false });
    onAddParticipant(name, draft.ok ? draft : null);
  };

  addBtn?.addEventListener('click', handleAddParticipant);
  newNameInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddParticipant();
    }
  });

  container.querySelectorAll('[data-remove-participant]').forEach(btn => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-remove-participant');
      if (!pid) return;
      const draft = collectDraft({ strict: false });
      onRemoveParticipant(pid, draft.ok ? draft : null);
    });
  });
}
