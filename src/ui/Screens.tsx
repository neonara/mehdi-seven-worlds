import { useApp } from '../core/appStore';

export function TitleScreen({ backdrop, onNewGame }: { backdrop: string; onNewGame: () => void }) {
  return (
    <section className="screen title" style={{ backgroundImage: `url(${backdrop})` }}>
      <h1>MEHDI: THE SEVEN WORLDS</h1>
      <p>A journey through the unknown.</p>
      <button onClick={onNewGame}>New Game</button>
    </section>
  );
}

export function LoadingScreen() {
  const progress = useApp((s) => s.progress);
  return (
    <section className="screen solid" aria-live="polite">
      <p>Loading the village…</p>
      <progress value={progress} max={1} />
    </section>
  );
}

export function ReadyScreen({ isTouch, onStart }: { isTouch: boolean; onStart: () => void }) {
  return (
    <section className="screen">
      <h2>Forgotten Village</h2>
      <Controls isTouch={isTouch} />
      <button onClick={onStart}>{isTouch ? 'Tap to begin' : 'Click to enter'}</button>
    </section>
  );
}

export function PauseMenu({ isTouch, onResume }: { isTouch: boolean; onResume: () => void }) {
  return (
    <section className="screen">
      <h2>Paused</h2>
      <Controls isTouch={isTouch} />
      <button onClick={onResume}>Resume</button>
    </section>
  );
}

export function ErrorScreen() {
  const error = useApp((s) => s.error);
  return (
    <section className="screen solid" role="alert">
      <h2>The village could not be loaded</h2>
      <p>{error}</p>
      <button onClick={() => location.reload()}>Try again</button>
    </section>
  );
}

function Controls({ isTouch }: { isTouch: boolean }) {
  return isTouch ? (
    <p>Left thumb to move · drag on the right to look</p>
  ) : (
    <p>WASD / ZQSD or arrows to move · mouse to look · Shift to run · Esc to pause</p>
  );
}
