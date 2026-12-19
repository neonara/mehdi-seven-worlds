import { useState } from 'react';
import { useApp } from '../core/appStore';
import { bugsKilled } from '../core/combat/score';
import { bestScore, useScore } from '../levels/level01/score';
import { useGame } from '../levels/level01/story/store';
import { completionSummary } from '../levels/level01/story/story';

export function Ending() {
  const [more, setMore] = useState(false);
  const story = useGame((s) => s.story);
  const summary = completionSummary(story);
  const score = useScore((s) => s.score.total);
  const bugs = bugsKilled(useScore((s) => s.score));
  const killed = bugs.crawler + bugs.shellback;

  if (more) {
    return (
      <section className="screen solid fade-in">
        <p>Something lies beyond the village...</p>
        <p>More worlds await.</p>
        <p>To be continued...</p>
        <button onClick={() => useApp.getState().setPhase('worlds')}>World selection</button>
      </section>
    );
  }
  return (
    <section className="screen solid fade-in">
      <h2>FORGOTTEN VILLAGE</h2>
      <h1>LEVEL COMPLETE</h1>
      <p>The first door has opened.</p>
      <dl className="summary">
        <dt>Time</dt>
        <dd>{summary.time}</dd>
        <dt>Generator components</dt>
        <dd>{summary.components}</dd>
        <dt>Radio message</dt>
        <dd>{summary.radioHeard ? 'Discovered' : 'Missed'}</dd>
        <dt>Score</dt>
        <dd>{score}</dd>
        {killed > 0 && (
          <>
            <dt>Bugs killed</dt>
            <dd>{killed}</dd>
          </>
        )}
        <dt>Best score</dt>
        <dd>{Math.max(bestScore(), score)}</dd>
      </dl>
      <button onClick={() => setMore(true)}>Continue</button>
    </section>
  );
}
