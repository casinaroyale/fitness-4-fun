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
        <td colspan="4" style="text-align:center;color:var(--muted);padding:14px;">
          No sync activity yet in this session.
        </td>
      </tr>
    `;
  }
  return syncLog
    .map(entry => {
      const isOk = /OK|PASS|200/i.test(entry.status);
      const isFail = /ERR|FAIL|HTTP [45]|401|OFFLINE/i.test(entry.status);
      const color = isOk ? 'var(--ink)' : (isFail ? 'var(--danger)' : 'var(--ink-soft)');
      return `
        <tr>
          <td class="tabular">${escapeHtml(entry.time)}</td>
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
    defaultSheetId,
    provisioning,
    adminBusy = false,
    roundTripResult,
    roundTripRunning,
    syncLog,
    onClose,
    onSaveClientId,
    onSignIn,
    onSignOut,
    onUseSheetId,
    onCreateSheet,
    onResetDefaultSheet,
    onRunRoundTrip,
    onSeedFreshDay1,
    onSeedNearGoalDay3,
    onSeedFull5Day,
    onPreviewTier,
    onClearLogs
  } = ctx;

  if (!isOpen) {
    container.innerHTML = '';
    return;
  }

  // Preserve scroll position across re-renders (e.g., round-trip results)
  const prevDialog = container.querySelector('.admin-dialog');
  const prevScrollTop = prevDialog ? prevDialog.scrollTop : 0;

  const signedIn = isSignedIn();
  const mockMode = isMockSheetsMode();
  const activeId = extractSpreadsheetId(envConfig.sheetId || '');
  const normalizedDefaultId = extractSpreadsheetId(defaultSheetId || '');
  const hasSheet = isValidSheetId(activeId);
  const sheetWebUrl = buildSpreadsheetWebUrl(activeId);
  const isCustomSheet = Boolean(
    envConfig.sheetOverride && activeId && normalizedDefaultId && activeId !== normalizedDefaultId
  );
  const activeSheetLabel = isCustomSheet ? 'Custom Sheet' : 'Default Sheet';
  const showResetDefault = Boolean(
    normalizedDefaultId && (envConfig.sheetOverride || activeId !== normalizedDefaultId)
  );
  const adminLocked = Boolean(ctx.adminLocked || adminBusy || roundTripRunning || provisioning);
  const lockedAttr = adminLocked ? 'disabled' : '';
  const provisionDisabledAttr = (signedIn && !adminLocked) ? '' : 'disabled';
  const sheetToolsDisabled = !(signedIn && hasSheet) || adminLocked;
  const sheetToolsDisabledAttr = sheetToolsDisabled ? 'disabled' : '';

  let badgeHtml = '';
  if (isCustomSheet) {
    badgeHtml = `<span class="admin-env-badge admin-env-custom">Custom Sheet</span>`;
  } else if (hasSheet) {
    badgeHtml = `<span class="admin-env-badge admin-env-default">Default Sheet</span>`;
  }

  let resultHtml = '';
  if (roundTripRunning) {
    resultHtml = `
      <div class="admin-result-box" style="background:var(--surface-soft);color:var(--ink);border:1px solid var(--border-strong);">
        Running live round-trip test against ${escapeHtml(activeSheetLabel)}…
      </div>
    `;
  } else if (roundTripResult) {
    const cls = roundTripResult.ok ? 'admin-result-pass' : 'admin-result-fail';
    const passInline = roundTripResult.ok
      ? ' style="background:var(--surface-soft);color:var(--ink);border:1px solid var(--border-strong);"'
      : '';
    const heading = roundTripResult.ok
      ? `PASS ✓ — Round-trip verified in ${roundTripResult.totalMs}ms`
      : `FAIL — ${roundTripResult.error || 'Round-trip test failed.'}`;
    const stepsHtml = (roundTripResult.steps || [])
      .map(s => `<div style="font-weight:600;margin-top:4px;">${escapeHtml(s)}</div>`)
      .join('');
    resultHtml = `
      <div class="admin-result-box ${cls}"${passInline} role="status">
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
            <h2 id="admin-modal-title" class="section-heading" style="font-size:19px;">Admin Console</h2>
            ${badgeHtml}
          </div>
          <button id="admin-close-btn" type="button" class="btn btn-soft btn-sm tap-spring" ${lockedAttr}>
            &times; Close
          </button>
        </div>

        <section class="admin-section">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
            <div class="admin-section-title">Google Sheet &amp; Auth</div>
            ${mockMode ? `
              <span class="admin-env-badge admin-env-custom" style="font-size:12px;">Local Mock Sheets API</span>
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
              <button id="admin-signout-btn" type="button" class="btn btn-soft btn-sm tap-spring" ${lockedAttr}>
                Signed in &#10003; (Sign out)
              </button>
            ` : `
              <button id="admin-signin-btn" type="button" class="btn btn-primary btn-sm tap-spring" ${lockedAttr}>
                ${provisioning ? 'Signing in…' : 'Sign in with Google'}
              </button>
            `}
            ${!signedIn ? `
              <span class="section-sub" style="margin:0;">
                Sign in with Google to create or sync sheets.
              </span>
            ` : ''}
          </div>

          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px;">
              <label class="field-label" for="admin-sheet-id-input" style="margin-bottom:0;">Active Google Sheet ID or URL</label>
              <a
                id="admin-open-sheet-link"
                href="${escapeHtml(sheetWebUrl || '#')}"
                target="_blank"
                rel="noopener noreferrer"
                class="admin-open-link${hasSheet ? '' : ' hidden'}"
                style="font-size:12px;font-weight:700;color:var(--ink);text-decoration:underline;text-underline-offset:2px;"
              >Open Sheet &#8599;</a>
            </div>
            <input
              id="admin-sheet-id-input"
              type="text"
              class="text-input mono-input"
              value="${escapeHtml(activeId || '')}"
              placeholder="Paste Google Sheet URL or bare Spreadsheet ID"
              autocomplete="off"
              spellcheck="false"
            />
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <button id="admin-save-sheet-id-btn" type="button" class="btn btn-primary btn-sm tap-spring" ${lockedAttr}>
              Use This Sheet
            </button>
            <button
              id="admin-create-sheet-btn"
              type="button"
              class="btn btn-teal btn-sm tap-spring"
              ${provisionDisabledAttr}
            >
              ${provisioning ? 'Creating Sheet…' : '+ Create New Sheet'}
            </button>
            ${showResetDefault ? `
              <button id="admin-reset-default-btn" type="button" class="btn btn-soft btn-sm tap-spring" ${lockedAttr}>
                Reset to Default
              </button>
            ` : ''}
          </div>

          <p class="section-sub" style="margin:0;">
            Overrides apply to this browser only. Everyone else uses the default challenge Sheet.
          </p>
        </section>

        <section class="admin-section">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
            <div class="admin-section-title">Safe Diagnostics &amp; Previews</div>
            ${!signedIn ? `
              <span style="font-size:12px;font-weight:700;color:var(--ink);background:var(--surface-soft);padding:3px 10px;border-radius:999px;border:1px solid var(--border-strong);">
                Sign in with Google to run Sheet tools
              </span>
            ` : ''}
          </div>

          <div class="admin-actions-grid">
            <button
              id="admin-act-roundtrip"
              type="button"
              class="admin-action-card primary-action tap-spring"
              ${sheetToolsDisabledAttr}
            >
              Run Live Round-Trip Test
              <span>Snapshots live Sheet first, writes sentinel, verifies read-back &amp; restores</span>
            </button>

            <div class="admin-action-card" style="cursor:default;">
              Preview Celebration Tiers
              <span>Fire real confetti, Web Audio chime &amp; banner (no Sheet changes)</span>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
                <button type="button" class="btn btn-soft btn-sm tap-spring" data-preview-tier="1">Tier 1</button>
                <button type="button" class="btn btn-soft btn-sm tap-spring" data-preview-tier="2">Tier 2</button>
                <button type="button" class="btn btn-soft btn-sm tap-spring" data-preview-tier="3">Tier 3</button>
                <button type="button" class="btn btn-soft btn-sm tap-spring" data-preview-tier="4">Tier 4</button>
              </div>
            </div>
          </div>

          ${resultHtml}
        </section>

        <section class="admin-section admin-section-danger">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
            <div class="admin-section-title" style="color:var(--danger);">Danger Zone &middot; Overwrites ${escapeHtml(activeSheetLabel)}</div>
            ${adminBusy ? `
              <span style="font-size:12px;font-weight:700;color:var(--danger);">Updating Sheet…</span>
            ` : ''}
          </div>
          <p class="section-sub" style="margin:0;color:var(--ink-soft);">
            These actions overwrite <strong>${escapeHtml(activeSheetLabel)}</strong> for everyone sharing it. Each action asks for confirmation first.
          </p>

          <div class="admin-actions-grid">
            <button
              id="admin-act-fresh"
              type="button"
              class="admin-action-card tap-spring"
              ${sheetToolsDisabledAttr}
            >
              Seed Fresh Day 1 (0 reps)
              <span>Resets logs to empty &amp; opens Day 1</span>
            </button>

            <button
              id="admin-act-neargoal"
              type="button"
              class="admin-action-card tap-spring"
              ${sheetToolsDisabledAttr}
            >
              Seed Near-Goal Day 3
              <span>One tap from Tier 1 / 2 / 3 celebrations</span>
            </button>

            <button
              id="admin-act-full5"
              type="button"
              class="admin-action-card tap-spring"
              ${sheetToolsDisabledAttr}
            >
              Seed Full 5-Day Completion
              <span>Populates all 5 days &amp; opens 5-Day Recap</span>
            </button>

            <button
              id="admin-act-clear"
              type="button"
              class="admin-action-card tap-spring"
              style="color:var(--danger);"
              ${sheetToolsDisabledAttr}
            >
              Clear All Logs &amp; Targets
              <span>Clears Days 1–5 logs, daily targets &amp; start date</span>
            </button>
          </div>
        </section>

        <section class="admin-section">
          <div class="admin-section-title">Recent Sync Inspector</div>
          <div class="sync-table-wrap">
            <table class="sync-table">
              <thead>
                <tr>
                  <th>Time</th>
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

  const nextDialog = container.querySelector('.admin-dialog');
  if (nextDialog && prevScrollTop > 0) {
    nextDialog.scrollTop = prevScrollTop;
  }

  const backdrop = container.querySelector('#admin-backdrop');
  const clientIdInput = container.querySelector('#admin-client-id-input');
  const sheetIdInput = container.querySelector('#admin-sheet-id-input');
  const openSheetLink = container.querySelector('#admin-open-sheet-link');

  backdrop?.addEventListener('click', e => {
    if (e.target === backdrop && !adminLocked) onClose();
  });

  backdrop?.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const focusables = Array.from(
      backdrop.querySelectorAll('.admin-dialog button:not(:disabled), .admin-dialog a[href]:not(.hidden), .admin-dialog input:not(:disabled)')
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  container.querySelector('#admin-close-btn')?.addEventListener('click', onClose);

  container.querySelector('#admin-save-client-id-btn')?.addEventListener('click', () => {
    const val = (clientIdInput?.value || '').trim();
    onSaveClientId(val, { silent: false, rerender: true });
  });

  // Do NOT rerender on blur, otherwise clicking "Save Client ID" / "Sign in" gets swallowed
  clientIdInput?.addEventListener('blur', () => {
    const val = (clientIdInput.value || '').trim();
    if (val !== (envConfig.googleClientId || '')) {
      onSaveClientId(val, { silent: true, rerender: false });
    }
  });

  container.querySelector('#admin-signin-btn')?.addEventListener('click', () => {
    onSignIn((clientIdInput?.value || '').trim());
  });

  container.querySelector('#admin-signout-btn')?.addEventListener('click', () => {
    onSignOut();
  });

  sheetIdInput?.addEventListener('input', () => {
    const extracted = extractSpreadsheetId(sheetIdInput.value || '');
    if (openSheetLink) {
      if (isValidSheetId(extracted)) {
        openSheetLink.href = buildSpreadsheetWebUrl(extracted);
        openSheetLink.classList.remove('hidden');
      } else {
        openSheetLink.classList.add('hidden');
      }
    }
  });

  container.querySelector('#admin-save-sheet-id-btn')?.addEventListener('click', () => {
    onUseSheetId(sheetIdInput?.value || '');
  });

  container.querySelector('#admin-create-sheet-btn')?.addEventListener('click', () => {
    onCreateSheet();
  });

  container.querySelector('#admin-reset-default-btn')?.addEventListener('click', () => {
    onResetDefaultSheet();
  });

  container.querySelector('#admin-act-roundtrip')?.addEventListener('click', () => {
    onRunRoundTrip();
  });

  container.querySelector('#admin-act-fresh')?.addEventListener('click', () => onSeedFreshDay1(activeSheetLabel));
  container.querySelector('#admin-act-neargoal')?.addEventListener('click', () => onSeedNearGoalDay3(activeSheetLabel));
  container.querySelector('#admin-act-full5')?.addEventListener('click', () => onSeedFull5Day(activeSheetLabel));
  container.querySelector('#admin-act-clear')?.addEventListener('click', () => onClearLogs(activeSheetLabel));

  container.querySelectorAll('[data-preview-tier]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tier = Number(btn.getAttribute('data-preview-tier'));
      if (tier >= 1 && tier <= 4) {
        onPreviewTier(tier);
      }
    });
  });
}
