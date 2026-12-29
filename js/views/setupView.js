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

function renderClientIdInlineHtml(envConfig, mockMode) {
  const hasClientId = Boolean(String(envConfig.googleClientId || '').trim());
  if (hasClientId || mockMode) return '';
  return `
    <div class="stack-sm">
      <div>
        <label class="field-label" for="setup-client-id">Google OAuth Client ID</label>
        <input
          id="setup-client-id"
          type="text"
          class="text-input mono-input"
          value=""
          placeholder="1234567890-xxxx.apps.googleusercontent.com"
          autocomplete="off"
          spellcheck="false"
        />
      </div>
      <details class="guide-box" style="padding:10px 14px;">
        <summary style="cursor:pointer;font-weight:700;color:var(--ink);font-size:12px;">
          How to get a Client ID (2 min)
        </summary>
        <ol style="font-size:12px;">
          <li>In <strong>Google Cloud Console</strong>, create a project and enable the <strong>Google Sheets API</strong>.</li>
          <li>Under <strong>OAuth consent screen</strong> (External), add your emails as Test Users.</li>
          <li>Create an <strong>OAuth Client ID (Web application)</strong> with Authorized JavaScript Origin <code>https://casinaroyale.github.io</code> (and <code>http://localhost:8080</code> for local testing), then paste the Client ID above.</li>
        </ol>
      </details>
    </div>
  `;
}

function renderConnectSheetCard({ envConfig, activeSheetId, provisioning, signedIn, mockMode }) {
  const isTest = envConfig.env === 'test';
  const normalizedSheetId = extractSpreadsheetId(activeSheetId);
  const hasSheet = isValidSheetId(normalizedSheetId);
  const sheetWebUrl = buildSpreadsheetWebUrl(normalizedSheetId);
  const inlineClientIdHtml = renderClientIdInlineHtml(envConfig, mockMode);

  // State C — Connected & ready (hasSheet && signedIn)
  if (hasSheet && signedIn) {
    return `
      <section class="card stack-md" aria-label="Connect Google Sheet">
        <div class="tracker-top-row">
          <div>
            <h2 class="section-heading">Connect Google Sheet</h2>
            <p class="section-sub">Your reps and targets sync privately to your Google Sheet.</p>
          </div>
          ${isTest ? `<span class="admin-env-badge admin-env-test">Test Sandbox Sheet</span>` : ''}
        </div>

        <div class="admin-result-box admin-result-pass" role="status" style="font-size:14px;">
          &#10003; Connected to your private Google Sheet
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <a
            id="setup-open-sheet-link"
            href="${escapeHtml(sheetWebUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-teal tap-spring"
            style="text-decoration:none;"
          >Open &amp; Share Sheet in Drive &#8599;</a>
          <button id="btn-copy-share-link" type="button" class="btn btn-primary tap-spring">
            Copy App Link to Share
          </button>
        </div>

        <details class="guide-box">
          <summary style="cursor:pointer;font-weight:700;color:var(--ink);">
            Advanced sheet options
          </summary>
          <div class="stack-sm" style="margin-top:10px;">
            <div>
              <label class="field-label" for="setup-sheet-id">Google Sheet ID or URL</label>
              <input
                id="setup-sheet-id"
                type="text"
                class="text-input mono-input"
                style="background:#FFFFFF;"
                value="${escapeHtml(normalizedSheetId)}"
                placeholder="Paste Google Sheet URL or bare Spreadsheet ID"
                autocomplete="off"
                spellcheck="false"
              />
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <button id="btn-sheet-sync" type="button" class="btn btn-teal btn-sm tap-spring">
                Sync Now
              </button>
              <button id="btn-sheet-push" type="button" class="btn btn-soft btn-sm tap-spring">
                Push Local Data
              </button>
              <button id="btn-google-signout" type="button" class="btn btn-soft btn-sm tap-spring">
                Sign out
              </button>
            </div>
          </div>
        </details>
      </section>
    `;
  }

  // State B — Joining via shared link or returning (hasSheet && !signedIn)
  if (hasSheet && !signedIn) {
    return `
      <section class="card stack-md" aria-label="Connect Google Sheet">
        <div class="tracker-top-row">
          <div>
            <h2 class="section-heading">Connect Google Sheet</h2>
            <p class="section-sub">
              Your challenge sheet is linked! Sign in with Google to sync your reps across phones.
            </p>
          </div>
          ${isTest ? `<span class="admin-env-badge admin-env-test">Test Sandbox Sheet</span>` : ''}
        </div>

        ${inlineClientIdHtml}

        <div>
          <button
            id="btn-google-signin-sync"
            type="button"
            class="btn btn-teal tap-spring"
            ${provisioning ? 'disabled' : ''}
          >${provisioning ? 'Signing in…' : 'Sign in with Google to Sync'}</button>
        </div>

        <details class="guide-box">
          <summary style="cursor:pointer;font-weight:700;color:var(--ink);">
            Advanced sheet options
          </summary>
          <div class="stack-sm" style="margin-top:10px;">
            <div>
              <label class="field-label" for="setup-sheet-id">Google Sheet ID or URL</label>
              <input
                id="setup-sheet-id"
                type="text"
                class="text-input mono-input"
                style="background:#FFFFFF;"
                value="${escapeHtml(normalizedSheetId)}"
                placeholder="Paste Google Sheet URL or bare Spreadsheet ID"
                autocomplete="off"
                spellcheck="false"
              />
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <button id="btn-sheet-sync" type="button" class="btn btn-soft btn-sm tap-spring">
                Sync Now
              </button>
            </div>
          </div>
        </details>
      </section>
    `;
  }

  // State A — First-time host (!hasSheet && !isTest) or unlinked Test Sandbox (!hasSheet && isTest)
  if (isTest) {
    return `
      <section class="card stack-md" aria-label="Connect Google Sheet">
        <div class="tracker-top-row">
          <div>
            <h2 class="section-heading">Connect Google Sheet</h2>
            <p class="section-sub">Link a Test Sandbox Sheet to practice syncing safely without touching your Final Sheet.</p>
          </div>
          <span class="admin-env-badge admin-env-test">Test Sandbox Sheet</span>
        </div>

        <details class="guide-box">
          <summary style="cursor:pointer;font-weight:700;color:var(--ink);">
            Already have a Sheet? Link existing Sheet
          </summary>
          <div class="stack-sm" style="margin-top:10px;">
            <input
              id="setup-sheet-id"
              type="text"
              class="text-input mono-input"
              style="background:#FFFFFF;"
              value=""
              placeholder="Paste Google Sheet URL or bare Spreadsheet ID"
              autocomplete="off"
              spellcheck="false"
            />
            <div>
              <button id="btn-link-existing-sheet" type="button" class="btn btn-soft btn-sm tap-spring">
                Link Sheet
              </button>
            </div>
          </div>
        </details>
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

      ${inlineClientIdHtml}

      <div>
        <button
          id="btn-guided-setup-sheet"
          type="button"
          class="btn btn-teal tap-spring"
          ${provisioning ? 'disabled' : ''}
        >${provisioning ? 'Setting up your Sheet…' : 'Sign in with Google & Set Up Sheet'}</button>
      </div>

      <details class="guide-box">
        <summary style="cursor:pointer;font-weight:700;color:var(--ink);">
          Already have a Sheet? Link existing Sheet
        </summary>
        <div class="stack-sm" style="margin-top:10px;">
          <label class="field-label" for="setup-sheet-id" style="margin-bottom:0;">Google Sheet URL or ID</label>
          <input
            id="setup-sheet-id"
            type="text"
            class="text-input mono-input"
            style="background:#FFFFFF;"
            value=""
            placeholder="Paste Google Sheet URL or bare Spreadsheet ID"
            autocomplete="off"
            spellcheck="false"
          />
          <div>
            <button id="btn-link-existing-sheet" type="button" class="btn btn-soft btn-sm tap-spring">
              Link Sheet
            </button>
          </div>
        </div>
      </details>

      <p class="section-sub" style="margin:0;">
        Or skip Google sync for now and set targets below to track locally.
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
    onSaveClientId,
    onGuidedSignInAndSetup,
    onSignInToSync,
    onSignOut,
    onSaveSheetId,
    onSyncNow,
    onPushLocalData,
    onToast
  } = ctx;

  const anyConfigured = hasAnyConfiguredParticipant(state);
  const namesList = formatParticipantNamesList(state.participants);
  const canRemove = state.participants.length > 1;
  const signedIn = isSignedIn();
  const mockMode = isMockSheetsMode();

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

      ${renderConnectSheetCard({ envConfig, activeSheetId, provisioning, signedIn, mockMode })}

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
    </div>
  `;

  const validationBox = container.querySelector('#setup-validation-msg');
  const titleInput = container.querySelector('#setup-challenge-title');
  const clientIdInput = container.querySelector('#setup-client-id');
  const sheetIdInput = container.querySelector('#setup-sheet-id');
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

  clientIdInput?.addEventListener('change', () => {
    const val = (clientIdInput.value || '').trim();
    if (val && typeof onSaveClientId === 'function') {
      onSaveClientId(val, { silent: true, rerender: false });
    }
  });

  container.querySelector('#btn-guided-setup-sheet')?.addEventListener('click', () => {
    const inlineClientId = clientIdInput ? (clientIdInput.value || '').trim() : '';
    onGuidedSignInAndSetup(inlineClientId);
  });

  container.querySelector('#btn-google-signin-sync')?.addEventListener('click', () => {
    const inlineClientId = clientIdInput ? (clientIdInput.value || '').trim() : '';
    onSignInToSync(inlineClientId);
  });

  container.querySelector('#btn-google-signout')?.addEventListener('click', () => {
    onSignOut();
  });

  container.querySelector('#btn-link-existing-sheet')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(sheetIdInput?.value || '');
    if (!isValidSheetId(extracted)) {
      onToast('Paste a valid Google Sheet URL or ID first.', 'error');
      sheetIdInput?.focus();
      return;
    }
    onSaveSheetId(extracted, { rerender: true });
    onToast('Sheet linked! Sign in with Google to sync.', 'success');
  });

  sheetIdInput?.addEventListener('change', () => {
    const extracted = extractSpreadsheetId(sheetIdInput.value || '');
    if (extracted) {
      sheetIdInput.value = extracted;
      onSaveSheetId(extracted, { rerender: false });
    }
  });

  container.querySelector('#btn-sheet-sync')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(sheetIdInput?.value || activeSheetId || '');
    if (!isValidSheetId(extracted)) {
      onToast('Paste a valid Google Sheet URL or ID first.', 'error');
      sheetIdInput?.focus();
      return;
    }
    if (sheetIdInput) sheetIdInput.value = extracted;
    onSyncNow(extracted);
  });

  container.querySelector('#btn-sheet-push')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(sheetIdInput?.value || activeSheetId || '');
    if (!isValidSheetId(extracted)) {
      onToast('Paste a valid Google Sheet URL or ID first.', 'error');
      sheetIdInput?.focus();
      return;
    }
    if (sheetIdInput) sheetIdInput.value = extracted;
    onPushLocalData(extracted);
  });

  container.querySelector('#btn-copy-share-link')?.addEventListener('click', async () => {
    const extracted = extractSpreadsheetId(sheetIdInput?.value || activeSheetId || '');
    if (!isValidSheetId(extracted)) {
      onToast('Connect a Google Sheet first.', 'error');
      return;
    }
    const shareUrl = buildPartnerShareUrl(extracted, envConfig.googleClientId);
    try {
      await copyTextWithFallback(shareUrl);
      onToast('App share link copied!', 'success');
    } catch {
      onToast('Could not copy share link.', 'error');
    }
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
