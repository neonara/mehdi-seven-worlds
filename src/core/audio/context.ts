/**
 * The page's one AudioContext. Browsers only let it make sound after the player
 * touches the page, and phones can stop it again (a call, the screen locking), so
 * every tap and key press asks it to run.
 */
let context: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (!context && typeof window !== 'undefined' && window.AudioContext) {
    context = new window.AudioContext({ latencyHint: 'interactive' });
  }
  return context;
}

function wake() {
  const first = !context;
  const audio = getAudioContext();
  if (!audio || document.hidden) return;
  if (audio.state !== 'running') void audio.resume().catch(() => {});
  if (first) {
    // iPhone: play through the silent switch, and start one empty sound inside the gesture.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
    const source = audio.createBufferSource();
    source.buffer = audio.createBuffer(1, 1, audio.sampleRate);
    source.connect(audio.destination);
    source.start();
  }
}

function visibility() {
  if (!context) return;
  if (document.hidden) void context.suspend().catch(() => {});
  else void context.resume().catch(() => {});
}

const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const;

export function installAudioUnlock() {
  for (const type of GESTURES) window.addEventListener(type, wake, true);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    for (const type of GESTURES) window.removeEventListener(type, wake, true);
    document.removeEventListener('visibilitychange', visibility);
  };
}
