import {
  buildSpreadsheetWebUrl,
  escapeHtml,
  extractSpreadsheetId
} from '../state.js';
import {
  isMockSheetsMode,
  isSignedIn,
  isValidSheetId
} from '../sheetsSync.js';

function renderSyncRows(syncLog) {
  if (!Array.isArray(syncLog) || syncLog.length === 0) {
    return `
      <tr>
        <td colspan="5" style="text-align:center;color:var(--muted);padding:14px;">
          No sync activity yet in this session.
        </td>
      </tr>
    `;
  }
  return syncLog
    .map(entry => {
      const isOk = /OK|PASS|200/i.test(entry.status);
      const isFail = /ERR|FAIL|HTTP [45]|401|OFFLINE/i.test(entry.status);
      const color = isOk ? 'var(--complete-dark)' : (isFail ? 'var(--danger)' : 'var(--ink-soft)');
      return `
        <tr>
          <td class="tabular">${escapeHtml(entry.time)}</td>
          <td><strong>${escapeHtml(entry.env)}</strong></td>
          <td>${escapeHtml(entry.action)}</td>
          <td style="color:${color};font-weight:700;">${escapeHtml(entry.status)}</td>
          <td class="tabular">${escapeHtml(entry.latencyMs)}</td>
        </tr>
      `;
    })
    .join('');
}

export function updateAdminSyncTable(container, syncLog) {
  const tbody = container.querySelector('#admin-sync-tbody');
  if (tbody) {
    tbody.innerHTML = renderSyncRows(syncLog);
  }
}

export function renderAdminModal(container, ctx) {
  const {
    isOpen,
    envConfig,
    provisioning,
    roundTripResult,
    roundTripRunning,
    syncLog,
    onClose,
    onSaveClientId,
    onSignIn,
    onSignOut,
    onCreateBothSheets,
    onCreateFinalSheet,
    onCreateTestSheet,
    onSwitchToTest,
    onReturnToProd,
    onUpdateProdSheetId,
    onUpdateTestSheetId,
    onRunRoundTrip,
    onSeedFreshDay1,
    onSeedNearGoalDay3,
    onSeedFull5Day,
    onPreviewTier,
    onWipeTestSheet
  } = ctx;

  if (!isOpen) {
    container.innerHTML = '';
    return;
  }

  const isTest = envConfig.env === 'test';
  const signedIn = isSignedIn();
  const mockMode = isMockSheetsMode();
  const disabledAttr = isTest ? '' : 'disabled';
  const provisionDisabledAttr = (signedIn && !provisioning) ? '' : 'disabled';

  const prodId = extractSpreadsheetId(envConfig.prodSheetId || '');
  const testId = extractSpreadsheetId(envConfig.testSheetId || '');
  const hasProdId = isValidSheetId(prodId);
  const hasTestId = isValidSheetId(testId);
  const prodWebUrl = buildSpreadsheetWebUrl(prodId);
  const testWebUrl = buildSpreadsheetWebUrl(testId);

  let resultHtml = '';
  if (roundTripRunning) {
    resultHtml = `
      <div class="admin-result-box" style="background:var(--gold-soft);color:var(--gold-dark);border:1px solid var(--gold);">
        Running live round-trip test against Test Backing Sheet…
      </div>
    `;
  } else if (roundTripResult) {
    const cls = roundTripResult.ok ? 'admin-result-pass' : 'admin-result-fail';
    const heading = roundTripResult.ok
      ? `PASS ✓ — Round-trip verified in ${roundTripResult.totalMs}ms`
      : `FAIL — ${roundTripResult.error || 'Round-trip test failed.'}`;
    const stepsHtml = (roundTripResult.steps || [])
      .map(s => `<div style="font-weight:600;margin-top:4px;">${escapeHtml(s)}</div>`)
      .join('');
    resultHtml = `
      <div class="admin-result-box ${cls}" role="status">
        <div>${escapeHtml(heading)}</div>
        ${stepsHtml}
      </div>
    `;
  }

  container.innerHTML = `
    <div id="admin-backdrop" class="admin-backdrop" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
      <div class="admin-dialog">
        <div class="admin-head">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <h2 id="admin-modal-title" class="section-heading" style="font-size:19px;">Admin E2E Console</h2>
            <span class="admin-env-badge ${isTest ? 'admin-env-test' : 'admin-env-prod'}">
              ${isTest ? 'TEST SANDBOX' : 'FINAL SHEET'}
            </span>
          </div>
          <button id="admin-close-btn" type="button" class="btn btn-soft btn-sm tap-spring">
            &times; Close
          </button>
        </div>

        <section class="admin-section">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
            <div class="admin-section-title">1-Step Provisioning &amp; Google Auth</div>
            ${mockMode ? `
              <span class="admin-env-badge admin-env-test" style="font-size:11px;">Local Mock Sheets API</span>
            ` : ''}
          </div>

          <div>
            <label class="field-label" for="admin-client-id-input">Google OAuth Client ID</label>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
              <input
                id="admin-client-id-input"
                type="text"
                class="text-input mono-input"
                style="flex:1;min-width:220px;"
                value="${escapeHtml(envConfig.googleClientId || '')}"
                placeholder="1234567890-xxxx.apps.googleusercontent.com"
                autocomplete="off"
                spellcheck="false"
              />
              <button id="admin-save-client-id-btn" type="button" class="btn btn-soft btn-sm tap-spring">
                Save Client ID
              </button>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            ${signedIn ? `
              <button id="admin-signout-btn" type="button" class="btn btn-soft btn-sm tap-spring">
                Signed in &#10003; (Sign out)
              </button>
            ` : `
              <button id="admin-signin-btn" type="button" class="btn btn-primary btn-sm tap-spring">
                Sign in with Google
              </button>
            `}
            ${!signedIn ? `
              <span class="section-sub" style="margin:0;">
                Sign in with Google to create or sync sheets.
              </span>
            ` : ''}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding-top:4px;">
            <button
              id="admin-create-both-btn"
              type="button"
              class="btn btn-teal tap-spring"
              ${provisionDisabledAttr}
            >
              ${provisioning ? 'Creating Sheets…' : 'Create Final & Test Sheets (1-Click)'}
            </button>
            <button
              id="admin-create-final-btn"
              type="button"
              class="btn btn-soft btn-sm tap-spring"
              ${provisionDisabledAttr}
            >
              + New Final Sheet
            </button>
            <button
              id="admin-create-test-btn"
              type="button"
              class="btn btn-soft btn-sm tap-spring"
              ${provisionDisabledAttr}
            >
              + New Test Sheet
            </button>
          </div>

          ${(hasProdId || hasTestId) ? `
            <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12px;font-weight:700;">
              ${hasProdId ? `
                <a href="${escapeHtml(prodWebUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--complete-dark);text-decoration:none;">
                  Open Final Sheet &#8599;
                </a>
              ` : ''}
              ${hasTestId ? `
                <a href="${escapeHtml(testWebUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--pullups);text-decoration:none;">
                  Open Test Sheet &#8599;
                </a>
              ` : ''}
            </div>
          ` : ''}
        </section>

        <section class="admin-section">
          <div class="admin-section-title">Backing File Switcher</div>
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;">
              <label class="field-label" for="admin-prod-id-input" style="margin-bottom:0;">Final Sheet ID or URL</label>
              <a
                id="admin-open-prod-link"
                href="${escapeHtml(prodWebUrl || '#')}"
                target="_blank"
                rel="noopener noreferrer"
                class="${hasProdId ? '' : 'hidden'}"
                style="font-size:12px;font-weight:700;color:var(--complete-dark);text-decoration:none;"
              >Open Final Sheet &#8599;</a>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
              <input
                id="admin-prod-id-input"
                type="text"
                class="text-input mono-input"
                style="flex:1;min-width:220px;"
                value="${escapeHtml(prodId || '')}"
                placeholder="Paste Final Google Sheet URL or bare Spreadsheet ID"
                autocomplete="off"
                spellcheck="false"
              />
              <button id="admin-save-prod-id-btn" type="button" class="btn btn-soft btn-sm tap-spring">
                Save Final Sheet ID
              </button>
            </div>
          </div>

          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;">
              <label class="field-label" for="admin-test-id-input" style="margin-bottom:0;">Test Backing Sheet ID or URL</label>
              <a
                id="admin-open-test-link"
                href="${escapeHtml(testWebUrl || '#')}"
                target="_blank"
                rel="noopener noreferrer"
                class="${hasTestId ? '' : 'hidden'}"
                style="font-size:12px;font-weight:700;color:var(--pullups);text-decoration:none;"
              >Open Test Sheet &#8599;</a>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
              <input
                id="admin-test-id-input"
                type="text"
                class="text-input mono-input"
                style="flex:1;min-width:220px;"
                value="${escapeHtml(testId || '')}"
                placeholder="Paste Test Google Sheet URL or bare Spreadsheet ID"
                autocomplete="off"
                spellcheck="false"
              />
              <button id="admin-save-test-id-btn" type="button" class="btn btn-soft btn-sm tap-spring">
                Save Test Sheet ID
              </button>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            ${isTest ? `
              <button id="admin-return-prod-btn" type="button" class="btn btn-primary btn-sm tap-spring">
                Return to Final Sheet
              </button>
            ` : `
              <button id="admin-switch-test-btn" type="button" class="btn btn-teal btn-sm tap-spring">
                Switch to Test Backing Sheet
              </button>
            `}
            <span class="section-sub" style="margin:0;">
              ${isTest
                ? 'Active state &amp; Sheet writes are strictly isolated to the Test sandbox.'
                : 'Final Sheet data is isolated from test writes.'}
            </span>
          </div>
        </section>

        <section class="admin-section">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
            <div class="admin-section-title">E2E Test Actions</div>
            ${!isTest ? `
              <span style="font-size:12px;font-weight:700;color:var(--gold-dark);background:var(--gold-soft);padding:3px 10px;border-radius:999px;border:1px solid var(--gold);">
                Switch to Test Backing Sheet to run write tests
              </span>
            ` : ''}
          </div>

          <div class="admin-actions-grid">
            <button
              id="admin-act-roundtrip"
              type="button"
              class="admin-action-card primary-action tap-spring"
              ${isTest && !roundTripRunning ? '' : 'disabled'}
            >
              Run Live Round-Trip Test
              <span>Write sentinel via Sheets v4, GET verify equality, restore snapshot</span>
            </button>

            <button
              id="admin-act-fresh"
              type="button"
              class="admin-action-card tap-spring"
              ${disabledAttr}
            >
              Seed Fresh Day 1 (0 reps)
              <span>Resets test logs to empty &amp; opens Day 1</span>
            </button>

            <button
              id="admin-act-neargoal"
              type="button"
              class="admin-action-card tap-spring"
              ${disabledAttr}
            >
              Seed Near-Goal Day 3
              <span>One tap from Tier 1 / 2 / 3 celebrations</span>
            </button>

            <button
              id="admin-act-full5"
              type="button"
              class="admin-action-card tap-spring"
              ${disabledAttr}
            >
              Seed Full 5-Day Completion
              <span>Populates all 5 days &amp; opens 5-Day Recap</span>
            </button>

            <div class="admin-action-card" style="cursor:default;${isTest ? '' : 'opacity:0.45;'}">
              Preview Celebration Tiers
              <span>Fire real confetti, Web Audio chime &amp; banner</span>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
                <button type="button" class="btn btn-soft btn-sm tap-spring" data-preview-tier="1" ${disabledAttr}>Tier 1</button>
                <button type="button" class="btn btn-soft btn-sm tap-spring" data-preview-tier="2" ${disabledAttr}>Tier 2</button>
                <button type="button" class="btn btn-soft btn-sm tap-spring" data-preview-tier="3" ${disabledAttr}>Tier 3</button>
                <button type="button" class="btn btn-soft btn-sm tap-spring" data-preview-tier="4" ${disabledAttr}>Tier 4</button>
              </div>
            </div>

            <button
              id="admin-act-wipe"
              type="button"
              class="admin-action-card tap-spring"
              style="border-color:#F4C9C1;color:var(--danger);"
              ${disabledAttr}
            >
              Wipe Test Sheet
              <span>Clears test logs back to 0 reps across Days 1–5</span>
            </button>
          </div>

          ${resultHtml}
        </section>

        <section class="admin-section">
          <div class="admin-section-title">Recent Sync Inspector</div>
          <div class="sync-table-wrap">
            <table class="sync-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Env</th>
                  <th>Action</th>
                  <th>Status</th>
                  <th>Latency</th>
                </tr>
              </thead>
              <tbody id="admin-sync-tbody">
                ${renderSyncRows(syncLog)}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  `;

  const backdrop = container.querySelector('#admin-backdrop');
  const clientIdInput = container.querySelector('#admin-client-id-input');
  const prodIdInput = container.querySelector('#admin-prod-id-input');
  const openProdLink = container.querySelector('#admin-open-prod-link');
  const testIdInput = container.querySelector('#admin-test-id-input');
  const openTestLink = container.querySelector('#admin-open-test-link');

  backdrop?.addEventListener('click', e => {
    if (e.target === backdrop) onClose();
  });

  container.querySelector('#admin-close-btn')?.addEventListener('click', onClose);

  const commitClientId = (silent = false) => {
    const val = (clientIdInput?.value || '').trim();
    onSaveClientId(val, { silent });
  };

  container.querySelector('#admin-save-client-id-btn')?.addEventListener('click', () => {
    commitClientId(false);
  });

  clientIdInput?.addEventListener('blur', () => {
    const val = (clientIdInput.value || '').trim();
    if (val !== (envConfig.googleClientId || '')) {
      commitClientId(true);
    }
  });

  container.querySelector('#admin-signin-btn')?.addEventListener('click', () => {
    onSignIn((clientIdInput?.value || '').trim());
  });

  container.querySelector('#admin-signout-btn')?.addEventListener('click', () => {
    onSignOut();
  });

  container.querySelector('#admin-create-both-btn')?.addEventListener('click', () => {
    onCreateBothSheets();
  });

  container.querySelector('#admin-create-final-btn')?.addEventListener('click', () => {
    onCreateFinalSheet();
  });

  container.querySelector('#admin-create-test-btn')?.addEventListener('click', () => {
    onCreateTestSheet();
  });

  prodIdInput?.addEventListener('input', () => {
    const extracted = extractSpreadsheetId(prodIdInput.value || '');
    if (openProdLink) {
      if (isValidSheetId(extracted)) {
        openProdLink.href = buildSpreadsheetWebUrl(extracted);
        openProdLink.classList.remove('hidden');
      } else {
        openProdLink.classList.add('hidden');
      }
    }
  });

  container.querySelector('#admin-save-prod-id-btn')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(prodIdInput?.value || '');
    if (typeof onUpdateProdSheetId === 'function') {
      onUpdateProdSheetId(extracted);
    }
  });

  testIdInput?.addEventListener('input', () => {
    const extracted = extractSpreadsheetId(testIdInput.value || '');
    if (openTestLink) {
      if (isValidSheetId(extracted)) {
        openTestLink.href = buildSpreadsheetWebUrl(extracted);
        openTestLink.classList.remove('hidden');
      } else {
        openTestLink.classList.add('hidden');
      }
    }
  });

  container.querySelector('#admin-switch-test-btn')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(testIdInput?.value || '');
    onSwitchToTest(extracted);
  });

  container.querySelector('#admin-return-prod-btn')?.addEventListener('click', onReturnToProd);

  container.querySelector('#admin-save-test-id-btn')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(testIdInput?.value || '');
    onUpdateTestSheetId(extracted);
  });

  container.querySelector('#admin-act-roundtrip')?.addEventListener('click', () => {
    const extracted = extractSpreadsheetId(testIdInput?.value || '');
    onRunRoundTrip(extracted);
  });

  container.querySelector('#admin-act-fresh')?.addEventListener('click', onSeedFreshDay1);
  container.querySelector('#admin-act-neargoal')?.addEventListener('click', onSeedNearGoalDay3);
  container.querySelector('#admin-act-full5')?.addEventListener('click', onSeedFull5Day);
  container.querySelector('#admin-act-wipe')?.addEventListener('click', onWipeTestSheet);

  container.querySelectorAll('[data-preview-tier]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tier = Number(btn.getAttribute('data-preview-tier'));
      if (tier >= 1 && tier <= 4) {
        onPreviewTier(tier);
      }
    });
  });
}
