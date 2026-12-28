/** World 3's two end screens: a death (back to the last safe place), and the finished world. */
import { useApp } from '../../core/appStore';
import { worldBest } from '../../core/campaign';
import { useScore } from '../level01/score';
import { useWard } from './store';

export function WardOver({ onMenu }: { onMenu: () => void }) {
  const deaths = useWard((s) => s.deaths);
  const at = useWard((s) => s.checkpoint?.id);
  return (
    <section className="screen solid over" role="alert">
      <h2>THE NIGHT WARD</h2>
      <h1>SHE HEARD YOU</h1>
      <p>{at === 'C1' ? 'You will wake in the courtyard.' : 'You will wake at the last safe place.'}</p>
      <dl className="summary"><dt>Times fallen</dt><dd>{deaths}</dd></dl>
      <div className="menu">
        <button onClick={() => useWard.getState().retry()}>Try again</button>
        <button onClick={onMenu}>Main menu</button>
      </div>
    </section>
  );
}
export function WardEnding() {
  const { q, deaths } = useWard.getState();
  const score = useScore((s) => s.score);
  const felled = score.given.filter((g) => g.startsWith('orderly:')).length;
  return (
    <section className="screen ward-dawn fade-in" aria-label="World 3 complete">
      <h2>THE NIGHT WARD</h2>
      <h1>The third fragment is yours</h1>
      <p>World 4 is unlocked.</p>
      <dl className="summary">
        <dt>Score</dt><dd>{score.total}</dd>
        <dt>Best score</dt><dd>{worldBest(3)}</dd>
        <dt>Names found</dt><dd>{q.bands.length} / 5</dd>
        <dt>Orderlies felled</dt><dd>{felled}</dd>
        <dt>Times fallen</dt><dd>{deaths}</dd>
      </dl>
      <div className="menu">
        <button onClick={() => useApp.getState().setPhase('worlds')}>World selection</button>
        <button onClick={() => useApp.getState().setPhase('title')}>Main menu</button>
      </div>
    </section>
  );
}
