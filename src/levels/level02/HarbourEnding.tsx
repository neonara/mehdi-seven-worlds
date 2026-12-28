/**
 * World 2's two end screens (Step A): drowned, and the ending. The ending shows the Keeper's two lines, then a summary that
 * says plainly this is a build. It records World 2 as finished, which unlocks World 3 and counts its fragment.
 */
import { useState } from 'react';
import { useApp } from '../../core/appStore';
import { useQuest } from './quest/store';
import { BOTTLES, ENDING_CARDS, OVER, STEP_A } from './quest/text';

export function HarbourOver({ onMenu }: { onMenu: () => void }) {
  const deaths = useQuest((s) => s.deaths);
  return (
    <section className="screen solid over" role="alert">
      <h2>{OVER.heading}</h2>
      <h1>{OVER.title}</h1>
      <dl className="summary">
        <dt>Times drowned</dt>
        <dd>{deaths}</dd>
      </dl>
      <div className="menu">
        <button onClick={() => useQuest.getState().retry()}>Retry</button>
        <button onClick={onMenu}>Main menu</button>
      </div>
    </section>
  );
}

export function HarbourEnding() {
  const [card, setCard] = useState(0);
  const q = useQuest((s) => s.q);
  const deaths = useQuest((s) => s.deaths);
  if (card < ENDING_CARDS.length) {
    return (
      <section className="screen solid cinematic card ending fade-in" aria-label="Ending">
        <p>{ENDING_CARDS[card]}</p>
        <button onClick={() => setCard(card + 1)}>Continue</button>
      </section>
    );
  }
  return (
    <section className="screen solid fade-in" aria-label="Step A complete">
      <h2>{STEP_A.heading}</h2>
      <h1>{STEP_A.title}</h1>
      <p>{STEP_A.note}</p>
      <dl className="summary">
        <dt>Messages read</dt>
        <dd>
          {q.bottles.length} / {Object.keys(BOTTLES).length}
        </dd>
        <dt>Times drowned</dt>
        <dd>{deaths}</dd>
      </dl>
      <div className="menu">
        <button onClick={() => useApp.getState().setPhase('worlds')}>World selection</button>
        <button onClick={() => useApp.getState().setPhase('title')}>Main menu</button>
      </div>
    </section>
  );
}
