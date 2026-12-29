import {
  EXERCISES,
  computeRecapMetrics,
  formatParticipantNamesList,
  getExerciseProgress,
  getParticipantPalette
} from './state.js';

const FONT_SANS = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";
const FONT_DISPLAY = "'Fraunces', Georgia, serif";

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

export function exportRecapPng(state) {
  const recap = computeRecapMetrics(state);
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Sunlit background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#FDF8F3');
  grad.addColorStop(0.5, '#FFF8E8');
  grad.addColorStop(1, '#EAF6F4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative border
  ctx.strokeStyle = '#EADFD4';
  ctx.lineWidth = 4;
  roundRect(ctx, 40, 40, W - 80, H - 80, 42);
  ctx.stroke();

  // Eyebrow pill
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 84, 88, 390, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#C0422A';
  ctx.font = `bold 21px ${FONT_SANS}`;
  ctx.fillText('FITNESS 4 FUN · 5-DAY RECAP', 112, 120, 340);

  // Title (with maxWidth to prevent right-edge clipping)
  const cardTitle = state.challengeTitle || 'Welcome 2027 Fitness Challenge';
  ctx.fillStyle = '#2C2520';
  ctx.font = cardTitle.length > 26
    ? `bold 42px ${FONT_DISPLAY}`
    : `bold 54px ${FONT_DISPLAY}`;
  ctx.fillText(cardTitle, 84, 210, W - 168);

  // Subtitle names
  ctx.fillStyle = '#6E6259';
  ctx.font = `600 27px ${FONT_SANS}`;
  ctx.fillText(formatParticipantNamesList(state.participants), 84, 256, W - 168);

  // Hero stat card
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 84, 294, W - 168, 210, 32);
  ctx.fill();
  ctx.strokeStyle = '#EADFD4';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#2C2520';
  ctx.font = `800 80px ${FONT_SANS}`;
  ctx.fillText(recap.combinedReps.toLocaleString(), 124, 398, 450);

  ctx.fillStyle = '#6E6259';
  ctx.font = `700 24px ${FONT_SANS}`;
  ctx.fillText(
    recap.configuredCount === 1 ? 'TOTAL REPS COMPLETED' : 'TOTAL REPS TOGETHER',
    124,
    444,
    450
  );

  // Right-side widened centered pills inside Hero Card
  const pillX = 604;
  const pillW = 352;
  const pillCenterX = pillX + pillW / 2;

  ctx.fillStyle = '#E8F5EC';
  roundRect(ctx, pillX, 334, pillW, 56, 28);
  ctx.fill();
  ctx.fillStyle = '#287542';
  ctx.font = `bold 24px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${recap.combinedPct}% of 5-Day Goal`, pillCenterX, 370, 320);

  const isSolo = recap.configuredCount === 1;
  const soloDays = isSolo
    ? (state.participants.map(p => recap.perParticipant[p.id]).find(b => b.configured)?.daysCompleted || 0)
    : 0;
  const secondPillText = isSolo
    ? `★ ${soloDays} / 5 Full Days`
    : `★ ${recap.teamSyncDays} / 5 Team Sync Days`;

  ctx.fillStyle = '#FFF5DA';
  roundRect(ctx, pillX, 406, pillW, 56, 28);
  ctx.fill();
  ctx.fillStyle = '#8A5C00';
  ctx.font = `bold 24px ${FONT_SANS}`;
  ctx.fillText(secondPillText, pillCenterX, 442, 320);
  ctx.textAlign = 'left';

  // Filter active/non-zero movements (fallback to all 3 if completely empty)
  let shownExercises = EXERCISES.filter(ex => {
    const hasTarget = state.participants.some(p => Number(p.targets?.[ex.key]) > 0);
    return hasTarget || recap.exerciseTotals[ex.key] > 0;
  });
  if (shownExercises.length === 0) shownExercises = EXERCISES;

  // Exercise breakdown header + compact participant color legend (never colliding with header)
  ctx.fillStyle = '#2C2520';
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
    ctx.fillStyle = '#4F453E';
    ctx.fillText(label, legendX, 572);
    ctx.fillStyle = getParticipantPalette(p).color;
    ctx.beginPath();
    ctx.arc(legendX - textW - 12, 566, 6, 0, Math.PI * 2);
    ctx.fill();
    legendX = itemLeft - 14;
  }
  ctx.textAlign = 'left';

  const breakdownStep = 104;
  shownExercises.forEach((ex, i) => {
    const y = 604 + i * breakdownStep;
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 84, y, W - 168, 86, 22);
    ctx.fill();
    ctx.strokeStyle = '#EADFD4';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#2C2520';
    ctx.font = `800 25px ${FONT_SANS}`;
    ctx.fillText(ex.label, 118, y + 37);

    const exTotal = recap.exerciseTotals[ex.key];
    ctx.font = `800 26px ${FONT_SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${exTotal.toLocaleString()} reps`, W - 118, y + 37);
    ctx.textAlign = 'left';

    const barX = 118;
    const barY = y + 53;
    const barW = W - 236;
    const barH = 15;
    ctx.fillStyle = '#F0E6DC';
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
  });

  // Compact stamp summary section (dynamically positioned with safe footer clearance)
  const stampsY = 604 + shownExercises.length * breakdownStep + 34;
  ctx.fillStyle = '#2C2520';
  ctx.font = `bold 30px ${FONT_DISPLAY}`;
  ctx.fillText('Consistency Stamps (Days 1–5)', 84, stampsY);

  const extraCount = Math.max(0, state.participants.length - 4);
  if (extraCount > 0) {
    ctx.fillStyle = '#6E6259';
    ctx.font = `600 20px ${FONT_SANS}`;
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

    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, x, y, cardW, cardH, 22);
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = pal.color;
    ctx.beginPath();
    ctx.arc(x + 30, y + 30, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2C2520';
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
      ctx.fillStyle = '#6E6259';
      ctx.font = displayParticipants.length > 2
        ? `600 14px ${FONT_SANS}`
        : `600 17px ${FONT_SANS}`;
      ctx.fillText(ex.shortLabel || ex.label.slice(0, 5), x + 20, ry + ch / 2 + 5, 58);

      for (let d = 1; d <= 5; d += 1) {
        const prog = getExerciseProgress(state, d, p.id, ex.key);
        const cx = x + labelOffset + (d - 1) * (cellW + cellGap);
        let glyph = '';
        let glyphColor = '#FFFFFF';
        if (prog.completed && prog.bonus > 0) {
          ctx.fillStyle = '#F4B942';
          glyph = '★';
          glyphColor = '#6E4B00';
        } else if (prog.completed) {
          ctx.fillStyle = '#3DA35D';
          glyph = '✓';
          glyphColor = '#FFFFFF';
        } else if (prog.count > 0) {
          ctx.fillStyle = pal.soft;
        } else {
          ctx.fillStyle = '#F0E6DC';
        }
        roundRect(ctx, cx, ry, cellW, ch, 6);
        ctx.fill();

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

  ctx.fillStyle = '#6E6259';
  ctx.font = `600 22px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText(footerText, W / 2, H - 66, W - 140);

  const link = document.createElement('a');
  link.download = 'fitness-4-fun-recap.png';
  link.href = c.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  link.remove();
}
