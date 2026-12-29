import {
  EXERCISES,
  computeRecapMetrics,
  formatParticipantNamesList,
  getExerciseProgress,
  getParticipantPalette
} from './state.js';

const FONT_SANS = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
const FONT_DISPLAY = "'Fraunces', Georgia, serif";
const INK = '#16261E';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRisoCard(ctx, x, y, w, h, r, fill, offset = 6, lineWidth = 3) {
  if (offset > 0) {
    ctx.fillStyle = INK;
    roundRect(ctx, x + offset, y + offset, w, h, r);
    ctx.fill();
  }
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function drawExerciseIconBadge(ctx, key, cx, cy, r) {
  const palette = {
    pushups: { bg: '#E63946', fg: '#FFFFFF' },
    pullups: { bg: '#3A86FF', fg: '#FFFFFF' },
    squats: { bg: '#FFB703', fg: '#16261E' }
  }[key] || { bg: '#E63946', fg: '#FFFFFF' };

  ctx.save();
  // Risograph subtle offset circle shadow
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx + 2, cy + 2, r, 0, Math.PI * 2);
  ctx.fill();

  // Badge circle fill + 2.5px ink stroke
  ctx.fillStyle = palette.bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Vector glyph in [-12, 12] local coordinate space (76% of badge diameter)
  const scale = (r * 0.76) / 12;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = palette.fg;
  ctx.fillStyle = palette.fg;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (key === 'pushups') {
    ctx.beginPath();
    ctx.arc(-7, -3.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-4, -1);
    ctx.lineTo(8, 4);
    ctx.moveTo(-3, 0);
    ctx.lineTo(-3, 5.5);
    ctx.moveTo(8, 4);
    ctx.lineTo(8, 5.5);
    ctx.stroke();
  } else if (key === 'pullups') {
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.lineTo(9, -6);
    ctx.moveTo(-5, -6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(3, 0);
    ctx.lineTo(5, -6);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -2.6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'squats') {
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6.5, 5);
    ctx.lineTo(0, -1.5);
    ctx.lineTo(6.5, 5);
    ctx.moveTo(-5.5, -0.5);
    ctx.lineTo(0, -6.5);
    ctx.lineTo(5.5, -0.5);
    ctx.stroke();
  }
  ctx.restore();
}

export function exportRecapPng(state) {
  const recap = computeRecapMetrics(state);
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Soft sage-mint Risograph paper background
  ctx.fillStyle = '#F7FAF5';
  ctx.fillRect(0, 0, W, H);

  // Outer Risograph frame with top gradient header band
  ctx.save();
  roundRect(ctx, 40, 40, W - 80, H - 80, 32);
  ctx.clip();

  const headerGrad = ctx.createLinearGradient(40, 40, W - 40, 380);
  headerGrad.addColorStop(0, '#FDE8EA');
  headerGrad.addColorStop(0.52, '#FFF2CC');
  headerGrad.addColorStop(1, '#E6F0FF');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(40, 40, W - 80, 340);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 380);
  ctx.lineTo(W - 40, 380);
  ctx.stroke();
  ctx.restore();

  // Crisp 4px solid #16261E outer frame
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  roundRect(ctx, 40, 40, W - 80, H - 80, 32);
  ctx.stroke();

  // Eyebrow zine sticker pill
  drawRisoCard(ctx, 84, 86, 404, 48, 12, '#FFFFFF', 4, 2.5);
  ctx.fillStyle = '#B01E2B';
  ctx.font = `800 21px ${FONT_SANS}`;
  ctx.fillText('FITNESS 4 FUN · 5-DAY RECAP', 110, 118, 356);

  // Title (with maxWidth to prevent right-edge clipping)
  const cardTitle = state.challengeTitle || 'Welcome 2027 Fitness Challenge';
  ctx.fillStyle = INK;
  ctx.font = cardTitle.length > 26
    ? `bold 42px ${FONT_DISPLAY}`
    : `bold 54px ${FONT_DISPLAY}`;
  ctx.fillText(cardTitle, 84, 208, W - 168);

  // Subtitle names
  ctx.fillStyle = '#283C32';
  ctx.font = `700 27px ${FONT_SANS}`;
  ctx.fillText(formatParticipantNamesList(state.participants), 84, 254, W - 168);

  // Hero stat card (6px offset Risograph shadow)
  drawRisoCard(ctx, 84, 294, W - 168, 210, 26, '#FFFFFF', 6, 3);

  ctx.fillStyle = INK;
  ctx.font = `800 80px ${FONT_SANS}`;
  ctx.fillText(recap.combinedReps.toLocaleString(), 124, 398, 450);

  ctx.fillStyle = '#4C6055';
  ctx.font = `800 23px ${FONT_SANS}`;
  ctx.fillText(
    recap.configuredCount === 1 ? 'TOTAL REPS COMPLETED' : 'TOTAL REPS TOGETHER',
    124,
    444,
    450
  );

  // Right-side Risograph status pills inside Hero Card
  const pillX = 602;
  const pillW = 352;
  const pillCenterX = pillX + pillW / 2;

  drawRisoCard(ctx, pillX, 332, pillW, 56, 14, '#E3F6E8', 4, 2.5);
  ctx.fillStyle = '#1D6B33';
  ctx.font = `800 24px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${recap.combinedPct}% of 5-Day Goal`, pillCenterX, 368, 320);

  const isSolo = recap.configuredCount === 1;
  const soloDays = isSolo
    ? (state.participants.map(p => recap.perParticipant[p.id]).find(b => b.configured)?.daysCompleted || 0)
    : 0;
  const secondPillText = isSolo
    ? `★ ${soloDays} / 5 Full Days`
    : `★ ${recap.teamSyncDays} / 5 Team Sync Days`;

  drawRisoCard(ctx, pillX, 404, pillW, 56, 14, '#FFB703', 4, 2.5);
  ctx.fillStyle = INK;
  ctx.font = `800 24px ${FONT_SANS}`;
  ctx.fillText(secondPillText, pillCenterX, 440, 320);
  ctx.textAlign = 'left';

  // Filter active/non-zero movements (fallback to all 3 if completely empty)
  let shownExercises = EXERCISES.filter(ex => {
    const hasTarget = state.participants.some(p => Number(p.targets?.[ex.key]) > 0);
    return hasTarget || recap.exerciseTotals[ex.key] > 0;
  });
  if (shownExercises.length === 0) shownExercises = EXERCISES;

  // Exercise breakdown header + compact participant color legend (never colliding with header)
  ctx.fillStyle = INK;
  ctx.font = `bold 30px ${FONT_DISPLAY}`;
  ctx.fillText('Movement Breakdown', 84, 574);

  let legendX = W - 84;
  ctx.textAlign = 'right';
  ctx.font = `700 18px ${FONT_SANS}`;
  const legendItems = state.participants.slice(0, 4).slice().reverse();
  for (let i = 0; i < legendItems.length; i += 1) {
    const p = legendItems[i];
    const label = p.name.length > 9 ? `${p.name.slice(0, 8)}…` : p.name;
    const textW = ctx.measureText(label).width;
    const itemLeft = legendX - textW - 22;
    if (itemLeft < 420) break;
    ctx.fillStyle = INK;
    ctx.fillText(label, legendX, 572);
    ctx.fillStyle = getParticipantPalette(p).color;
    ctx.beginPath();
    ctx.arc(legendX - textW - 12, 566, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    legendX = itemLeft - 14;
  }
  ctx.textAlign = 'left';

  const breakdownStep = 104;
  shownExercises.forEach((ex, i) => {
    const y = 604 + i * breakdownStep;
    drawRisoCard(ctx, 84, y, W - 168, 86, 18, '#FFFFFF', 6, 3);

    drawExerciseIconBadge(ctx, ex.key, 134, y + 29, 15);
    ctx.fillStyle = INK;
    ctx.font = `800 25px ${FONT_SANS}`;
    ctx.fillText(ex.label, 160, y + 37);

    const exTotal = recap.exerciseTotals[ex.key];
    ctx.font = `800 26px ${FONT_SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${exTotal.toLocaleString()} reps`, W - 118, y + 37);
    ctx.textAlign = 'left';

    const barX = 118;
    const barY = y + 53;
    const barW = W - 236;
    const barH = 16;
    ctx.fillStyle = '#EFF5EC';
    roundRect(ctx, barX, barY, barW, barH, 8);
    ctx.fill();

    let offset = 0;
    if (exTotal > 0) {
      ctx.save();
      roundRect(ctx, barX, barY, barW, barH, 8);
      ctx.clip();
      state.participants.forEach(p => {
        const val = recap.perParticipant[p.id].totals[ex.key];
        const segW = (val / exTotal) * barW;
        if (segW > 0) {
          ctx.fillStyle = getParticipantPalette(p).color;
          ctx.fillRect(barX + offset, barY, segW + 1, barH);
          offset += segW;
        }
      });
      ctx.restore();
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    roundRect(ctx, barX, barY, barW, barH, 8);
    ctx.stroke();
  });

  // Compact stamp summary section (dynamically positioned with safe footer clearance)
  const stampsY = 604 + shownExercises.length * breakdownStep + 34;
  ctx.fillStyle = INK;
  ctx.font = `bold 30px ${FONT_DISPLAY}`;
  ctx.fillText('Consistency Stamps (Days 1–5)', 84, stampsY);

  const extraCount = Math.max(0, state.participants.length - 4);
  if (extraCount > 0) {
    ctx.fillStyle = '#4C6055';
    ctx.font = `700 20px ${FONT_SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText(`+${extraCount} more in app`, W - 84, stampsY);
    ctx.textAlign = 'left';
  }

  const displayParticipants = state.participants.slice(0, 4);
  const cols = displayParticipants.length === 1 ? 1 : 2;
  const cardGap = 24;
  const rowGap = displayParticipants.length > 2 ? 12 : 16;
  const cardW = (W - 168 - (cols - 1) * cardGap) / cols;
  const cardH = displayParticipants.length > 2 ? 114 : 196;

  displayParticipants.forEach((p, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = 84 + col * (cardW + cardGap);
    const y = stampsY + 24 + row * (cardH + rowGap);
    const pal = getParticipantPalette(p);

    drawRisoCard(ctx, x, y, cardW, cardH, 18, '#FFFFFF', 6, 3);

    ctx.fillStyle = pal.color;
    ctx.beginPath();
    ctx.arc(x + 30, y + 30, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.font = `800 21px ${FONT_SANS}`;
    ctx.fillText(p.name, x + 50, y + 37, cardW - 66);

    const gridTop = y + (displayParticipants.length > 2 ? 49 : 62);
    const rowStep = displayParticipants.length > 2
      ? Math.floor(56 / Math.max(1, shownExercises.length))
      : 38;
    const labelOffset = 82;
    const cellGap = 8;
    const cellW = Math.min(54, (cardW - labelOffset - 22 - cellGap * 4) / 5);
    const ch = displayParticipants.length > 2 ? Math.max(11, rowStep - 5) : 28;

    shownExercises.forEach((ex, rIdx) => {
      const ry = gridTop + rIdx * rowStep;
      ctx.fillStyle = '#283C32';
      ctx.font = displayParticipants.length > 2
        ? `700 14px ${FONT_SANS}`
        : `700 17px ${FONT_SANS}`;
      ctx.fillText(ex.shortLabel || ex.label.slice(0, 5), x + 20, ry + ch / 2 + 5, 58);

      for (let d = 1; d <= 5; d += 1) {
        const prog = getExerciseProgress(state, d, p.id, ex.key);
        const cx = x + labelOffset + (d - 1) * (cellW + cellGap);
        let glyph = '';
        let glyphColor = '#FFFFFF';
        let strokeCell = INK;
        if (prog.completed && prog.bonus > 0) {
          ctx.fillStyle = '#FFB703';
          glyph = '★';
          glyphColor = INK;
        } else if (prog.completed) {
          ctx.fillStyle = '#2B9348';
          glyph = '✓';
          glyphColor = '#FFFFFF';
        } else if (prog.count > 0) {
          ctx.fillStyle = pal.soft;
        } else {
          ctx.fillStyle = '#EFF5EC';
          strokeCell = '#C8D8C8';
        }
        roundRect(ctx, cx, ry, cellW, ch, 6);
        ctx.fill();
        ctx.strokeStyle = strokeCell;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (glyph && ch >= 18) {
          ctx.fillStyle = glyphColor;
          ctx.font = `800 15px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(glyph, cx + cellW / 2, ry + ch / 2 + 1);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
        }
      }
    });
  });

  // Footer (omit zero-rep clauses, clear gap below stamps)
  const footerParts = [];
  if (recap.peakDay.total > 0) {
    footerParts.push(`Peak Energy Day: Day ${recap.peakDay.day} (${recap.peakDay.total.toLocaleString()} reps)`);
  }
  if (recap.totalBonusReps > 0) {
    const repWord = recap.totalBonusReps === 1 ? 'Rep' : 'Reps';
    footerParts.push(`Bonus ${repWord}: +${recap.totalBonusReps.toLocaleString()}`);
  }
  const footerText = footerParts.length > 0
    ? footerParts.join('  ·  ')
    : `${cardTitle}  ·  Fitness 4 Fun`;

  ctx.fillStyle = '#283C32';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText(footerText, W / 2, H - 66, W - 140);

  const link = document.createElement('a');
  link.download = 'fitness-4-fun-recap.png';
  link.href = c.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  link.remove();
}
