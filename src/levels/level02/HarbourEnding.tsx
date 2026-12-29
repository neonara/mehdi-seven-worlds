/**
 * World 2's two end screens: drowned, and the ending. The ending shows the Keeper's two lines, then a summary.
 * It records World 2 as finished, which unlocks World 3 and counts its fragment.
 */
import { useState } from 'react';
import { useApp } from '../../core/appStore';
import { useQuest } from './quest/store';
import { BOTTLES, ENDING_CARDS, DONE, OVER } from './quest/text';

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
    <section className="screen solid fade-in" aria-label="World 2 complete">
      <h2>{DONE.heading}</h2>
      <h1>{DONE.title}</h1>
      <p>{DONE.note}</p>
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
