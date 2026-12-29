let audioCtx = null;
let enabled = true;

function getCtx() {
  if (!enabled) return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      audioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundEnabled(val) {
  enabled = Boolean(val);
}

export function isSoundEnabled() {
  return enabled;
}

function playTone({ freq, start = 0, duration = 0.14, type = 'triangle', volume = 0.08 }) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playRepPop(progressRatio = 0.5) {
  const clamped = Math.max(0, Math.min(1, progressRatio));
  const baseFreq = 523.25 + clamped * 260; // C5 rising smoothly toward ~G5
  playTone({ freq: baseFreq, duration: 0.1, type: 'triangle', volume: 0.065 });
}

export function playTargetHit() {
  // Bright ascending major triad chime: C5 -> E5 -> G5 -> C6
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    playTone({ freq, start: i * 0.065, duration: 0.24, type: 'triangle', volume: 0.085 });
  });
}

export function playDailySweep() {
  // Warm celebratory arpeggio flourish
  const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
  notes.forEach((freq, i) => {
    playTone({ freq, start: i * 0.06, duration: 0.3, type: 'sine', volume: 0.08 });
  });
}

export function playTeamSync() {
  // Rich harmonic duo chord
  const chord = [523.25, 659.25, 783.99, 1046.5, 1174.66];
  chord.forEach((freq, i) => {
    playTone({ freq, start: i * 0.045, duration: 0.5, type: 'sine', volume: 0.065 });
  });
  playTone({ freq: 1567.98, start: 0.26, duration: 0.45, type: 'triangle', volume: 0.06 });
}

export function playFinale() {
  const seq = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
  seq.forEach((freq, i) => {
    playTone({ freq, start: i * 0.08, duration: 0.45, type: 'triangle', volume: 0.075 });
  });
}

export function playUndo() {
  playTone({ freq: 440, duration: 0.09, type: 'sine', volume: 0.05 });
  playTone({ freq: 349.23, start: 0.05, duration: 0.11, type: 'sine', volume: 0.045 });
}
