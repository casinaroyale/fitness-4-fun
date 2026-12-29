import {
  EXERCISES,
  computeRecapMetrics,
  escapeHtml,
  formatDayDate,
  formatParticipantNamesList,
  getChallengeDayInfo,
  getExerciseProgress,
  getParticipantPalette,
  isDay5Complete,
  isTeamSyncDay,
  renderExerciseIcon
} from '../state.js';

const HERO_RING_R = 51;
const HERO_RING_C = 2 * Math.PI * HERO_RING_R;

function getShownExercises(state, recap) {
  const shown = EXERCISES.filter(ex => {
    const hasTarget = (state.participants || []).some(p => Number(p.targets?.[ex.key]) > 0);
    return hasTarget || (recap.exerciseTotals[ex.key] || 0) > 0;
  });
  return shown.length > 0 ? shown : EXERCISES;
}

function formatCompactNum(n) {
  const num = Number(n) || 0;
  if (num >= 1000) {
    return `${Number((num / 1000).toFixed(1))}k`;
  }
  return String(num);
}

function computeNiceMax(rawMax, isPercent) {
  if (isPercent) {
    return Math.max(120, Math.ceil(rawMax / 20) * 20);
  }
  if (rawMax <= 0) return 10;
  const rough = rawMax * 1.15;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rough)));
  const scaled = rough / magnitude;
  let niceScaled = 10;
  if (scaled <= 1.2) niceScaled = 1.2;
  else if (scaled <= 1.5) niceScaled = 1.5;
  else if (scaled <= 2) niceScaled = 2;
  else if (scaled <= 2.5) niceScaled = 2.5;
  else if (scaled <= 4) niceScaled = 4;
  else if (scaled <= 5) niceScaled = 5;
  else if (scaled <= 8) niceScaled = 8;
  return Math.ceil(niceScaled * magnitude);
}

function getParticipantShortPrefixMap(participants) {
  const counts = {};
  participants.forEach(p => {
    const ch = (p.name || '?').trim().charAt(0).toUpperCase() || '?';
    counts[ch] = (counts[ch] || 0) + 1;
  });
  const map = {};
  participants.forEach(p => {
    const trimmed = (p.name || '?').trim();
    const ch = trimmed.charAt(0).toUpperCase() || '?';
    map[p.id] = counts[ch] > 1 && trimmed.length >= 2
      ? trimmed.slice(0, 2)
      : ch;
  });
  return map;
}

const LIGHT_AVATAR_COLORS = new Set(['#F0A892', '#E07356', '#F5C4B5']);

function getAvatarInk(colorHex) {
  return LIGHT_AVATAR_COLORS.has(String(colorHex || '').toUpperCase()) ? '#22201D' : '#FCFBF9';
}

function buildHeroRingSvg(pct) {
  const capped = Math.max(0, Math.min(100, pct));
  const offset = HERO_RING_C * (1 - capped / 100);
  const stroke = pct >= 100 ? '#2E9A54' : '#2B2825';
  return `
    <svg width="126" height="126" viewBox="0 0 126 126" role="img" aria-label="${pct}% of 5-day goal completed" style="flex-shrink:0;">
      <circle cx="63" cy="63" r="${HERO_RING_R}" fill="#FCFBF9" stroke="#E6E1D8" stroke-width="10"></circle>
      <circle
        cx="63"
        cy="63"
        r="${HERO_RING_R}"
        fill="none"
        stroke="${stroke}"
        stroke-width="10"
        stroke-linecap="round"
        stroke-dasharray="${HERO_RING_C.toFixed(2)}"
        stroke-dashoffset="${offset.toFixed(2)}"
        transform="rotate(-90 63 63)"
        class="ring-transition"
      ></circle>
      <text x="63" y="55" text-anchor="middle" dominant-baseline="central" font-size="22" font-weight="800" fill="#22201D">${pct}%</text>
      <text x="63" y="77" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#645F57">5-day goal</text>
    </svg>
  `;
}

function renderImpactCards(state, recap, shownExercises) {
  return `
    <section class="stack-sm" aria-labelledby="impact-heading">
      <div>
        <h2 id="impact-heading" class="section-heading">Movement Breakdown</h2>
        <p class="section-sub">Every rep adds to your shared total, alongside each person&rsquo;s own 5-day goal progress.</p>
      </div>
      <div class="exercise-impact-grid">
        ${shownExercises.map(ex => {
          const exTotal = recap.exerciseTotals[ex.key];
          const exTarget = recap.participants.reduce(
            (sum, p) => sum + (recap.perParticipant[p.id].targets5Day[ex.key] || 0),
            0
          );
          const combinedExPct = exTarget > 0 ? Math.round((exTotal / exTarget) * 100) : 0;

          const segmentsHtml = exTotal > 0
            ? recap.participants.map(p => {
                const pal = getParticipantPalette(p);
                const val = recap.perParticipant[p.id].totals[ex.key];
                const share = (val / exTotal) * 100;
                if (share <= 0) return '';
                return `<div class="bar-transition" style="width:${share.toFixed(2)}%;background:${pal.color};height:100%;" title="${escapeHtml(p.name)}: ${val.toLocaleString()} ${escapeHtml(ex.label.toLowerCase())}"></div>`;
              }).join('')
            : '';

          const legendHtml = recap.participants.map(p => {
            const pal = getParticipantPalette(p);
            const bucket = recap.perParticipant[p.id];
            const val = bucket.totals[ex.key];
            const tgt = bucket.targets5Day[ex.key];
            const pctText = tgt > 0
              ? `${Math.round((val / tgt) * 100)}% of goal`
              : (bucket.configured && val === 0 ? 'skipped' : 'no target yet');
            return `
              <span style="display:inline-flex;align-items:center;gap:5px;">
                <span style="width:9px;height:9px;border-radius:50%;background:${pal.color};flex-shrink:0;"></span>
                <strong style="color:var(--ink);">${escapeHtml(p.name)}</strong>
                <span class="tabular">${val.toLocaleString()}</span>
                <span style="color:var(--muted);">(${pctText})</span>
              </span>
            `;
          }).join('');

          return `
            <article class="card stack-sm">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="display:inline-flex;align-items:center;gap:9px;font-weight:800;font-size:15px;color:var(--ink);">
                  ${renderExerciseIcon(ex.key, 32)}
                  ${escapeHtml(ex.label)}
                </span>
                ${exTarget > 0 ? `<span class="goals-badge tabular" style="background:${combinedExPct >= 100 ? 'var(--complete-soft)' : 'var(--surface-soft)'};color:${combinedExPct >= 100 ? 'var(--complete-dark)' : 'var(--ink)'};border-color:${combinedExPct >= 100 ? '#B8DFC5' : 'var(--border)'};">${combinedExPct}%</span>` : ''}
              </div>
              <div class="impact-total tabular">${exTotal.toLocaleString()} <span style="font-size:14px;font-weight:600;color:var(--muted);">reps</span></div>
              <div class="split-bar" aria-label="${escapeHtml(ex.label)} contribution split">
                ${segmentsHtml}
              </div>
              <div class="split-legend">${legendHtml}</div>
            </article>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

function buildDailyChartSvg(state, recap, filter) {
  const isAll = filter === 'all';
  const participants = state.participants;
  const prefixMap = getParticipantShortPrefixMap(participants);

  const W = 420;
  const H = 245;
  const padLeft = 46;
  const padRight = 72;
  const padTop = 20;
  const padBottom = 50;
  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;

  let maxVal = 0;
  recap.daily.forEach(dEntry => {
    participants.forEach(p => {
      const val = isAll
        ? dEntry.byParticipant[p.id].pct
        : dEntry.byParticipant[p.id][filter];
      if (val > maxVal) maxVal = val;
    });
  });

  // Goal reference lines with disambiguated initials when targets differ
  const goalLines = [];
  if (isAll) {
    maxVal = Math.max(maxVal, 100);
    goalLines.push({ value: 100, label: '100%', color: '#1D6F3A' });
  } else {
    const byTarget = new Map();
    participants.forEach(p => {
      const tgt = Number(p.targets?.[filter]);
      if (tgt > 0) {
        maxVal = Math.max(maxVal, tgt);
        if (!byTarget.has(tgt)) byTarget.set(tgt, []);
        byTarget.get(tgt).push(p);
      }
    });
    byTarget.forEach((group, tgt) => {
      const compactTgt = formatCompactNum(tgt);
      const label = group.length === 1
        ? `${prefixMap[group[0].id]}: ${compactTgt}`
        : `${compactTgt} goal`;
      const color = group.length === 1
        ? getParticipantPalette(group[0]).dark
        : '#1D6F3A';
      goalLines.push({ value: tgt, label, color });
    });
  }

  const yMax = computeNiceMax(maxVal, isAll);
  const yToPx = (val) => padTop + plotH - (Math.max(0, Math.min(yMax, val)) / yMax) * plotH;

  // Horizontal grid lines
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(yMax * f));
  const gridHtml = ticks.map(t => {
    const y = yToPx(t);
    const label = isAll ? `${formatCompactNum(t)}%` : formatCompactNum(t);
    return `
      <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${W - padRight}" y2="${y.toFixed(1)}" stroke="#E6E1D8" stroke-width="1"></line>
      <text x="${padLeft - 6}" y="${y.toFixed(1)}" text-anchor="end" dominant-baseline="central" font-size="12" font-weight="600" fill="#6B655D">${label}</text>
    `;
  }).join('');

  // Goal dashed lines: forward + backward nudge passes so bottom-clamped labels never overlap
  const minGap = 14;
  const positionedGoals = goalLines
    .map(gl => ({ ...gl, y: yToPx(gl.value), labelY: yToPx(gl.value) }))
    .sort((a, b) => a.labelY - b.labelY);
  for (let i = 1; i < positionedGoals.length; i += 1) {
    if (positionedGoals[i].labelY - positionedGoals[i - 1].labelY < minGap) {
      positionedGoals[i].labelY = positionedGoals[i - 1].labelY + minGap;
    }
  }
  const maxLabelY = padTop + plotH - 4;
  if (positionedGoals.length > 0 && positionedGoals[positionedGoals.length - 1].labelY > maxLabelY) {
    positionedGoals[positionedGoals.length - 1].labelY = maxLabelY;
    for (let i = positionedGoals.length - 2; i >= 0; i -= 1) {
      if (positionedGoals[i + 1].labelY - positionedGoals[i].labelY < minGap) {
        positionedGoals[i].labelY = Math.max(padTop + 6, positionedGoals[i + 1].labelY - minGap);
      }
    }
  }

  const goalLinesHtml = positionedGoals.map(gl => `
      <line
        x1="${padLeft}"
        y1="${gl.y.toFixed(1)}"
        x2="${W - padRight}"
        y2="${gl.y.toFixed(1)}"
        stroke="${gl.color}"
        stroke-width="1.6"
        stroke-dasharray="5 4"
        opacity="0.88"
      ></line>
      <text
        x="${W - padRight + 6}"
        y="${gl.labelY.toFixed(1)}"
        text-anchor="start"
        dominant-baseline="central"
        font-size="12"
        font-weight="700"
        fill="${gl.color}"
      >${escapeHtml(gl.label)}</text>
    `).join('');

  // Grouped bars for Days 1..5
  const groupSlotW = plotW / 5;
  const groupInnerW = Math.min(groupSlotW * 0.76, 48);
  const pCount = Math.max(1, participants.length);
  const barGap = pCount > 3 ? 2 : 4;
  const barW = Math.max(6, (groupInnerW - barGap * (pCount - 1)) / pCount);

  const barsHtml = recap.daily.map((dEntry, dIdx) => {
    const groupCenterX = padLeft + groupSlotW * dIdx + groupSlotW / 2;
    const totalBarsW = barW * pCount + barGap * (pCount - 1);
    const startX = groupCenterX - totalBarsW / 2;
    const syncDay = isTeamSyncDay(state, dEntry.day);
    const dateStr = formatDayDate(state.startDate, dEntry.day);

    const rectsHtml = participants.map((p, pIdx) => {
      const pal = getParticipantPalette(p);
      const val = isAll
        ? dEntry.byParticipant[p.id].pct
        : dEntry.byParticipant[p.id][filter];
      const y = yToPx(val);
      const h = Math.max(0, (padTop + plotH) - y);
      const x = startX + pIdx * (barW + barGap);
      const shownH = val > 0 ? Math.max(3, h) : 0;
      const shownY = val > 0 ? (padTop + plotH - shownH) : (padTop + plotH);

      return `
        <rect
          x="${x.toFixed(1)}"
          y="${shownY.toFixed(1)}"
          width="${barW.toFixed(1)}"
          height="${shownH.toFixed(1)}"
          rx="${Math.min(5, barW / 2).toFixed(1)}"
          fill="${pal.color}"
          class="bar-transition"
        ></rect>
      `;
    }).join('');

    return `
      <g
        class="chart-day-group"
        data-day="${dEntry.day}"
        tabindex="0"
        role="button"
        aria-label="Inspect Day ${dEntry.day} details"
        style="cursor:pointer;"
      >
        <rect
          x="${(padLeft + groupSlotW * dIdx + 2).toFixed(1)}"
          y="${padTop}"
          width="${(groupSlotW - 4).toFixed(1)}"
          height="${plotH}"
          rx="8"
          fill="transparent"
          class="chart-hit-zone"
        ></rect>
        ${rectsHtml}
        <text
          x="${groupCenterX.toFixed(1)}"
          y="${(padTop + plotH + 20).toFixed(1)}"
          text-anchor="middle"
          font-size="13"
          font-weight="800"
          fill="#22201D"
        >D${dEntry.day}${syncDay ? ' ★' : ''}</text>
        ${dateStr ? `
          <text
            x="${groupCenterX.toFixed(1)}"
            y="${(padTop + plotH + 37).toFixed(1)}"
            text-anchor="middle"
            font-size="12"
            font-weight="500"
            fill="#6B655D"
          >${escapeHtml(dateStr)}</text>
        ` : ''}
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="Daily journey grouped bar chart for Days 1 to 5">
      ${gridHtml}
      <line x1="${padLeft}" y1="${padTop + plotH}" x2="${W - padRight}" y2="${padTop + plotH}" stroke="#CBC3B5" stroke-width="1.5"></line>
      ${goalLinesHtml}
      ${barsHtml}
    </svg>
  `;
}

function renderStampGrids(state, recap, shownExercises) {
  return `
    <section class="stack-sm" aria-labelledby="stamps-heading">
      <div>
        <h2 id="stamps-heading" class="section-heading">Consistency Stamp Grids</h2>
        <p class="section-sub">★ Bonus reps past goal &middot; ✓ Daily goal hit &middot; • Partial progress &middot; &ndash; Rest / not logged yet</p>
      </div>
      <div class="stamp-grids">
        ${state.participants.map(p => {
          const pal = getParticipantPalette(p);
          const bucket = recap.perParticipant[p.id];
          const initial = (p.name || '?').trim().charAt(0).toUpperCase() || '?';

          const headerDays = [1, 2, 3, 4, 5].map(d => {
            const dt = formatDayDate(state.startDate, d);
            return `<span title="${dt ? escapeHtml(dt) : `Day ${d}`}">D${d}</span>`;
          }).join('');

          const rowsHtml = shownExercises.map(ex => {
            const isSkippedRow = bucket.configured && bucket.targets5Day[ex.key] === 0 && bucket.totals[ex.key] === 0;
            const cellsHtml = [1, 2, 3, 4, 5].map(d => {
              const prog = getExerciseProgress(state, d, p.id, ex.key);
              let symbol = '–';
              let bg = 'var(--surface-tint)';
              let border = 'var(--border)';
              let color = 'var(--muted-light)';
              let tip = `Day ${d} ${ex.label}: ${prog.count}`;

              if (prog.target) {
                tip = `Day ${d} ${ex.label}: ${prog.count} / ${prog.target}`;
                if (prog.completed && prog.bonus > 0) {
                  symbol = '★';
                  bg = 'var(--gold-soft)';
                  border = 'var(--gold)';
                  color = 'var(--gold-dark)';
                  tip += ` (+${prog.bonus} bonus)`;
                } else if (prog.completed) {
                  symbol = '✓';
                  bg = 'var(--complete-soft)';
                  border = '#B8DFC5';
                  color = 'var(--complete-dark)';
                } else if (prog.count > 0) {
                  symbol = '•';
                  bg = 'var(--surface-soft)';
                  border = 'var(--border)';
                  color = 'var(--ink-soft)';
                }
              } else if (prog.count > 0) {
                symbol = '•';
                bg = 'var(--surface-soft)';
                border = 'var(--border)';
                color = 'var(--ink-soft)';
              } else if (bucket.configured) {
                border = 'transparent';
                tip = `Day ${d} ${ex.label}: skipped`;
              }

              return `
                <div
                  class="stamp-cell"
                  role="img"
                  style="background:${bg};border-color:${border};color:${color};"
                  title="${escapeHtml(tip)}"
                  aria-label="${escapeHtml(tip)}"
                >${symbol}</div>
              `;
            }).join('');

            return `
              <div class="stamp-matrix-row" style="${isSkippedRow ? 'opacity:0.55;' : ''}">
                <span style="font-size:12px;font-weight:700;color:var(--ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(ex.label)}</span>
                ${cellsHtml}
              </div>
            `;
          }).join('');

          return `
            <article class="card stack-sm" style="border-color:var(--border);">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                  <div class="avatar-circle" style="width:34px;height:34px;font-size:14px;background:${pal.color};color:${getAvatarInk(pal.color)};" aria-hidden="true">${escapeHtml(initial)}</div>
                  <div style="min-width:0;">
                    <div style="font-weight:800;font-size:15px;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</div>
                    <div style="font-size:12px;color:var(--muted);">${bucket.configured ? `${bucket.daysCompleted} / 5 full days` : 'Targets not set yet'}</div>
                  </div>
                </div>
                <span class="goals-badge tabular" style="background:var(--surface-soft);color:var(--ink);border-color:var(--border);">
                  Best streak: ${bucket.longestStreak}d
                </span>
              </div>

              <div class="stack-sm" style="gap:6px;">
                <div class="stamp-matrix-head">
                  <span></span>
                  ${headerDays}
                </div>
                ${rowsHtml}
              </div>
            </article>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

function renderBadges(state, recap) {
  const isSolo = recap.configuredCount === 1;
  const soloDays = isSolo
    ? (state.participants.map(p => recap.perParticipant[p.id]).find(b => b.configured)?.daysCompleted || 0)
    : 0;

  const peakText = recap.peakDay.total > 0 ? `Day ${recap.peakDay.day}` : '—';
  const peakDesc = recap.peakDay.total > 0
    ? `${recap.peakDay.total.toLocaleString()} ${isSolo ? 'reps logged' : 'combined reps logged together'}`
    : 'Your highest-energy day will shine here';

  const standoutCards = state.participants
    .map(p => ({ p, bucket: recap.perParticipant[p.id], pal: getParticipantPalette(p) }))
    .filter(x => x.bucket.configured && x.bucket.standout && x.bucket.totalReps > 0)
    .map(({ p, bucket }) => `
      <article class="card" style="background:var(--surface);border-color:var(--border);">
        <div class="badge-eyebrow" style="color:var(--muted);">Personal Standout &middot; ${escapeHtml(p.name)}</div>
        <div class="badge-value">${escapeHtml(bucket.standout.label)}</div>
        <div class="badge-desc tabular" style="color:var(--ink-soft);">${bucket.standout.pct}% of ${escapeHtml(p.name)}&rsquo;s 5-day goal</div>
      </article>
    `).join('');

  return `
    <section class="stack-sm" aria-labelledby="badges-heading">
      <div>
        <h2 id="badges-heading" class="section-heading">Shared Highlights &amp; Badges</h2>
        <p class="section-sub">Celebrating consistency, teamwork, and personal momentum.</p>
      </div>
      <div class="badges-grid">
        <article class="card" style="background:var(--gold-soft);border-color:var(--gold);">
          <div class="badge-eyebrow" style="color:var(--gold-dark);">★ ${isSolo ? 'Full Days' : 'Team Sync'}</div>
          <div class="badge-value tabular">${isSolo ? `${soloDays} / 5 Days` : `${recap.teamSyncDays} / 5 Days`}</div>
          <div class="badge-desc" style="color:var(--ink-soft);">${isSolo ? 'Days you completed all your daily goals' : 'Days everyone completed all their daily goals together'}</div>
        </article>

        <article class="card" style="background:var(--complete-soft);border-color:#B8DFC5;">
          <div class="badge-eyebrow" style="color:var(--complete-dark);">Above &amp; Beyond</div>
          <div class="badge-value tabular">+${recap.totalBonusReps.toLocaleString()} ${recap.totalBonusReps === 1 ? 'Rep' : 'Reps'}</div>
          <div class="badge-desc" style="color:var(--ink-soft);">Extra reps beyond daily targets</div>
        </article>

        <article class="card" style="background:var(--surface);border-color:var(--border);">
          <div class="badge-eyebrow" style="color:var(--muted);">Peak Energy Day</div>
          <div class="badge-value tabular">${peakText}</div>
          <div class="badge-desc">${escapeHtml(peakDesc)}</div>
        </article>

        ${standoutCards}
      </div>
    </section>
  `;
}

export function renderRecapView(container, ctx) {
  const { state } = ctx;
  const recap = computeRecapMetrics(state);
  const shownExercises = getShownExercises(state, recap);
  const filterOptions = [
    { key: 'all', label: 'All Combined %' },
    ...shownExercises.map(ex => ({ key: ex.key, label: ex.label }))
  ];
  const filter = filterOptions.some(o => o.key === ctx.recapFilter) ? ctx.recapFilter : 'all';
  const namesList = formatParticipantNamesList(state.participants);
  const isSolo = recap.configuredCount === 1;
  const soloDays = isSolo
    ? (state.participants.map(p => recap.perParticipant[p.id]).find(b => b.configured)?.daysCompleted || 0)
    : 0;

  if (recap.configuredCount === 0 && recap.combinedReps === 0) {
    container.innerHTML = `
      <div class="card empty-target-box" style="padding:36px 24px;">
        <div style="font-size:32px;" aria-hidden="true">✨</div>
        <h1 class="section-heading">Your 5-Day Recap will bloom here</h1>
        <p class="section-sub" style="max-width:440px;">
          Once you set daily targets and log reps for ${escapeHtml(namesList)}, you&rsquo;ll see your combined totals, daily journey chart, consistency stamp grids, and a keepsake poster you can save as a PNG.
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:6px;">
          <button type="button" class="btn btn-primary tap-spring" data-action="go-setup">Set Daily Targets</button>
          <button type="button" class="btn btn-soft tap-spring" data-action="go-tracker">Go to Daily Log</button>
        </div>
      </div>
    `;
    container.onclick = (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'go-setup' && ctx.onGoToSetup) ctx.onGoToSetup();
      if (btn.dataset.action === 'go-tracker' && ctx.onGoToTracker) ctx.onGoToTracker();
    };
    container.onkeydown = null;
    container.onsubmit = null;
    return;
  }

  const dayInfo = getChallengeDayInfo(state.startDate);
  const day5Done = isDay5Complete(state);
  let eyebrowText = `5-Day Recap · ${namesList}`;
  if (!day5Done) {
    eyebrowText = state.startDate
      ? `5-Day Recap · Day ${dayInfo.clampedDay} of 5 · In Progress`
      : '5-Day Recap · In Progress';
  }

  const heroMetricLabel = isSolo
    ? `${recap.combinedReps.toLocaleString()} reps logged`
    : `${recap.combinedReps.toLocaleString()} reps together`;
  const heroSyncClause = isSolo
    ? `★ ${soloDays} / 5 Full ${soloDays === 1 ? 'Day' : 'Days'}`
    : `★ ${recap.teamSyncDays} / 5 Team Sync ${recap.teamSyncDays === 1 ? 'Day' : 'Days'}`;

  const filterPillsHtml = filterOptions.map(opt => `
    <button
      type="button"
      class="filter-pill tap-spring ${filter === opt.key ? 'active' : ''}"
      data-action="select-filter"
      data-filter="${opt.key}"
      aria-pressed="${filter === opt.key ? 'true' : 'false'}"
    >${escapeHtml(opt.label)}</button>
  `).join('');

  const chartLegendHtml = state.participants.map(p => {
    const pal = getParticipantPalette(p);
    return `
      <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--ink-soft);">
        <span style="width:10px;height:10px;border-radius:3px;background:${pal.color};flex-shrink:0;"></span>
        ${escapeHtml(p.name)}
      </span>
    `;
  }).join('');

  const bonusClause = recap.totalBonusReps > 0
    ? ` · +${recap.totalBonusReps.toLocaleString()} bonus ${recap.totalBonusReps === 1 ? 'rep' : 'reps'} above goals`
    : '';

  container.innerHTML = `
    <div class="stack-lg">
      <section class="recap-hero" aria-label="5-Day Recap summary">
        <div>
          <span class="recap-eyebrow">${escapeHtml(eyebrowText)}</span>
          <h1 class="recap-big-title tabular">${escapeHtml(heroMetricLabel)}</h1>
          <p class="recap-hero-sub">
            ${escapeHtml(heroSyncClause)}${escapeHtml(bonusClause)} &middot; Every rep builds your steady rhythm.
          </p>
        </div>
        <div class="recap-hero-actions">
          ${buildHeroRingSvg(recap.combinedPct)}
          <div class="stack-sm" style="gap:8px;">
            <button type="button" class="btn btn-primary tap-spring" data-action="export-png">Save Keepsake PNG</button>
            <button type="button" class="btn btn-soft btn-sm tap-spring" data-action="go-tracker">&larr; Back to Daily Log</button>
          </div>
        </div>
      </section>

      ${renderImpactCards(state, recap, shownExercises)}

      <section class="card stack-md" aria-labelledby="journey-heading">
        <div style="display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:12px;">
          <div>
            <h2 id="journey-heading" class="section-heading">Daily Journey (Days 1&ndash;5)</h2>
            <p class="section-sub">Tap or hover any day column to inspect everyone&rsquo;s reps and goal progress.</p>
          </div>
          <div class="filter-pills" role="group" aria-label="Chart metric filter">
            ${filterPillsHtml}
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;">
          ${chartLegendHtml}
          <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--muted);">
            <span style="width:18px;border-top:2px dashed #1D6F3A;display:inline-block;"></span>
            ${filter === 'all' ? '100% daily goal' : 'Daily goal line'}
          </span>
        </div>

        <div class="chart-readout-strip" id="recap-chart-tooltip" role="status" aria-live="polite">
          <span>Tap or hover any day column for details</span>
        </div>

        <div class="chart-wrap" id="recap-chart-wrap">
          ${buildDailyChartSvg(state, recap, filter)}
        </div>
      </section>

      ${renderStampGrids(state, recap, shownExercises)}
      ${renderBadges(state, recap)}
    </div>
  `;

  // Inline day-detail readout state machine (pinnedDay + hover/keyboard preview)
  const chartWrap = container.querySelector('#recap-chart-wrap');
  const readout = container.querySelector('#recap-chart-tooltip');
  const dayGroups = Array.from(chartWrap?.querySelectorAll('.chart-day-group') || []);
  let pinnedDay = null;

  const clearHighlights = () => {
    dayGroups.forEach(g => {
      g.removeAttribute('aria-describedby');
      const hz = g.querySelector('.chart-hit-zone');
      if (hz) hz.setAttribute('fill', 'transparent');
    });
  };

  const renderIdleReadout = () => {
    clearHighlights();
    if (readout) {
      readout.innerHTML = '<span>Tap or hover any day column for details</span>';
    }
  };

  const renderDayReadout = (day, isPinned = false) => {
    if (!readout) return;
    const dEntry = recap.daily.find(d => d.day === day);
    if (!dEntry) return;

    clearHighlights();
    const activeGroup = dayGroups.find(g => Number(g.dataset.day) === day);
    if (activeGroup) {
      activeGroup.setAttribute('aria-describedby', 'recap-chart-tooltip');
      const hz = activeGroup.querySelector('.chart-hit-zone');
      if (hz) hz.setAttribute('fill', isPinned ? 'rgba(44, 37, 32, 0.08)' : 'rgba(44, 37, 32, 0.05)');
    }

    const dateStr = formatDayDate(state.startDate, day);
    const syncTag = isTeamSyncDay(state, day) ? ' · ★ Team Sync' : '';
    const metricsHtml = state.participants.map(p => {
      const pal = getParticipantPalette(p);
      const row = dEntry.byParticipant[p.id];
      const bucket = recap.perParticipant[p.id];
      let metricText = `${row.pct}%`;
      if (filter !== 'all') {
        const tgt = Number(p.targets?.[filter]);
        if (tgt > 0) {
          metricText = `${row[filter]} / ${tgt}`;
        } else if (bucket.configured && row[filter] === 0) {
          metricText = 'Skipped';
        } else {
          metricText = `${row[filter]} reps`;
        }
      }
      return `
        <span style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap;">
          <span style="width:8px;height:8px;border-radius:50%;background:${pal.color};flex-shrink:0;"></span>
          <span>${escapeHtml(p.name)}</span>
          <strong class="tabular" style="color:var(--ink);">${escapeHtml(metricText)}</strong>
        </span>
      `;
    }).join('');

    readout.innerHTML = `
      <strong style="color:var(--ink);white-space:nowrap;">Day ${day}${dateStr ? ` (${escapeHtml(dateStr)})` : ''}${syncTag}</strong>
      <span style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;">${metricsHtml}</span>
    `;
  };

  const togglePinDay = (day) => {
    if (pinnedDay === day) {
      pinnedDay = null;
      renderIdleReadout();
    } else {
      pinnedDay = day;
      renderDayReadout(day, true);
    }
  };

  container.onclick = (e) => {
    const target = e.target.closest('[data-action]');
    if (target && container.contains(target)) {
      const action = target.dataset.action;
      if (action === 'select-filter') {
        const nextFilter = target.dataset.filter;
        if (nextFilter && ctx.onSelectFilter) ctx.onSelectFilter(nextFilter);
        return;
      }
      if (action === 'export-png') {
        if (ctx.onExportPng) ctx.onExportPng();
        return;
      }
      if (action === 'go-setup') {
        if (ctx.onGoToSetup) ctx.onGoToSetup();
        return;
      }
      if (action === 'go-tracker') {
        if (ctx.onGoToTracker) ctx.onGoToTracker();
        return;
      }
    }

    const clickedGroup = e.target.closest?.('.chart-day-group');
    if (clickedGroup && chartWrap?.contains(clickedGroup)) {
      togglePinDay(Number(clickedGroup.dataset.day));
      return;
    }

    if (pinnedDay !== null) {
      pinnedDay = null;
      renderIdleReadout();
    }
  };

  container.onkeydown = (e) => {
    if (e.key === 'Escape' && pinnedDay !== null) {
      e.preventDefault();
      pinnedDay = null;
      renderIdleReadout();
    }
  };
  container.onsubmit = null;

  dayGroups.forEach(group => {
    const day = Number(group.dataset.day);
    group.addEventListener('mouseenter', () => {
      if (pinnedDay === null) renderDayReadout(day, false);
    });
    group.addEventListener('focus', () => {
      if (pinnedDay === null && group.matches(':focus-visible')) {
        renderDayReadout(day, false);
      }
    });
    group.addEventListener('mouseleave', () => {
      if (pinnedDay !== null) renderDayReadout(pinnedDay, true);
      else renderIdleReadout();
    });
    group.addEventListener('blur', () => {
      if (pinnedDay !== null) renderDayReadout(pinnedDay, true);
      else renderIdleReadout();
    });
    group.addEventListener('keydown', (ke) => {
      if (ke.key === 'Enter' || ke.key === ' ') {
        ke.preventDefault();
        togglePinDay(day);
      } else if (ke.key === 'Escape' && pinnedDay !== null) {
        ke.preventDefault();
        pinnedDay = null;
        renderIdleReadout();
      }
    });
  });
}
