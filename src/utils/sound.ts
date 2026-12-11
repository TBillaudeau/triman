// Synthesized Web Audio API tavern dice & brass chime effects (100% offline, zero external files)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function triggerHaptic(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore on unsupported browsers
    }
  }
}

/** Realistic wooden/bone dice clacks during a roll */
export function playDiceRollSound(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic([18, 35, 22, 40, 28]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tapTimes = [0, 0.07, 0.15, 0.24, 0.34, 0.45];

  tapTimes.forEach((offset, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'triangle';
    const baseFreq = 260 + ((i * 73) % 190);
    osc.frequency.setValueAtTime(baseFreq, now + offset);
    osc.frequency.exponentialRampToValueAtTime(110, now + offset + 0.035);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900 + i * 120, now + offset);
    filter.Q.setValueAtTime(2.4, now + offset);

    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.linearRampToValueAtTime(0.14 - i * 0.012, now + offset + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.042);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + offset);
    osc.stop(now + offset + 0.045);
  });
}

/** Warm brass chime when Triman drinks or is crowned */
export function playTrimanChime(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic([40, 30, 60]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [440, 554.37, 659.25]; // A major warm brass chord

  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + i * 0.05);

    gain.gain.setValueAtTime(0.001, now + i * 0.05);
    gain.gain.linearRampToValueAtTime(0.08, now + i * 0.05 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.05);
    osc.stop(now + i * 0.05 + 0.38);
  });
}

/** Celebratory ascending chime for Doubles or Tournée Générale */
export function playDoubleChime(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic([30, 25, 30, 25, 55]);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];

  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + i * 0.055);

    gain.gain.setValueAtTime(0.001, now + i * 0.055);
    gain.gain.linearRampToValueAtTime(0.09, now + i * 0.055 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.055);
    osc.stop(now + i * 0.055 + 0.3);
  });
}

/** Soft low thud when nothing happens and dice pass */
export function playPassTurnSound(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic(16);
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(145, now + 0.14);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.07, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.17);
}
