import {
  MAX_DAILY_REPS,
  escapeHtml,
  formatDayDate,
  getActiveExercisesForParticipant,
  getChallengeDayInfo,
  getExerciseProgress,
  getParticipantPalette,
  getPartnerDayGoalsHit,
  getPartnerDayPct,
  hasParticipantTargets,
  isDay5Complete,
  isPartnerDayDone,
  isTeamSyncDay,
  renderExerciseIcon
} from '../state.js';

const RING_RADIUS = 30;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function prefersReducedMotion() {
  try {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function spawnFloatChip(anchorEl, text, bgColor, textColor) {
  if (prefersReducedMotion()) return;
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
  chip.style.boxShadow = '0 4px 12px rgba(44, 37, 32, 0.16)';
  document.body.appendChild(chip);
  window.setTimeout(() => {
    chip.remove();
  }, 820);
}

function getExerciseHint(prog) {
  if (prog.completed) {
    if (prog.bonus > 0) {
      return `+${prog.bonus} bonus rep${prog.bonus === 1 ? '' : 's'} above goal`;
    }
    return 'Daily goal complete';
  }
  const remaining = Math.max(0, (prog.target || 0) - prog.count);
  return `${remaining} left`;
}

function getParticipantStatusText(configured, isDone, goalsHit, totalGoals, pct) {
  if (!configured) return 'Set daily targets to start logging';
  if (isDone) return 'All daily goals complete!';
  if (goalsHit > 0) return `${goalsHit} of ${totalGoals} goals hit today`;
  if (pct > 0) return 'In motion — keep your steady pace';
  return 'Ready whenever you are';
}

function getPartnerTabStatusText(configured, isDone, goalsHit, totalGoals) {
  if (!configured) return 'Setup';
  if (isDone) return '✓';
  return `${goalsHit}/${totalGoals}`;
}

const LIGHT_AVATAR_COLORS = new Set(['#F2B538', '#E09619', '#D98E14']);

function getAvatarInk(colorHex) {
  return LIGHT_AVATAR_COLORS.has(String(colorHex || '').toUpperCase()) ? '#22201D' : '#FFFFFF';
}

function buildRingSvg(cappedPct, rawPct, strokeColor, completed) {
  const offset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, cappedPct)) / 100);
  const label = completed ? '✓' : `${rawPct}%`;
  const textFill = completed ? '#1D6F3A' : '#22201D';
  const fontSize = completed ? 18 : 13;

  return `
    <svg data-role="ring-svg" width="76" height="76" viewBox="0 0 76 76" aria-hidden="true" style="flex-shrink:0;">
      <circle data-role="ring-bg" cx="38" cy="38" r="${RING_RADIUS}" fill="${completed ? '#E4F4E9' : 'none'}" stroke="#E6E1D8" stroke-width="7"></circle>
      <circle
        data-role="ring-arc"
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
        data-role="ring-text"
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

function buildCardBadgeHtml(prog, animate = false) {
  const pop = animate ? ' stamp-pop' : '';
  if (prog.completed && prog.bonus > 0) {
    return `<span class="bonus-stamp${pop}">+${prog.bonus} bonus</span>`;
  }
  if (prog.completed) {
    return `<span class="hit-stamp${pop}">Goal hit!</span>`;
  }
  return '';
}

function buildDayDotsHtml(state, d) {
  return (state.participants || []).map(p => {
    const pal = getParticipantPalette(p);
    const configured = hasParticipantTargets(p);
    if (!configured) {
      return `<span class="day-dot" style="background:transparent;border:1.5px dashed #A8A095;" title="${escapeHtml(p.name)}: targets unset"></span>`;
    }
    const done = isPartnerDayDone(state, d, p.id);
    const pct = getPartnerDayPct(state, d, p.id);
    if (done) {
      return `<span class="day-dot" style="background:${pal.color};" title="${escapeHtml(p.name)}: Day ${d} complete"></span>`;
    }
    if (pct > 0) {
      return `<span class="day-dot" style="background:${pal.soft};border:1.5px solid ${pal.color};" title="${escapeHtml(p.name)}: ${pct}%"></span>`;
    }
    return `<span class="day-dot" style="background:#DDD7CC;" title="${escapeHtml(p.name)}: not started"></span>`;
  }).join('');
}

function computeBannerState(ctx, activeDay) {
  const { celebrationBanner, state, dismissedSyncDays } = ctx;

  if (celebrationBanner) {
    const title = typeof celebrationBanner === 'string'
      ? celebrationBanner
      : (celebrationBanner.title || 'Wonderful momentum!');
    const sub = typeof celebrationBanner === 'string'
      ? ''
      : (celebrationBanner.sub || celebrationBanner.subtitle || celebrationBanner.message || '');
    const ctaLabel = (typeof celebrationBanner === 'object' && celebrationBanner.ctaLabel)
      ? celebrationBanner.ctaLabel
      : 'View 5-Day Recap';
    const showRecap = Boolean(celebrationBanner?.ctaLabel) || isDay5Complete(state);
    const sig = `celebration|${title}|${sub}|${showRecap}|${ctaLabel}`;
    const html = `
      <div class="celebration-banner banner-slide" role="status" aria-live="polite">
        <div>
          <div class="celebration-banner-title">${escapeHtml(title)}</div>
          ${sub ? `<div class="celebration-banner-sub">${escapeHtml(sub)}</div>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${showRecap ? `<button type="button" class="btn btn-primary btn-sm tap-spring" data-action="go-recap">${escapeHtml(ctaLabel)}</button>` : ''}
          <button type="button" class="btn btn-soft btn-sm tap-spring" data-action="dismiss-banner">Dismiss</button>
        </div>
      </div>
    `;
    return { sig, html };
  }

  if (isTeamSyncDay(state, activeDay) && !dismissedSyncDays?.has?.(activeDay)) {
    const day5Done = activeDay === 5 && isDay5Complete(state);
    const sig = `teamsync|${activeDay}|${day5Done}`;
    const html = `
      <div class="celebration-banner banner-slide" role="status">
        <div>
          <div class="celebration-banner-title">★ Team Sync Day — Day ${activeDay} complete together!</div>
          <div class="celebration-banner-sub">Everyone showed up and completed all their daily goals. Warm high-fives all around.</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${day5Done ? `<button type="button" class="btn btn-primary btn-sm tap-spring" data-action="go-recap">Celebrate in 5-Day Recap</button>` : ''}
          <button type="button" class="btn btn-soft btn-sm tap-spring" data-action="dismiss-banner">Dismiss</button>
        </div>
      </div>
    `;
    return { sig, html };
  }

  return { sig: 'none', html: '' };
}

function renderExerciseCard(state, activeDay, participant, ex, glowKey) {
  const prog = getExerciseProgress(state, activeDay, participant.id, ex.key);
  const cardKey = `${activeDay}-${participant.id}-${ex.key}`;
  const isGlowing = glowKey === cardKey;
  const ringColor = prog.completed ? '#2E9A54' : ex.color;
  const hintText = getExerciseHint(prog);
  const drawerId = `custom-drawer-${escapeHtml(cardKey)}`;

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
            ${renderExerciseIcon(ex.key, 26)}
            <span class="exercise-name">${escapeHtml(ex.label)}</span>
            <span data-role="badge-slot">${buildCardBadgeHtml(prog, false)}</span>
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
              title="Tap to edit exact total"
              aria-label="Edit ${escapeHtml(participant.name)} ${escapeHtml(ex.label)} total, currently ${prog.count}"
            ><span data-role="rep-count">${prog.count}</span><span class="rep-edit-icon" aria-hidden="true">&#9998;</span></button>
            <span class="rep-target-label tabular">/ ${prog.target}</span>
          </div>
          <div data-role="exercise-hint" class="exercise-hint ${prog.completed ? 'done' : ''}">${escapeHtml(hintText)}</div>
        </div>
      </div>

      <div class="quick-add-row">
        ${[1, 5, 10].map(step => `
          <button
            type="button"
            class="qa-btn tap-spring"
            style="background:${ex.soft};color:${ex.dark};border-color:${ex.color}44;border-bottom-color:${ex.color};"
            data-action="quick-add"
            data-pid="${escapeHtml(participant.id)}"
            data-exercise="${escapeHtml(ex.key)}"
            data-delta="${step}"
            data-color="${ex.dark}"
            aria-label="Add ${step} ${escapeHtml(ex.label)} for ${escapeHtml(participant.name)}"
          >+${step}</button>
        `).join('')}

        <button
          type="button"
          class="qa-btn qa-btn-custom tap-spring"
          data-action="toggle-custom"
          aria-expanded="false"
          aria-controls="${drawerId}"
          aria-label="Add custom ${escapeHtml(ex.label)} reps for ${escapeHtml(participant.name)}"
        >+&hellip;</button>

        <button
          type="button"
          class="qa-btn qa-btn-nudge tap-spring"
          data-action="quick-add"
          data-pid="${escapeHtml(participant.id)}"
          data-exercise="${escapeHtml(ex.key)}"
          data-delta="-1"
          data-color="#4F453E"
          ${prog.count <= 0 ? 'disabled' : ''}
          aria-label="Subtract 1 ${escapeHtml(ex.label)} for ${escapeHtml(participant.name)}"
        >&minus;1</button>
      </div>

      <form
        id="${drawerId}"
        class="custom-add-drawer hidden"
        data-action="custom-add-form"
        data-pid="${escapeHtml(participant.id)}"
        data-exercise="${escapeHtml(ex.key)}"
        data-color="${ex.dark}"
      >
        <input
          type="number"
          min="1"
          max="${MAX_DAILY_REPS}"
          step="1"
          inputmode="numeric"
          class="custom-add-input text-input tabular"
          placeholder="Enter reps"
          aria-label="Custom reps to add for ${escapeHtml(participant.name)} ${escapeHtml(ex.label)}"
        />
        <button type="submit" class="btn btn-primary btn-sm tap-spring" style="min-height:44px;padding:8px 16px;">Add</button>
      </form>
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
  const statusText = getParticipantStatusText(configured, isDone, goalsHit, totalGoals, pct);

  return `
    <section
      class="participant-col ${mobileHidden}"
      style="background:${pal.soft};border-color:${pal.border};"
      data-participant-id="${escapeHtml(p.id)}"
    >
      <div class="participant-header">
        <div class="participant-identity">
          <div class="avatar-circle" style="background:${pal.color};color:${getAvatarInk(pal.color)};" aria-hidden="true">${escapeHtml(initial)}</div>
          <div style="min-width:0;">
            <div class="participant-name">${escapeHtml(p.name)}</div>
            <div data-role="participant-status" class="participant-status">${escapeHtml(statusText)}</div>
          </div>
        </div>
        <span
          data-role="goals-badge"
          class="goals-badge tabular"
          style="color:${isDone ? 'var(--complete-dark)' : pal.dark};background:${isDone ? 'var(--complete-soft)' : 'var(--surface)'};border-color:${isDone ? '#B8DFC5' : pal.border};"
        >
          ${configured ? (isDone ? `${totalGoals}/${totalGoals} ✓` : `${goalsHit}/${totalGoals}`) : 'Setup'}
        </span>
      </div>

      ${configured ? `
        <div
          data-role="progress-track"
          class="progress-track"
          role="progressbar"
          aria-label="${escapeHtml(p.name)} Day ${activeDay} progress"
          aria-valuenow="${pct}"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <div data-role="progress-fill" class="progress-fill bar-transition" style="width:${pct}%;background:${isDone ? '#2E9A54' : pal.color};"></div>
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

export function patchTrackerView(container, ctx, meta = {}) {
  const { state, activeDay, glowKey } = ctx;
  const { participantId, exercise, prevCompleted = false, prevBonus = 0, autoFilledStartDate = false } = meta;
  if (!participantId || !exercise) return false;

  const participant = (state.participants || []).find(p => p.id === participantId);
  if (!participant) return false;
  const activeExercises = getActiveExercisesForParticipant(participant);
  const exMeta = activeExercises.find(e => e.key === exercise);
  if (!exMeta) return false;

  const cardKey = `${activeDay}-${participantId}-${exercise}`;
  const card = container.querySelector(`.exercise-card[data-card-key="${CSS.escape(cardKey)}"]`);
  const col = container.querySelector(`.participant-col[data-participant-id="${CSS.escape(participantId)}"]`);
  if (!card || !col) return false;

  const prog = getExerciseProgress(state, activeDay, participantId, exercise);
  const ringColor = prog.completed ? '#2E9A54' : exMeta.color;
  const offset = RING_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, prog.cappedPct)) / 100);

  // 1. Update card completion & glow
  card.classList.toggle('is-complete', prog.completed);
  card.classList.remove('card-glow');
  if (glowKey === cardKey) {
    void card.offsetWidth;
    card.classList.add('card-glow');
  }

  // 2. Update SVG ring smoothly (CSS transitions fire!)
  const ringBg = card.querySelector('[data-role="ring-bg"]');
  const ringArc = card.querySelector('[data-role="ring-arc"]');
  const ringText = card.querySelector('[data-role="ring-text"]');
  if (ringBg) ringBg.setAttribute('fill', prog.completed ? '#E4F4E9' : 'none');
  if (ringArc) {
    ringArc.setAttribute('stroke', ringColor);
    ringArc.setAttribute('stroke-dashoffset', offset.toFixed(2));
  }
  if (ringText) {
    ringText.textContent = prog.completed ? '✓' : `${prog.pct}%`;
    ringText.setAttribute('font-size', prog.completed ? '18' : '13');
    ringText.setAttribute('fill', prog.completed ? '#1D6F3A' : '#22201D');
  }

  // 3. Update single-slot badge (animate ONLY when newly appearing or upgrading)
  const badgeSlot = card.querySelector('[data-role="badge-slot"]');
  if (badgeSlot) {
    const newlyCompleted = !prevCompleted && prog.completed;
    const newlyBonus = prog.completed && prog.bonus > 0 && prevBonus === 0;
    badgeSlot.innerHTML = buildCardBadgeHtml(prog, newlyCompleted || newlyBonus);
  }

  // 4. Update count trigger, hint, and -1 disabled state
  const editBtn = card.querySelector('[data-action="start-edit"]');
  const countSpan = card.querySelector('[data-role="rep-count"]');
  if (!editBtn || !countSpan) return false;
  countSpan.textContent = String(prog.count);
  editBtn.dataset.count = String(prog.count);
  editBtn.setAttribute('aria-label', `Edit ${participant.name} ${exMeta.label} total, currently ${prog.count}`);
  const hintEl = card.querySelector('[data-role="exercise-hint"]');
  if (hintEl) {
    hintEl.textContent = getExerciseHint(prog);
    hintEl.classList.toggle('done', prog.completed);
  }
  const minusBtn = card.querySelector('[data-action="quick-add"][data-delta="-1"]');
  if (minusBtn) minusBtn.disabled = prog.count <= 0;

  // 5. Update participant column header, badge, and progress bar
  const pal = getParticipantPalette(participant);
  const totalGoals = activeExercises.length;
  const pct = getPartnerDayPct(state, activeDay, participantId);
  const goalsHit = getPartnerDayGoalsHit(state, activeDay, participantId);
  const isDone = isPartnerDayDone(state, activeDay, participantId);

  const statusEl = col.querySelector('[data-role="participant-status"]');
  if (statusEl) statusEl.textContent = getParticipantStatusText(true, isDone, goalsHit, totalGoals, pct);

  const goalsBadge = col.querySelector('[data-role="goals-badge"]');
  if (goalsBadge) {
    goalsBadge.textContent = isDone ? `${totalGoals}/${totalGoals} ✓` : `${goalsHit}/${totalGoals}`;
    goalsBadge.style.color = isDone ? 'var(--complete-dark)' : pal.dark;
    goalsBadge.style.background = isDone ? 'var(--complete-soft)' : 'var(--surface)';
    goalsBadge.style.borderColor = isDone ? '#B8DFC5' : pal.border;
  }

  const progTrack = col.querySelector('[data-role="progress-track"]');
  const progFill = col.querySelector('[data-role="progress-fill"]');
  if (progTrack) progTrack.setAttribute('aria-valuenow', String(pct));
  if (progFill) {
    progFill.style.width = `${pct}%`;
    progFill.style.background = isDone ? '#2E9A54' : pal.color;
  }

  // 6. Update mobile partner tab status
  const mobileTabStatus = container.querySelector(`.partner-tab-btn[data-pid="${CSS.escape(participantId)}"] [data-role="tab-status"]`);
  if (mobileTabStatus) {
    mobileTabStatus.textContent = getPartnerTabStatusText(true, isDone, goalsHit, totalGoals);
    mobileTabStatus.style.color = isDone ? 'var(--complete-dark)' : 'inherit';
  }

  // 7. Update active day pill dots & sync star (and dates if autoFilledStartDate changed)
  const dayPill = container.querySelector(`.day-pill[data-day="${activeDay}"]`);
  if (dayPill) {
    const dotsWrap = dayPill.querySelector('.day-dots');
    if (dotsWrap) dotsWrap.innerHTML = buildDayDotsHtml(state, activeDay);
    const labelWrap = dayPill.querySelector('.day-pill-label');
    if (labelWrap) {
      const syncDay = isTeamSyncDay(state, activeDay);
      const existingStar = labelWrap.querySelector('.sync-star');
      if (syncDay && !existingStar) {
        const star = document.createElement('span');
        star.className = 'sync-star';
        star.setAttribute('aria-label', 'Team Sync Day');
        star.title = 'Team Sync Day';
        star.textContent = '★';
        labelWrap.appendChild(star);
      } else if (!syncDay && existingStar) {
        existingStar.remove();
      }
    }
  }

  if (autoFilledStartDate) {
    const dayInfo = getChallengeDayInfo(state.startDate);
    for (let d = 1; d <= 5; d += 1) {
      const pill = container.querySelector(`.day-pill[data-day="${d}"]`);
      if (!pill) continue;
      const dateStr = formatDayDate(state.startDate, d);
      let dateEl = pill.querySelector('.day-pill-date');
      if (dateStr) {
        if (!dateEl) {
          dateEl = document.createElement('span');
          dateEl.className = 'day-pill-date';
          const dots = pill.querySelector('.day-dots');
          pill.insertBefore(dateEl, dots || null);
        }
        dateEl.textContent = dateStr;
      } else if (dateEl) {
        dateEl.remove();
      }
      const existingToday = pill.querySelector('.day-pill-today');
      if (dayInfo.todayDay === d && !existingToday) {
        const tag = document.createElement('span');
        tag.className = 'day-pill-today';
        tag.textContent = 'Today';
        const label = pill.querySelector('.day-pill-label');
        label?.insertAdjacentElement('afterend', tag);
      } else if (dayInfo.todayDay !== d && existingToday) {
        existingToday.remove();
      }
    }
  }

  // 8. Update banner slot ONLY if banner content changed (avoids re-sliding banner)
  const bannerSlot = container.querySelector('[data-banner-slot]');
  if (bannerSlot) {
    const nextBanner = computeBannerState(ctx, activeDay);
    if (bannerSlot.dataset.bannerSig !== nextBanner.sig) {
      bannerSlot.dataset.bannerSig = nextBanner.sig;
      bannerSlot.innerHTML = nextBanner.html;
    }
  }

  return true;
}

export function renderTrackerView(container, ctx) {
  const { state, activeDay } = ctx;
  const participants = state.participants || [];
  const activeMobileId = participants.some(p => p.id === ctx.activeMobileParticipantId)
    ? ctx.activeMobileParticipantId
    : (participants[0]?.id || '');
  const dayInfo = getChallengeDayInfo(state.startDate);

  const dayPillsHtml = [1, 2, 3, 4, 5].map(d => {
    const dateLabel = formatDayDate(state.startDate, d);
    const syncDay = isTeamSyncDay(state, d);
    const isToday = dayInfo.todayDay === d;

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
        ${isToday ? `<span class="day-pill-today">Today</span>` : ''}
        ${dateLabel ? `<span class="day-pill-date">${escapeHtml(dateLabel)}</span>` : ''}
        <span class="day-dots" aria-hidden="true">${buildDayDotsHtml(state, d)}</span>
      </button>
    `;
  }).join('');

  const mobileTabsHtml = participants.map(p => {
    const pal = getParticipantPalette(p);
    const active = p.id === activeMobileId;
    const totalGoals = getActiveExercisesForParticipant(p).length;
    const configured = totalGoals > 0;
    const goalsHit = configured ? getPartnerDayGoalsHit(state, activeDay, p.id) : 0;
    const done = configured && isPartnerDayDone(state, activeDay, p.id);
    const statusLabel = getPartnerTabStatusText(configured, done, goalsHit, totalGoals);

    return `
      <button
        type="button"
        class="partner-tab-btn tap-spring ${active ? 'active' : ''}"
        style="${active ? `color:${pal.dark};` : ''}"
        data-action="select-mobile-participant"
        data-pid="${escapeHtml(p.id)}"
        aria-pressed="${active ? 'true' : 'false'}"
      >
        <span class="partner-tab-dot" style="background:${pal.color};" aria-hidden="true"></span>
        <span>${escapeHtml(p.name)}</span>
        <span data-role="tab-status" class="partner-tab-status tabular" style="color:${done ? 'var(--complete-dark)' : 'inherit'};">${escapeHtml(statusLabel)}</span>
      </button>
    `;
  }).join('');

  const banner = computeBannerState(ctx, activeDay);

  container.innerHTML = `
    <div class="stack-lg">
      <h1 class="sr-only">Daily Log &mdash; Day ${activeDay}</h1>

      <div class="tracker-top-row">
        <div class="day-strip" role="group" aria-label="Select challenge day">
          ${dayPillsHtml}
        </div>
      </div>

      <div data-banner-slot data-banner-sig="${escapeHtml(banner.sig)}">${banner.html}</div>

      <div class="mobile-switcher">
        <div class="partner-tabs-scroll" role="group" aria-label="Switch participant">
          ${mobileTabsHtml}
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

    if (action === 'toggle-custom') {
      const card = target.closest('.exercise-card');
      const drawer = card?.querySelector('.custom-add-drawer');
      if (!drawer) return;
      const willOpen = drawer.classList.contains('hidden');
      drawer.classList.toggle('hidden', !willOpen);
      target.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) {
        const input = drawer.querySelector('.custom-add-input');
        input?.focus();
      }
      return;
    }

    if (action === 'quick-add') {
      if (target.disabled) return;
      const pid = target.dataset.pid;
      const exercise = target.dataset.exercise;
      const delta = Number(target.dataset.delta);
      const color = target.dataset.color || '#2C2520';
      if (!Number.isFinite(delta) || delta === 0) return;

      const card = target.closest('.exercise-card');
      const currentCount = Number(card?.querySelector('[data-action="start-edit"]')?.dataset.count) || 0;
      if (!(delta > 0 && currentCount >= MAX_DAILY_REPS)) {
        const label = delta > 0 ? `+${delta}` : '−1';
        spawnFloatChip(
          target,
          label,
          delta > 0 ? color : '#F6EDE4',
          delta > 0 ? '#FFFFFF' : '#4F453E'
        );
      }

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
      input.max = String(MAX_DAILY_REPS);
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
        target.focus();
      };
      const commit = (viaEnter = false) => {
        if (done) return;
        done = true;
        if (input.validity?.badInput) {
          if (ctx.onToast) ctx.onToast('Please enter a valid whole number.', 'error');
          input.replaceWith(target);
          if (viaEnter) target.focus();
          return;
        }
        const raw = input.value.trim();
        if (raw === '') {
          input.replaceWith(target);
          if (viaEnter) target.focus();
          return;
        }
        const num = Number(raw);
        if (!Number.isFinite(num) || num < 0 || num > MAX_DAILY_REPS) {
          if (ctx.onToast) ctx.onToast(`Enter a whole number between 0 and ${MAX_DAILY_REPS.toLocaleString()}.`, 'error');
          input.replaceWith(target);
          if (viaEnter) target.focus();
          return;
        }
        const parsed = Math.floor(num);
        if (parsed === currentVal) {
          input.replaceWith(target);
          if (viaEnter) target.focus();
          return;
        }
        input.replaceWith(target);
        if (ctx.onUpdateReps) {
          ctx.onUpdateReps({
            day: activeDay,
            participantId: pid,
            exercise,
            exactValue: parsed,
            anchorEl: target
          });
        }
        if (viaEnter && target.isConnected) {
          target.focus();
        }
      };

      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') {
          ke.preventDefault();
          commit(true);
        } else if (ke.key === 'Escape') {
          ke.preventDefault();
          cancel();
        }
      });
      input.addEventListener('blur', () => commit(false));
    }
  };

  container.onkeydown = (e) => {
    if (e.key === 'Escape') {
      const drawer = e.target.closest?.('.custom-add-drawer');
      if (drawer && !drawer.classList.contains('hidden')) {
        e.preventDefault();
        drawer.classList.add('hidden');
        const toggleBtn = drawer.closest('.exercise-card')?.querySelector('[data-action="toggle-custom"]');
        toggleBtn?.setAttribute('aria-expanded', 'false');
        toggleBtn?.focus();
      }
    }
  };

  container.onsubmit = (e) => {
    const form = e.target.closest('form[data-action="custom-add-form"]');
    if (!form || !container.contains(form)) return;
    e.preventDefault();
    const input = form.querySelector('.custom-add-input');
    const submitBtn = form.querySelector('button[type="submit"]');
    if (!input) return;

    if (input.validity?.badInput) {
      if (ctx.onToast) ctx.onToast('Please enter a valid whole number.', 'error');
      input.focus();
      return;
    }
    const raw = input.value.trim();
    const num = Number(raw);
    const delta = Math.floor(num);
    if (!raw || !Number.isFinite(num) || delta < 1 || delta > MAX_DAILY_REPS) {
      if (ctx.onToast) ctx.onToast(`Enter a whole number between 1 and ${MAX_DAILY_REPS.toLocaleString()}.`, 'error');
      input.focus();
      return;
    }

    const pid = form.dataset.pid;
    const exercise = form.dataset.exercise;
    const color = form.dataset.color || '#2C2520';
    const card = form.closest('.exercise-card');
    const toggleBtn = card?.querySelector('[data-action="toggle-custom"]');
    const currentCount = Number(card?.querySelector('[data-action="start-edit"]')?.dataset.count) || 0;

    if (!(delta > 0 && currentCount >= MAX_DAILY_REPS)) {
      spawnFloatChip(toggleBtn || submitBtn || input, `+${delta}`, color, '#FFFFFF');
    }
    input.value = '';
    form.classList.add('hidden');
    toggleBtn?.setAttribute('aria-expanded', 'false');

    if (ctx.onUpdateReps) {
      ctx.onUpdateReps({
        day: activeDay,
        participantId: pid,
        exercise,
        delta,
        anchorEl: toggleBtn || submitBtn || input
      });
    }
    if (toggleBtn?.isConnected) {
      toggleBtn.focus();
    }
  };
}
