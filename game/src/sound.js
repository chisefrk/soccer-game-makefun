// Tiny procedural sounds from the WebAudio API: a referee's whistle, a kick thump and a
// short goal jingle. Everything is synthesised (no audio files, nothing fetched) and every
// call is guarded, so a browser without audio simply stays silent.

let ctx = null;

function ensureContext() {
  if (ctx !== null) return ctx;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    ctx = new AudioCtor();
  } catch {
    return null;
  }
  return ctx;
}

function tone(freqFrom, freqTo, seconds, type, gainPeak, when = 0) {
  const audio = ensureContext();
  if (audio === null) return;
  try {
    const t0 = audio.currentTime + when;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), t0 + seconds);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  } catch {
    // A failed beep must never break the game.
  }
}

export const sound = {
  /** Call from a user gesture so the browser lets the context start. */
  unlock() {
    const audio = ensureContext();
    if (audio !== null && audio.state === 'suspended') audio.resume().catch(() => {});
  },
  kick() {
    tone(140, 55, 0.09, 'sine', 0.25);
  },
  whistle(times = 1) {
    for (let i = 0; i < times; i += 1) tone(2350, 2100, 0.16, 'square', 0.06, i * 0.22);
  },
  goal() {
    tone(523, 523, 0.11, 'triangle', 0.22);
    tone(659, 659, 0.11, 'triangle', 0.22, 0.11);
    tone(784, 784, 0.2, 'triangle', 0.26, 0.22);
  },
};
