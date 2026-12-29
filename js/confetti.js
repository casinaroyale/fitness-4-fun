const WARM_COLORS = ['#2E9A54', '#E8AE38', '#44B46A', '#F2C65C', '#D4CBBF'];

let canvas = null;
let ctx = null;
let particles = [];
let rafId = null;

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function resizeCanvas() {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

export function initConfetti(canvasEl) {
  canvas = canvasEl;
  if (!canvas) return;
  ctx = canvas.getContext('2d');
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
}

function startLoop() {
  if (rafId || !ctx || !canvas) return;
  const tick = () => {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particles = particles.filter(p => p.life > 0);
    particles.forEach(p => {
      p.life -= 1;
      p.vy += p.gravity;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;

      if (p.shape === 'star') {
        drawStar(ctx, 0, 0, 5, p.size, p.size * 0.45);
        ctx.fill();
      } else if (p.shape === 'heart') {
        drawHeart(ctx, 0, 0, p.size * 1.15);
        ctx.fill();
      } else if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      }

      ctx.restore();
    });

    if (particles.length > 0) {
      rafId = requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      rafId = null;
    }
  };
  rafId = requestAnimationFrame(tick);
}

function drawStar(c, cx, cy, spikes, outerR, innerR) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  c.beginPath();
  c.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i += 1) {
    c.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    c.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  c.closePath();
}

function drawHeart(c, x, y, size) {
  c.beginPath();
  const topY = y - size * 0.3;
  c.moveTo(x, y + size * 0.55);
  c.bezierCurveTo(x - size, y, x - size * 0.9, topY - size * 0.6, x, topY);
  c.bezierCurveTo(x + size * 0.9, topY - size * 0.6, x + size, y, x, y + size * 0.55);
  c.closePath();
}

function spawnParticle(opts) {
  particles.push({
    x: opts.x,
    y: opts.y,
    vx: opts.vx,
    vy: opts.vy,
    gravity: opts.gravity ?? 0.24,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.22,
    size: opts.size ?? (5 + Math.random() * 5),
    color: opts.color ?? WARM_COLORS[Math.floor(Math.random() * WARM_COLORS.length)],
    shape: opts.shape ?? 'rect',
    life: opts.life ?? (65 + Math.floor(Math.random() * 35)),
    maxLife: opts.life ?? 85
  });
}

export function burstAtElement(el, accentColor) {
  if (!ctx || prefersReducedMotion()) return;
  let x = window.innerWidth / 2;
  let y = window.innerHeight * 0.4;
  if (el && typeof el.getBoundingClientRect === 'function') {
    const rect = el.getBoundingClientRect();
    x = rect.left + rect.width / 2;
    y = rect.top + rect.height / 2;
  }
  const palette = accentColor ? [accentColor, '#E8AE38', '#2E9A54', '#44B46A', '#D4CBBF'] : WARM_COLORS;
  for (let i = 0; i < 24; i += 1) {
    const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.25;
    const speed = 3 + Math.random() * 5.2;
    spawnParticle({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.2,
      color: palette[i % palette.length],
      shape: i % 4 === 0 ? 'star' : 'rect',
      life: 52 + Math.floor(Math.random() * 24)
    });
  }
  startLoop();
}

export function celebrateSweep() {
  if (!ctx || prefersReducedMotion()) return;
  const w = window.innerWidth;
  for (let i = 0; i < 65; i += 1) {
    spawnParticle({
      x: Math.random() * w,
      y: -15 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 2.2 + Math.random() * 3.5,
      gravity: 0.14,
      color: WARM_COLORS[i % WARM_COLORS.length],
      shape: i % 5 === 0 ? 'circle' : 'rect',
      size: 6 + Math.random() * 6,
      life: 95 + Math.floor(Math.random() * 45)
    });
  }
  startLoop();
}

export function celebrateTeamSync() {
  if (!ctx || prefersReducedMotion()) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let i = 0; i < 56; i += 1) {
    const fromLeft = i % 2 === 0;
    spawnParticle({
      x: fromLeft ? w * 0.08 : w * 0.92,
      y: h * 0.65,
      vx: (fromLeft ? 1 : -1) * (4 + Math.random() * 6.5),
      vy: -(6.5 + Math.random() * 6),
      gravity: 0.19,
      color: i % 3 === 0 ? '#E8AE38' : (i % 3 === 1 ? '#2E9A54' : '#FCFBF9'),
      shape: i % 2 === 0 ? 'heart' : 'star',
      size: 7 + Math.random() * 5,
      life: 95 + Math.floor(Math.random() * 35)
    });
  }
  startLoop();
}

export function celebrateFinale() {
  if (!ctx || prefersReducedMotion()) return;
  celebrateSweep();
  setTimeout(() => celebrateTeamSync(), 240);
}
