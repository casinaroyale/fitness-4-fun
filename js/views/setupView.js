import {
  EXERCISES,
  MAX_DAILY_REPS,
  escapeHtml,
  extractSpreadsheetId,
  formatParticipantNamesList,
  getActiveExercisesForParticipant,
  getParticipantPalette,
  hasAnyConfiguredParticipant,
  hasParticipantTargets,
  renderExerciseIcon
} from '../state.js';
import {
  isSignedIn,
  isValidSheetId
} from '../sheetsSync.js';

const LIGHT_AVATAR_COLORS = new Set(['#E09F00', '#FFB703', '#F77F00', '#E6B800', '#FFD60A']);

function parseTargetInput(raw, badInput = false) {
  if (badInput) {
    return {
      ok: false,
      error: `Enter a whole number between 0 and ${MAX_DAILY_REPS.toLocaleString()}, or leave blank to skip.`
    };
  }
  const trimmed = String(raw ?? '').trim();
  if (trimmed === '') return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) {
    return {
      ok: false,
      error: `Enter a whole number between 0 and ${MAX_DAILY_REPS.toLocaleString()}, or leave blank to skip.`
    };
  }
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < 0 || num > MAX_DAILY_REPS) {
    return {
      ok: false,
      error: `Enter a whole number between 0 and ${MAX_DAILY_REPS.toLocaleString()}, or leave blank to skip.`
    };
  }
  if (num === 0) return { ok: true, value: null };
  return { ok: true, value: num };
}

function renderSheetFooterCard({ busy }) {
  return `
    <section class="setup-sheet-footer" aria-label="Google Sheet and Account">
      <div style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:var(--complete-dark);">
        <span aria-hidden="true">&#10003;</span>
        <span>Google Sheet connected</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        <button id="btn-sheet-sync" type="button" class="btn btn-soft btn-sm tap-spring" ${busy ? 'disabled' : ''}>
          Refresh from Sheet
        </button>
        <button id="btn-google-signout" type="button" class="btn btn-soft btn-sm tap-spring" ${busy ? 'disabled' : ''}>
          Sign out
        </button>
      </div>
    </section>
  `;
}

function renderConnectSheetCard({ activeSheetId, provisioning }) {
  const normalizedSheetId = extractSpreadsheetId(activeSheetId);
  const hasSheet = isValidSheetId(normalizedSheetId);

  if (hasSheet) {
    return `
      <section class="card stack-md" aria-label="Connect Google Sheet">
        <div>
          <h2 class="section-heading">Connect Google Sheet</h2>
          <p class="section-sub">Sign in with Google to sync your targets and reps.</p>
        </div>
        <div>
          <button
            id="btn-google-signin-sync"
            type="button"
            class="btn btn-teal tap-spring"
            ${provisioning ? 'disabled' : ''}
          >${provisioning ? 'Signing in…' : 'Sign in with Google'}</button>
        </div>
      </section>
    `;
  }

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
    </section>
  `;
}

export function renderSetupView(container, ctx) {
  const {
    state,
    activeSheetId,
    provisioning = false,
    saving = false,
    onSaveTargets,
    onAddParticipant,
    onRemoveParticipant,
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
  const hasSheet = isValidSheetId(extractSpreadsheetId(activeSheetId));
  const isConnected = hasSheet && signedIn;
  const busy = Boolean(saving || provisioning);

  const ctaLabel = saving
    ? 'Saving…'
    : (anyConfigured ? 'Save & Back to Log \u2192' : 'Save & Start Logging \u2192');

  const participantCardsHtml = state.participants
    .map(p => {
      const pal = getParticipantPalette(p);
      const avatarTextColor = LIGHT_AVATAR_COLORS.has(String(pal.color || '').toUpperCase())
        ? 'var(--ink)'
        : '#FFFFFF';
      const initial = (p.name.trim()[0] || '?').toUpperCase();
      const activeCount = getActiveExercisesForParticipant(p).length;
      const configured = hasParticipantTargets(p);
      const statusSubtitle = configured
        ? (activeCount < EXERCISES.length
          ? `Tracking ${activeCount} of ${EXERCISES.length} moves across all 5 days.`
          : 'Same daily target applies to all 5 days.')
        : 'Leave blank or 0 to skip a move.';

      const inputsHtml = EXERCISES.map(ex => {
        const val = p.targets?.[ex.key];
        const valueAttr = val === null || val === undefined ? '' : String(val);
        return `
          <div>
            <label class="field-label" for="target-${escapeHtml(p.id)}-${ex.key}" style="color:${ex.dark};">
              <span style="display:inline-flex;align-items:center;gap:6px;">${renderExerciseIcon(ex.key, 22)}<span>${ex.label}</span></span>
            </label>
            <input
              id="target-${escapeHtml(p.id)}-${ex.key}"
              type="number"
              min="0"
              max="${MAX_DAILY_REPS}"
              step="1"
              inputmode="numeric"
              class="text-input tabular"
              data-participant-id="${escapeHtml(p.id)}"
              data-target-key="${ex.key}"
              value="${escapeHtml(valueAttr)}"
              placeholder="&mdash;"
              aria-label="${escapeHtml(p.name)} daily ${ex.label} target"
            />
          </div>
        `;
      }).join('');

      return `
        <article
          class="setup-participant-card"
          data-participant-card="${escapeHtml(p.id)}"
          style="background:${pal.soft};border-color:${pal.border || 'var(--ink)'};"
        >
          <div class="participant-header">
            <div class="participant-identity" style="flex:1;min-width:0;">
              <div class="avatar-circle" style="background:${pal.color};color:${avatarTextColor};" aria-hidden="true">${escapeHtml(initial)}</div>
              <div class="setup-name-row" style="flex:1;">
                <input
                  id="name-${escapeHtml(p.id)}"
                  type="text"
                  class="setup-name-input"
                  data-participant-id="${escapeHtml(p.id)}"
                  data-name-input="true"
                  value="${escapeHtml(p.name)}"
                  maxlength="32"
                  placeholder="Name"
                  aria-label="Participant name for ${escapeHtml(p.name)}"
                  title="Tap to rename"
                />
              </div>
            </div>
            ${canRemove ? `
              <button
                type="button"
                class="btn btn-danger-soft btn-sm tap-spring"
                data-remove-participant="${escapeHtml(p.id)}"
                aria-label="Remove ${escapeHtml(p.name)}"
                ${busy ? 'disabled' : ''}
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
      <h1 class="sr-only">Setup &amp; Daily Targets</h1>

      ${!anyConfigured ? `
        <section class="unbiased-banner" aria-label="Welcome">
          <h2>Welcome, ${escapeHtml(namesList)}</h2>
          <p>
            Pick your own pace for the next 5 days. Nothing is pre-filled — enter the daily
            targets that feel right for each of you (leave blank or 0 to skip a move).
          </p>
        </section>
      ` : ''}

      ${!isConnected ? renderConnectSheetCard({ activeSheetId, provisioning }) : ''}

      <section class="card stack-md">
        <div>
          <h2 class="section-heading">Daily Targets</h2>
          <p class="section-sub">
            Same daily target applies across Days 1&ndash;5. Leave blank or 0 to skip any move.
          </p>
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
            ${busy ? 'disabled' : ''}
          >+ Add Participant</button>
        </div>

        <div id="setup-validation-msg" class="admin-result-box admin-result-fail hidden" role="alert"></div>

        <div class="setup-actions-row">
          <button id="btn-save-targets" type="button" class="btn btn-teal tap-spring" ${busy ? 'disabled' : ''}>
            ${escapeHtml(ctaLabel)}
          </button>
          ${!anyConfigured ? `
            <span class="section-sub" style="margin:0;">Save at least one target to unlock Daily Log.</span>
          ` : ''}
        </div>
      </section>

      ${isConnected ? renderSheetFooterCard({ busy }) : ''}
    </div>
  `;

  const validationBox = container.querySelector('#setup-validation-msg');
  const newNameInput = container.querySelector('#new-participant-name');
  const addBtn = container.querySelector('#btn-add-participant');
  const saveTargetsBtn = container.querySelector('#btn-save-targets');

  const showValidationError = msg => {
    if (!validationBox) return;
    validationBox.textContent = msg;
    validationBox.classList.remove('hidden');
  };

  const clearValidationError = () => {
    container.querySelectorAll('[data-target-key][aria-invalid="true"]').forEach(el => {
      el.removeAttribute('aria-invalid');
    });
    if (!validationBox) return;
    validationBox.textContent = '';
    validationBox.classList.add('hidden');
  };

  container.querySelectorAll('.setup-name-input').forEach(input => {
    input.addEventListener('input', () => {
      const card = input.closest('.setup-participant-card');
      const avatar = card?.querySelector('.avatar-circle');
      if (avatar) {
        const trimmed = input.value.trim();
        avatar.textContent = (trimmed[0] || '?').toUpperCase();
      }
    });
  });

  container.querySelectorAll('[data-target-key]').forEach(input => {
    input.addEventListener('input', () => {
      if (input.hasAttribute('aria-invalid')) {
        input.removeAttribute('aria-invalid');
      }
    });
  });

  const collectDraft = ({ strict = true } = {}) => {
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
        const badInput = Boolean(el?.validity?.badInput);
        const raw = el ? el.value : (p.targets?.[ex.key] ?? '');
        const parsed = parseTargetInput(raw, badInput);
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

    return { ok: true, startDate, participants };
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
      draft.focusEl?.setAttribute('aria-invalid', 'true');
      draft.focusEl?.focus();
      onToast(draft.error, 'error');
      return;
    }
    onSaveTargets({
      startDate: draft.startDate,
      participants: draft.participants
    });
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
