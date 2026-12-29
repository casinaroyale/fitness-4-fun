import {
  escapeHtml,
  formatDayDate,
  getActiveExercisesForParticipant,
  getExerciseProgress,
  getParticipantPalette,
  getPartnerDayGoalsHit,
  getPartnerDayPct,
  hasParticipantTargets,
  isDay5Complete,
  isPartnerDayDone,
  isTeamSyncDay
} from '../state.js';

const RING_RADIUS = 30;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function spawnFloatChip(anchorEl, text, bgColor, textColor) {
  if (!anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') return;
  const rect = anchorEl.getBoundingClientRect();
  const chip = document.createElement('span');
  chip.className = 'float-chip';
  chip.textContent = text;
  chip.setAttribute('aria-hidden', 'true');
  chip.style.position = 'fixed';
  chip.style.left = `${rect.left + rect.width / 2}px`;
  chip.style.top = `${rect.top}px`;
  chip.style.background = bgColor;
  chip.style.color = textColor;
  chip.style.zIndex = '95';
  chip.style.boxShadow = '0 4px 12px rgba(44, 37, 32, 0.14)';
  document.body.appendChild(chip);
  window.setTimeout(() => {
    chip.remove();
  }, 820);
}

function buildRingSvg(cappedPct, rawPct, strokeColor, completed) {
  const offset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, cappedPct)) / 100);
  const label = completed ? '✓' : `${rawPct}%`;
  const textFill = completed ? '#287542' : '#2C2520';
  const fontSize = completed ? 18 : 13;

  return `
    <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true" style="flex-shrink:0;">
      <circle cx="38" cy="38" r="${RING_RADIUS}" fill="${completed ? '#E8F5EC' : 'none'}" stroke="#EFE6DC" stroke-width="7"></circle>
      <circle
        cx="38"
        cy="38"
        r="${RING_RADIUS}"
        fill="none"
        stroke="${strokeColor}"
        stroke-width="7"
        stroke-linecap="round"
        stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}"
        stroke-dashoffset="${offset.toFixed(2)}"
        transform="rotate(-90 38 38)"
        class="ring-transition"
      ></circle>
      <text
        x="38"
        y="38"
        text-anchor="middle"
        dominant-baseline="central"
        font-size="${fontSize}"
        font-weight="800"
        fill="${textFill}"
      >${label}</text>
    </svg>
  `;
}

function renderBannerHtml(ctx, activeDay) {
  const { celebrationBanner, state } = ctx;

  if (celebrationBanner) {
    const title = typeof celebrationBanner === 'string'
      ? celebrationBanner
      : (celebrationBanner.title || 'Wonderful momentum!');
    const sub = typeof celebrationBanner === 'string'
      ? ''
      : (celebrationBanner.sub || celebrationBanner.subtitle || celebrationBanner.message || '');

    return `
      <div class="celebration-banner banner-slide" role="status" aria-live="polite">
        <div>
          <div class="celebration-banner-title">${escapeHtml(title)}</div>
          ${sub ? `<div class="celebration-banner-sub">${escapeHtml(sub)}</div>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${isDay5Complete(state) ? `<button type="button" class="btn btn-primary btn-sm tap-spring" data-action="go-recap">View 5-Day Recap</button>` : ''}
          <button type="button" class="btn btn-soft btn-sm tap-spring" data-action="dismiss-banner">Dismiss</button>
        </div>
      </div>
    `;
  }

  if (isTeamSyncDay(state, activeDay)) {
    const day5Done = activeDay === 5 && isDay5Complete(state);
    return `
      <div class="celebration-banner banner-slide" role="status">
        <div>
          <div class="celebration-banner-title">★ Team Sync Day — Day ${activeDay} complete together!</div>
          <div class="celebration-banner-sub">Everyone showed up and completed all their daily goals. Warm high-fives all around.</div>
        </div>
        ${day5Done ? `<button type="button" class="btn btn-primary btn-sm tap-spring" data-action="go-recap">Celebrate in 5-Day Recap</button>` : ''}
      </div>
    `;
  }

  return '';
}

function renderUndoHtml(lastUndo) {
  if (!lastUndo) return '';
  const desc = lastUndo.label || lastUndo.description || 'Last update saved';
  return `
    <div class="undo-bar banner-slide" role="status" aria-live="polite">
      <span>${escapeHtml(desc)}</span>
      <button type="button" class="btn btn-soft btn-sm tap-spring" data-action="undo">Undo</button>
    </div>
  `;
}

function renderExerciseCard(state, activeDay, participant, ex, glowKey) {
  const prog = getExerciseProgress(state, activeDay, participant.id, ex.key);
  const cardKey = `${activeDay}-${participant.id}-${ex.key}`;
  const isGlowing = glowKey === cardKey;
  const remaining = Math.max(0, prog.target - prog.count);
  const ringColor = prog.completed ? '#3DA35D' : ex.color;

  const hintText = prog.completed
    ? (prog.bonus > 0
      ? `Goal hit with +${prog.bonus} bonus rep${prog.bonus === 1 ? '' : 's'}!`
      : 'Daily goal complete — extra reps count as bonus!')
    : `${remaining} more to reach today's goal`;

  return `
    <article
      class="exercise-card ${prog.completed ? 'is-complete' : ''} ${isGlowing ? 'card-glow' : ''}"
      data-card-key="${escapeHtml(cardKey)}"
      data-pid="${escapeHtml(participant.id)}"
      data-exercise="${escapeHtml(ex.key)}"
    >
      <div class="exercise-top">
        ${buildRingSvg(prog.cappedPct, prog.pct, ringColor, prog.completed)}
        <div class="exercise-meta">
          <div class="exercise-title-row">
            <span aria-hidden="true">${ex.icon}</span>
            <span class="exercise-name">${escapeHtml(ex.label)}</span>
            ${prog.completed ? `<span class="hit-stamp stamp-pop">Hit! ✓</span>` : ''}
            ${prog.bonus > 0 ? `<span class="bonus-stamp stamp-pop">+${prog.bonus} bonus</span>` : ''}
          </div>
          <div class="rep-readout-row" data-readout-wrap="${escapeHtml(cardKey)}">
            <button
              type="button"
              class="rep-edit-trigger tabular"
              data-action="start-edit"
              data-pid="${escapeHtml(participant.id)}"
              data-exercise="${escapeHtml(ex.key)}"
              data-count="${prog.count}"
              data-label="${escapeHtml(ex.label)}"
              title="Click to edit exact total"
              aria-label="Edit ${escapeHtml(participant.name)} ${escapeHtml(ex.label)} total, currently ${prog.count}"
            >${prog.count}</button>
            <span class="rep-target-label tabular">/ ${prog.target}</span>
          </div>
          <div class="exercise-hint ${prog.completed ? 'done' : ''}">${escapeHtml(hintText)}</div>
        </div>
      </div>

      <div class="quick-add-row">
        ${[1, 5, 10].map(step => `
          <button
            type="button"
            class="qa-btn tap-spring"
            style="background:${ex.soft};color:${ex.dark};"
            data-action="quick-add"
            data-pid="${escapeHtml(participant.id)}"
            data-exercise="${escapeHtml(ex.key)}"
            data-delta="${step}"
            data-color="${ex.color}"
            aria-label="Add ${step} ${escapeHtml(ex.label)} for ${escapeHtml(participant.name)}"
          >+${step}</button>
        `).join('')}

        <form
          class="custom-add-wrap"
          data-action="custom-add-form"
          data-pid="${escapeHtml(participant.id)}"
          data-exercise="${escapeHtml(ex.key)}"
          data-color="${ex.color}"
        >
          <input
            type="number"
            min="1"
            step="1"
            inputmode="numeric"
            class="custom-add-input tabular"
            style="width:82px;min-width:82px;"
            placeholder="Custom"
            aria-label="Custom reps to add for ${escapeHtml(participant.name)} ${escapeHtml(ex.label)}"
          />
          <button
            type="submit"
            class="qa-btn tap-spring"
            style="background:var(--surface-soft);color:var(--ink);padding:7px 10px;min-width:0;"
          >Add</button>
        </form>

        <button
          type="button"
          class="qa-btn qa-btn-nudge tap-spring"
          data-action="quick-add"
          data-pid="${escapeHtml(participant.id)}"
          data-exercise="${escapeHtml(ex.key)}"
          data-delta="-1"
          data-color="#6E6259"
          ${prog.count <= 0 ? 'disabled' : ''}
          aria-label="Subtract 1 ${escapeHtml(ex.label)} for ${escapeHtml(participant.name)}"
        >&minus;1</button>
      </div>
    </article>
  `;
}

function renderParticipantColumn(ctx, p, activeMobileId) {
  const { state, activeDay, glowKey } = ctx;
  const pal = getParticipantPalette(p);
  const activeExercises = getActiveExercisesForParticipant(p);
  const totalGoals = activeExercises.length;
  const configured = totalGoals > 0;
  const pct = configured ? getPartnerDayPct(state, activeDay, p.id) : 0;
  const goalsHit = configured ? getPartnerDayGoalsHit(state, activeDay, p.id) : 0;
  const isDone = configured && isPartnerDayDone(state, activeDay, p.id);
  const initial = (p.name || '?').trim().charAt(0).toUpperCase() || '?';
  const mobileHidden = p.id !== activeMobileId ? 'mobile-hidden' : '';

  let statusText = 'Set daily targets to start logging';
  if (configured) {
    if (isDone) statusText = 'All daily goals complete!';
    else if (goalsHit > 0) statusText = `${goalsHit} of ${totalGoals} goals hit today`;
    else if (pct > 0) statusText = 'In motion — keep your steady pace';
    else statusText = 'Ready whenever you are';
  }

  return `
    <section
      class="participant-col ${mobileHidden}"
      style="background:${pal.soft};border-color:${pal.border};"
      data-participant-id="${escapeHtml(p.id)}"
    >
      <div class="participant-header">
        <div class="participant-identity">
          <div class="avatar-circle" style="background:${pal.color};" aria-hidden="true">${escapeHtml(initial)}</div>
          <div style="min-width:0;">
            <div class="participant-name">${escapeHtml(p.name)}</div>
            <div class="participant-status">${escapeHtml(statusText)}</div>
          </div>
        </div>
        <span class="goals-badge tabular" style="color:${isDone ? 'var(--complete-dark)' : pal.dark};border-color:${isDone ? '#B7DEC2' : pal.border};">
          ${configured ? (isDone ? `${totalGoals}/${totalGoals} ✓` : `${goalsHit}/${totalGoals}`) : 'Setup'}
        </span>
      </div>

      ${configured ? `
        <div class="progress-track" aria-label="${escapeHtml(p.name)} Day ${activeDay} progress: ${pct}%">
          <div class="progress-fill bar-transition" style="width:${pct}%;background:${isDone ? '#3DA35D' : pal.color};"></div>
        </div>
        <div class="stack-sm">
          ${activeExercises.map(ex => renderExerciseCard(state, activeDay, p, ex, glowKey)).join('')}
        </div>
      ` : `
        <div class="empty-target-box">
          <div style="font-weight:800;font-size:15px;color:var(--ink);">No daily targets set for ${escapeHtml(p.name)} yet</div>
          <p class="section-sub" style="margin:0;max-width:300px;">
            Pick the daily Pushups, Pullups, and Squats targets that feel right for you before logging Day ${activeDay}.
          </p>
          <button
            type="button"
            class="btn btn-primary btn-sm tap-spring"
            data-action="go-setup"
            data-pid="${escapeHtml(p.id)}"
          >Set ${escapeHtml(p.name)}'s Targets</button>
        </div>
      `}
    </section>
  `;
}

export function renderTrackerView(container, ctx) {
  const { state, activeDay } = ctx;
  const participants = state.participants || [];
  const activeMobileId = participants.some(p => p.id === ctx.activeMobileParticipantId)
    ? ctx.activeMobileParticipantId
    : (participants[0]?.id || '');

  const dayPillsHtml = [1, 2, 3, 4, 5].map(d => {
    const dateLabel = formatDayDate(state.startDate, d);
    const syncDay = isTeamSyncDay(state, d);
    const dotsHtml = participants.map(p => {
      const pal = getParticipantPalette(p);
      const configured = hasParticipantTargets(p);
      if (!configured) {
        return `<span class="day-dot" style="background:transparent;border:1.5px dashed #CBBCAE;" title="${escapeHtml(p.name)}: targets unset"></span>`;
      }
      const done = isPartnerDayDone(state, d, p.id);
      const pct = getPartnerDayPct(state, d, p.id);
      if (done) {
        return `<span class="day-dot" style="background:${pal.color};" title="${escapeHtml(p.name)}: Day ${d} complete"></span>`;
      }
      if (pct > 0) {
        return `<span class="day-dot" style="background:${pal.soft};border:1.5px solid ${pal.color};" title="${escapeHtml(p.name)}: ${pct}%"></span>`;
      }
      return `<span class="day-dot" style="background:#E2D6CA;" title="${escapeHtml(p.name)}: not started"></span>`;
    }).join('');

    return `
      <button
        type="button"
        class="day-pill tap-spring ${d === activeDay ? 'active' : ''}"
        data-action="select-day"
        data-day="${d}"
        aria-pressed="${d === activeDay ? 'true' : 'false'}"
      >
        <span class="day-pill-label">
          Day ${d}
          ${syncDay ? `<span class="sync-star" aria-label="Team Sync Day" title="Team Sync Day">★</span>` : ''}
        </span>
        ${dateLabel ? `<span class="day-pill-date">${escapeHtml(dateLabel)}</span>` : ''}
        <span class="day-dots" aria-hidden="true">${dotsHtml}</span>
      </button>
    `;
  }).join('');

  const mobileTabsHtml = participants.map(p => {
    const pal = getParticipantPalette(p);
    const active = p.id === activeMobileId;
    const configured = hasParticipantTargets(p);
    const done = configured && isPartnerDayDone(state, activeDay, p.id);
    const pct = configured ? getPartnerDayPct(state, activeDay, p.id) : 0;
    const badge = !configured ? '' : (done ? ' ✓' : ` · ${pct}%`);

    return `
      <button
        type="button"
        class="partner-tab-btn tap-spring ${active ? 'active' : ''}"
        style="${active ? `color:${pal.dark};` : ''}"
        data-action="select-mobile-participant"
        data-pid="${escapeHtml(p.id)}"
        aria-pressed="${active ? 'true' : 'false'}"
      >${escapeHtml(p.name)}${badge}</button>
    `;
  }).join('');

  const cheerStripHtml = participants.map(p => {
    const pal = getParticipantPalette(p);
    const totalGoals = getActiveExercisesForParticipant(p).length;
    const configured = totalGoals > 0;
    const goalsHit = configured ? getPartnerDayGoalsHit(state, activeDay, p.id) : 0;
    const done = configured && isPartnerDayDone(state, activeDay, p.id);
    return `
      <button
        type="button"
        class="cheer-chip tap-spring"
        style="border-color:${done ? '#B7DEC2' : pal.border};background:${done ? 'var(--complete-soft)' : pal.soft};color:${done ? 'var(--complete-dark)' : pal.dark};"
        data-action="select-mobile-participant"
        data-pid="${escapeHtml(p.id)}"
      >
        <span style="width:8px;height:8px;border-radius:50%;background:${pal.color};flex-shrink:0;"></span>
        <span>${escapeHtml(p.name)}</span>
        <span class="tabular" style="opacity:0.85;">${configured ? (done ? `${totalGoals}/${totalGoals} ★` : `${goalsHit}/${totalGoals}`) : 'Setup'}</span>
      </button>
    `;
  }).join('');

  container.innerHTML = `
    <div class="stack-lg">
      <div class="tracker-top-row">
        <div class="day-strip" role="group" aria-label="Select challenge day">
          ${dayPillsHtml}
        </div>
        <button type="button" class="btn btn-soft btn-sm tap-spring" data-action="go-recap">5-Day Recap &rarr;</button>
      </div>

      ${renderBannerHtml(ctx, activeDay)}
      ${renderUndoHtml(ctx.lastUndo)}

      <div class="mobile-switcher">
        <div class="partner-tabs-scroll" role="tablist" aria-label="Switch participant">
          ${mobileTabsHtml}
        </div>
        <div class="cheer-strip" aria-label="Everyone's Day ${activeDay} progress">
          <span style="font-weight:700;color:var(--muted);">Everyone&rsquo;s Day ${activeDay}:</span>
          ${cheerStripHtml}
        </div>
      </div>

      <div class="participants-grid">
        ${participants.map(p => renderParticipantColumn(ctx, p, activeMobileId)).join('')}
      </div>
    </div>
  `;

  // Wire events cleanly using delegation on container
  container.onclick = (e) => {
    const target = e.target.closest('[data-action]');
    if (!target || !container.contains(target)) return;
    const action = target.dataset.action;

    if (action === 'select-day') {
      const day = Number(target.dataset.day);
      if (day >= 1 && day <= 5 && ctx.onSelectDay) ctx.onSelectDay(day);
      return;
    }

    if (action === 'select-mobile-participant') {
      const pid = target.dataset.pid;
      if (pid && ctx.onSelectMobileParticipant) ctx.onSelectMobileParticipant(pid);
      return;
    }

    if (action === 'go-recap') {
      if (ctx.onGoToRecap) ctx.onGoToRecap();
      return;
    }

    if (action === 'go-setup') {
      if (ctx.onGoToSetup) ctx.onGoToSetup(target.dataset.pid);
      return;
    }

    if (action === 'dismiss-banner') {
      if (ctx.onDismissBanner) ctx.onDismissBanner();
      return;
    }

    if (action === 'undo') {
      if (ctx.onUndo) ctx.onUndo();
      return;
    }

    if (action === 'quick-add') {
      if (target.disabled) return;
      const pid = target.dataset.pid;
      const exercise = target.dataset.exercise;
      const delta = Number(target.dataset.delta);
      const color = target.dataset.color || '#2C2520';
      if (!Number.isFinite(delta) || delta === 0) return;

      const label = delta > 0 ? `+${delta}` : '−1';
      spawnFloatChip(
        target,
        label,
        delta > 0 ? color : '#F6EDE4',
        delta > 0 ? '#FFFFFF' : '#4F453E'
      );

      if (ctx.onUpdateReps) {
        ctx.onUpdateReps({
          day: activeDay,
          participantId: pid,
          exercise,
          delta,
          anchorEl: target
        });
      }
      return;
    }

    if (action === 'start-edit') {
      const pid = target.dataset.pid;
      const exercise = target.dataset.exercise;
      const currentVal = Number(target.dataset.count) || 0;
      const label = target.dataset.label || exercise;
      const wrap = target.parentElement;
      if (!wrap) return;

      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.step = '1';
      input.inputMode = 'numeric';
      input.className = 'inline-total-input tabular';
      input.value = String(currentVal);
      input.setAttribute('aria-label', `Exact total for ${label}`);

      target.replaceWith(input);
      input.focus();
      input.select();

      let done = false;
      const cancel = () => {
        if (done) return;
        done = true;
        input.replaceWith(target);
      };
      const commit = () => {
        if (done) return;
        done = true;
        const raw = input.value.trim();
        const parsed = raw === '' ? currentVal : Math.max(0, Math.floor(Number(raw)));
        if (!Number.isFinite(parsed) || parsed === currentVal) {
          input.replaceWith(target);
          return;
        }
        if (ctx.onUpdateReps) {
          ctx.onUpdateReps({
            day: activeDay,
            participantId: pid,
            exercise,
            exactValue: parsed,
            anchorEl: wrap
          });
        }
      };

      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') {
          ke.preventDefault();
          commit();
        } else if (ke.key === 'Escape') {
          ke.preventDefault();
          cancel();
        }
      });
      input.addEventListener('blur', commit);
    }
  };

  container.onsubmit = (e) => {
    const form = e.target.closest('form[data-action="custom-add-form"]');
    if (!form || !container.contains(form)) return;
    e.preventDefault();
    const input = form.querySelector('.custom-add-input');
    const submitBtn = form.querySelector('button[type="submit"]');
    if (!input) return;
    const raw = input.value.trim();
    const delta = Math.floor(Number(raw));
    if (!raw || !Number.isFinite(delta) || delta <= 0) {
      input.focus();
      return;
    }

    const pid = form.dataset.pid;
    const exercise = form.dataset.exercise;
    const color = form.dataset.color || '#2C2520';

    spawnFloatChip(submitBtn || input, `+${delta}`, color, '#FFFFFF');
    input.value = '';

    if (ctx.onUpdateReps) {
      ctx.onUpdateReps({
        day: activeDay,
        participantId: pid,
        exercise,
        delta,
        anchorEl: submitBtn || input
      });
    }
  };
}
