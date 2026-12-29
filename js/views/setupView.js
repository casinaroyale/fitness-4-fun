import {
  EXERCISES,
  buildSpreadsheetWebUrl,
  escapeHtml,
  extractSpreadsheetId,
  formatParticipantNamesList,
  getParticipantPalette,
  hasAnyConfiguredParticipant,
  hasParticipantTargets
} from '../state.js';
import {
  buildPartnerShareUrl,
  isMockSheetsMode,
  isSignedIn,
  isValidSheetId
} from '../sheetsSync.js';

function copyTextWithFallback(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
  }
  return legacyCopy(text);
}

function legacyCopy(text) {
  return new Promise((resolve, reject) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) resolve();
      else reject(new Error('Copy command failed.'));
    } catch (err) {
      reject(err);
    }
  });
}

function parseStrictPositiveIntOrNull(raw) {
  const trimmed = String(raw ?? '').trim();
  if (trimmed === '') return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: 'Targets must be whole numbers (1 or higher).' };
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < 1) {
    return { ok: false, error: 'Targets must be whole numbers (1 or higher).' };
  }
  return { ok: true, value: num };
}

export function renderSetupView(container, ctx) {
  const {
    state,
    envConfig,
    activeSheetId,
    onSaveTargets,
    onAddParticipant,
    onRemoveParticipant,
    onStartLogging,
    onSignIn,
    onSignOut,
    onSaveSheetId,
    onSyncNow,
    onPushLocalData,
    onToast
  } = ctx;

  const isTest = envConfig.env === 'test';
  const anyConfigured = hasAnyConfiguredParticipant(state);
  const namesList = formatParticipantNamesList(state.participants);
  const canRemove = state.participants.length > 1;
  const signedIn = isSignedIn();
  const mockMode = isMockSheetsMode();
  const hasClientId = Boolean(String(envConfig.googleClientId || '').trim());
  const normalizedSheetId = extractSpreadsheetId(activeSheetId);
  const hasSheetId = isValidSheetId(normalizedSheetId);
  const sheetWebUrl = buildSpreadsheetWebUrl(normalizedSheetId);

  const participantCardsHtml = state.participants
    .map(p => {
      const pal = getParticipantPalette(p);
      const initial = (p.name.trim()[0] || '?').toUpperCase();
      const configured = hasParticipantTargets(p);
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
              min="1"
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
            ${configured
              ? 'Ready — same daily target applies to all 5 days.'
              : 'Enter your own daily target for each move (same target applies to all 5 days).'}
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
            placeholder="5-Day Together"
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
            <span class="section-sub" style="margin:0;">Save at least one person's 3 daily targets to unlock Daily Log.</span>
          `}
        </div>
      </section>

      <section class="card stack-md">
        <div class="tracker-top-row">
          <div>
            <h2 class="section-heading">Google Sheets Sync (Direct OAuth)</h2>
            <p class="section-sub">
              Sync directly with your shared Google Sheet using Google Sign-In — private and instant across phones.
            </p>
          </div>
          <span class="admin-env-badge ${isTest ? 'admin-env-test' : 'admin-env-prod'}">
            ${isTest ? 'Test Sandbox Sheet' : 'Final Sheet'}
          </span>
        </div>

        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
          <span class="sync-pill ${signedIn ? 'sync-synced' : 'sync-demo'}">
            <span class="sync-dot"></span>
            <span>${signedIn ? 'Google Signed In ✓' : 'Not signed in'}</span>
          </span>
          ${signedIn ? `
            <button id="btn-google-signout" type="button" class="btn btn-soft btn-sm tap-spring">
              Sign out
            </button>
          ` : `
            <button id="btn-google-signin" type="button" class="btn btn-primary btn-sm tap-spring">
              Sign in with Google
            </button>
          `}
          ${!hasClientId && !mockMode ? `
            <span class="section-sub" style="margin:0;">
              OAuth Client ID required &mdash; configure in <code>js/config.js</code>
            </span>
          ` : ''}
        </div>

        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;">
            <label class="field-label" for="setup-sheet-id" style="margin-bottom:0;">Google Sheet ID or URL</label>
            <a
              id="setup-open-sheet-link"
              href="${escapeHtml(sheetWebUrl || '#')}"
              target="_blank"
              rel="noopener noreferrer"
              class="${hasSheetId ? '' : 'hidden'}"
              style="font-size:12px;font-weight:700;color:var(--pullups);text-decoration:none;"
            >Open Sheet &#8599;</a>
          </div>
          <input
            id="setup-sheet-id"
            type="text"
            class="text-input mono-input"
            value="${escapeHtml(normalizedSheetId || '')}"
            placeholder="Paste Google Sheet URL or bare Spreadsheet ID"
            autocomplete="off"
            spellcheck="false"
          />
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button id="btn-sheet-sync" type="button" class="btn btn-teal btn-sm tap-spring" ${hasSheetId ? '' : 'disabled'}>
            Sync Now
          </button>
          <button id="btn-sheet-push" type="button" class="btn btn-soft btn-sm tap-spring" ${hasSheetId ? '' : 'disabled'}>
            Push Local Data
          </button>
          <button id="btn-copy-share-link" type="button" class="btn btn-soft btn-sm tap-spring" ${hasSheetId ? '' : 'disabled'}>
            Copy Share Link (?sheet=...)
          </button>
        </div>

        <details class="guide-box">
          <summary style="cursor:pointer;font-weight:800;color:var(--ink);">
            3-step Google Sheets setup guide
          </summary>
          <ol>
            <li>Click <strong>Sign in with Google</strong> above to authorize direct access to your Google Sheet.</li>
            <li>Paste your Google Sheet URL or ID above, and share that Final Sheet in Google Drive as <strong>Editor</strong> with ${escapeHtml(namesList)}.</li>
            <li>Click <strong>Copy Share Link (?sheet=...)</strong> and send it so everyone connects to the same Sheet in one tap.</li>
          </ol>
        </details>
      </section>
    </div>
  `;

  const validationBox = container.querySelector('#setup-validation-msg');
  const titleInput = container.querySelector('#setup-challenge-title');
  const sheetIdInput = container.querySelector('#setup-sheet-id');
  const openSheetLink = container.querySelector('#setup-open-sheet-link');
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
    const challengeTitle = (titleInput?.value || '').trim() || '5-Day Together';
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
        const parsed = parseStrictPositiveIntOrNull(raw);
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

  const updateSheetControlsState = () => {
    const extracted = extractSpreadsheetId(sheetIdInput?.value || '');
    const valid = isValidSheetId(extracted);
    ['#btn-sheet-sync', '#btn-sheet-push', '#btn-copy-share-link'].forEach(sel => {
      const btn = container.querySelector(sel);
      if (btn) btn.disabled = !valid;
    });
    if (openSheetLink) {
      if (valid) {
        openSheetLink.href = buildSpreadsheetWebUrl(extracted);
        openSheetLink.classList.remove('hidden');
      } else {
        openSheetLink.classList.add('hidden');
      }
    }
  };

  sheetIdInput?.addEventListener('input', () => {
    updateSheetControlsState();
  });

  sheetIdInput?.addEventListener('change', () => {
    const extracted = extractSpreadsheetId(sheetIdInput.value || '');
    if (extracted) sheetIdInput.value = extracted;
    onSaveSheetId(extracted);
    updateSheetControlsState();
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

  container.querySelector('#btn-google-signin')?.addEventListener('click', () => {
    onSignIn();
  });

  container.querySelector('#btn-google-signout')?.addEventListener('click', () => {
    onSignOut();
  });

  container.querySelector('#btn-sheet-sync')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(sheetIdInput?.value || '');
    if (!isValidSheetId(extracted)) {
      onToast('Paste a valid Google Sheet URL or ID first.', 'error');
      sheetIdInput?.focus();
      return;
    }
    sheetIdInput.value = extracted;
    onSyncNow(extracted);
  });

  container.querySelector('#btn-sheet-push')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(sheetIdInput?.value || '');
    if (!isValidSheetId(extracted)) {
      onToast('Paste a valid Google Sheet URL or ID first.', 'error');
      sheetIdInput?.focus();
      return;
    }
    sheetIdInput.value = extracted;
    onPushLocalData(extracted);
  });

  container.querySelector('#btn-copy-share-link')?.addEventListener('click', async () => {
    const extracted = extractSpreadsheetId(sheetIdInput?.value || '');
    if (!isValidSheetId(extracted)) {
      onToast('Enter a valid Google Sheet ID first.', 'error');
      return;
    }
    const shareUrl = buildPartnerShareUrl(extracted, envConfig.googleClientId);
    try {
      await copyTextWithFallback(shareUrl);
      onToast('Share link copied!', 'success');
    } catch {
      onToast('Could not copy share link.', 'error');
    }
  });
}
