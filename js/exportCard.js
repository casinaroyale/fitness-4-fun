import {
  EXERCISES,
  computeRecapMetrics,
  formatParticipantNamesList,
  getExerciseProgress,
  getParticipantPalette
} from './state.js';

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
  ctx.fillStyle = '#E86F52';
  ctx.font = 'bold 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('FITNESS 4 FUN · 5-DAY RECAP', 112, 120);

  // Title
  const cardTitle = state.challengeTitle || 'Welcome 2027 Fitness Challenge';
  ctx.fillStyle = '#2C2520';
  ctx.font = cardTitle.length > 22
    ? 'bold 46px Georgia, serif'
    : 'bold 58px Georgia, serif';
  ctx.fillText(cardTitle, 84, 212);

  // Subtitle names
  ctx.fillStyle = '#6E6259';
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(formatParticipantNamesList(state.participants), 84, 258);

  // Hero stat card
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 84, 298, W - 168, 210, 32);
  ctx.fill();
  ctx.strokeStyle = '#EADFD4';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#2C2520';
  ctx.font = '800 84px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(recap.combinedReps.toLocaleString(), 126, 402);

  ctx.fillStyle = '#6E6259';
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('TOTAL REPS TOGETHER', 126, 448);

  // Right side pills inside Hero Card
  ctx.fillStyle = '#E8F5EC';
  roundRect(ctx, 640, 336, 310, 56, 28);
  ctx.fill();
  ctx.fillStyle = '#287542';
  ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`${recap.combinedPct}% of 5-Day Goal`, 676, 373);

  ctx.fillStyle = '#FFF5DA';
  roundRect(ctx, 640, 408, 310, 56, 28);
  ctx.fill();
  ctx.fillStyle = '#9B6A00';
  ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`★ ${recap.teamSyncDays} / 5 Team Sync Days`, 670, 445);

  // Exercise breakdown bars
  ctx.fillStyle = '#2C2520';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('Movement Breakdown', 84, 578);

  EXERCISES.forEach((ex, i) => {
    const y = 610 + i * 114;
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 84, y, W - 168, 94, 22);
    ctx.fill();
    ctx.strokeStyle = '#EADFD4';
    ctx.stroke();

    ctx.fillStyle = '#2C2520';
    ctx.font = '800 26px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(ex.label, 118, y + 40);

    const exTotal = recap.exerciseTotals[ex.key];
    ctx.font = '800 28px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${exTotal.toLocaleString()} reps`, W - 118, y + 40);
    ctx.textAlign = 'left';

    // Multi-participant bar
    const barX = 118;
    const barY = y + 58;
    const barW = W - 236;
    const barH = 16;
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

  // Compact stamp summary section
  const stampsY = 980;
  ctx.fillStyle = '#2C2520';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('Consistency Stamps (Days 1–5)', 84, stampsY);

  const displayParticipants = state.participants.slice(0, 4);
  const cols = displayParticipants.length === 1 ? 1 : 2;
  const cardGap = 24;
  const cardW = (W - 168 - (cols - 1) * cardGap) / cols;
  const cardH = displayParticipants.length > 2 ? 120 : 196;

  displayParticipants.forEach((p, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = 84 + col * (cardW + cardGap);
    const y = stampsY + 26 + row * (cardH + 16);
    const pal = getParticipantPalette(p);

    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, x, y, cardW, cardH, 22);
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = pal.color;
    ctx.beginPath();
    ctx.arc(x + 30, y + 32, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2C2520';
    ctx.font = '800 22px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(p.name, x + 52, y + 40);

    const gridTop = y + 60;
    const rowStep = displayParticipants.length > 2 ? 18 : 38;
    const cellW = Math.min(48, (cardW - 110) / 5);

    EXERCISES.forEach((ex, rIdx) => {
      const ry = gridTop + rIdx * rowStep;
      if (displayParticipants.length <= 2) {
        ctx.fillStyle = '#6E6259';
        ctx.font = '600 17px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(ex.label.slice(0, 5), x + 22, ry + 20);
      }
      for (let d = 1; d <= 5; d += 1) {
        const prog = getExerciseProgress(state, d, p.id, ex.key);
        const cx = x + (displayParticipants.length <= 2 ? 96 : 24) + (d - 1) * (cellW + 8);
        const ch = displayParticipants.length > 2 ? 13 : 28;
        if (prog.completed && prog.bonus > 0) {
          ctx.fillStyle = '#F4B942';
        } else if (prog.completed) {
          ctx.fillStyle = '#3DA35D';
        } else if (prog.count > 0) {
          ctx.fillStyle = pal.soft;
        } else {
          ctx.fillStyle = '#F0E6DC';
        }
        roundRect(ctx, cx, ry, cellW, ch, 6);
        ctx.fill();
      }
    });
  });

  // Footer
  ctx.fillStyle = '#6E6259';
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `Peak Energy Day: Day ${recap.peakDay.day} (${recap.peakDay.total.toLocaleString()} reps)  ·  Bonus Reps: +${recap.totalBonusReps}`,
    W / 2,
    H - 76
  );

  const link = document.createElement('a');
  link.download = 'fitness-4-fun-recap.png';
  link.href = c.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  link.remove();
}
