// Synthesized Web Audio API tavern dice & brass chime effects + cross-platform haptics (Android Vibration API & iOS Taptic Engine switch)

let audioCtx: AudioContext | null = null;
let iosHapticLabel: HTMLLabelElement | null = null;
let hapticTimers: number[] = [];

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

function getIOSHapticLabel(): HTMLLabelElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  if (iosHapticLabel && document.body.contains(iosHapticLabel)) {
    return iosHapticLabel;
  }

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = '__triman_haptic_switch';
  input.setAttribute('switch', '');
  input.setAttribute('aria-hidden', 'true');
  input.tabIndex = -1;
  input.style.cssText =
    'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;margin:0;padding:0;border:0;';

  const label = document.createElement('label');
  label.htmlFor = input.id;
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText =
    'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;margin:0;padding:0;border:0;';

  document.body.appendChild(input);
  document.body.appendChild(label);
  iosHapticLabel = label;
  return label;
}

function clearPendingHaptics() {
  for (const id of hapticTimers) {
    window.clearTimeout(id);
  }
  hapticTimers = [];
}

function pulseIOSHaptic(delaysMs: number[]) {
  const label = getIOSHapticLabel();
  if (!label) return;
  clearPendingHaptics();

  for (const delay of delaysMs) {
    if (delay === 0) {
      try {
        label.click();
      } catch {
        // Ignore on unsupported browsers
      }
    } else {
      const id = window.setTimeout(() => {
        try {
          label.click();
        } catch {
          // Ignore on unsupported browsers
        }
      }, delay);
      hapticTimers.push(id);
    }
  }
}

export type HapticStyle = 'tap' | 'roll' | 'pass' | 'score' | 'celebrate' | 'chug' | 'poke';

export function triggerHaptic(style: HapticStyle) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    const patterns: Record<HapticStyle, number | number[]> = {
      tap: 8,
      roll: [14, 30, 18],
      pass: 18,
      score: [35, 30, 55],
      celebrate: [30, 25, 35, 25, 65],
      chug: [70, 35, 70, 35, 110],
      poke: [45, 55, 55],
    };
    try {
      navigator.vibrate(patterns[style]);
      return;
    } catch {
      // Fallback below
    }
  }

  // iOS Safari 17.4+ native Taptic Engine pulse via hidden switch control
  const iosPulses: Record<HapticStyle, number[]> = {
    tap: [0],
    roll: [0],
    pass: [0],
    score: [0, 85],
    celebrate: [0, 80, 160],
    chug: [0, 75, 150, 235],
    poke: [0, 110, 220],
  };
  pulseIOSHaptic(iosPulses[style]);
}

/** Subtle tactile tick for tabs, switches, and +/- buttons */
export function triggerTapHaptic(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic('tap');
}

/** Realistic wooden/bone dice clacks during a roll */
export function playDiceRollSound(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic('roll');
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

/** Warm brass chime when Triman drinks, is crowned, or a standard rule lands */
export function playTrimanChime(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic('score');
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [440, 554.37, 659.25];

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

/** Celebratory ascending chime for Doubles, Fingers, or Tournée Générale */
export function playDoubleChime(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic('celebrate');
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

/** Heavy impact chord & haptic for Cul sec (Double 3 / Double 1) */
export function playChugChime(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic('chug');
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [329.63, 440, 554.37, 659.25];

  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + i * 0.045);

    gain.gain.setValueAtTime(0.001, now + i * 0.045);
    gain.gain.linearRampToValueAtTime(0.11, now + i * 0.045 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.42);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.045);
    osc.stop(now + i * 0.045 + 0.44);
  });
}

/** Soft low thud & light tick when nothing happens and dice pass */
export function playPassTurnSound(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic('pass');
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

/** Crisp double brass bell ding + tactile vibration when nudged on your turn */
export function playPokeBell(enabled: boolean) {
  if (!enabled) return;
  triggerHaptic('poke');
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const strikes = [0, 0.16];
  const harmonics = [
    { freq: 880, gain: 0.095 },
    { freq: 1318.51, gain: 0.055 },
  ];

  for (const offset of strikes) {
    for (const h of harmonics) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(h.freq, now + offset);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(h.gain, now + offset + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.26);
    }
  }
}
