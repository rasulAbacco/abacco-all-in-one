/**
 * Call-out for the pickup screen: a short two-tone chime (Web Audio, no sound file) and the order number spoken by
 * the browser's speech synthesis. Browsers only allow sound after someone has tapped the page once, so the screen
 * asks for one tap ("Tap to turn on sound") and remembers the choice on this device.
 */
const SOUND_KEY = 'abacco.pickup.sound';

export const soundPreference = {
  get: () => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } },
  set: (on) => { try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* private mode */ } },
};

let audioCtx = null;
/** Creates / resumes the audio context; call from a tap so later chimes are allowed. */
export function unlockAudio(win = globalThis.window) {
  try {
    const Ctx = win?.AudioContext || win?.webkitAudioContext;
    if (!Ctx) return false;
    audioCtx = audioCtx || new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    // Some browsers also need one utterance from a tap before speech works later.
    if (win.speechSynthesis && !unlockAudio.spoken) { win.speechSynthesis.speak(new win.SpeechSynthesisUtterance('')); unlockAudio.spoken = true; }
    return true;
  } catch { return false; }
}

/** Ding-dong (660 Hz then 880 Hz, with a soft decay). Resolves when it has finished. */
export function playChime(win = globalThis.window) {
  return new Promise((resolve) => {
    try {
      const Ctx = win?.AudioContext || win?.webkitAudioContext;
      if (!Ctx) return resolve(false);
      audioCtx = audioCtx || new Ctx();
      const ctx = audioCtx; const t0 = ctx.currentTime;
      [[660, 0], [880, 0.28]].forEach(([f, at]) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.25, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.6);
        o.connect(g); g.connect(ctx.destination); o.start(t0 + at); o.stop(t0 + at + 0.62);
      });
      setTimeout(() => resolve(true), 950);
    } catch { resolve(false); }
  });
}

/** Speaks the text (English voice when there is one). Resolves when done, or after a safety time-out. */
export function speak(text, win = globalThis.window) {
  return new Promise((resolve) => {
    const synth = win?.speechSynthesis;
    if (!synth || !win.SpeechSynthesisUtterance || !text) return resolve(false);
    const u = new win.SpeechSynthesisUtterance(text);
    u.rate = 0.92; u.pitch = 1; u.volume = 1;
    const voice = synth.getVoices?.().find((v) => /^en/i.test(v.lang));
    if (voice) u.voice = voice;
    const done = () => { clearTimeout(timer); resolve(true); };
    const timer = setTimeout(done, 8000);
    u.onend = done; u.onerror = done;
    synth.speak(u);
  });
}

/**
 * Plays call-outs one after the other (two orders ready at once are both heard). `show(item)` puts the big banner up;
 * each call: chime, then the words, then the banner stays a moment. Returns { push, clear }.
 */
export function createAnnouncer({ show, hide, chime = playChime, say = speak, hold = (ms) => new Promise((r) => setTimeout(r, ms)), options = () => ({ chime: true, announce: true, sound: true }) }) {
  const queue = [];
  let busy = false;
  async function run() {
    if (busy) return;
    busy = true;
    while (queue.length) {
      const item = queue.shift();
      const o = options();
      show?.(item);
      if (o.sound && o.chime) await chime();
      if (o.sound && o.announce) await say(item.text);
      await hold(o.sound && (o.chime || o.announce) ? 2500 : 5000);
      hide?.(item);
    }
    busy = false;
  }
  return {
    push(item) { if (!queue.some((q) => q.key === item.key)) queue.push(item); return run(); },
    clear() { queue.length = 0; },
    get pending() { return queue.length; },
  };
}
