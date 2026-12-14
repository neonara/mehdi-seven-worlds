import script from '../data/level01.dialogue.json';
import { useGame } from '../levels/level01/story/store';
import { objective } from '../levels/level01/story/story';
import { resume } from '../player/session';
import { Parts } from './Hud';
import { Objectives } from './MapView';

const RADIO = ['radio.1', 'radio.2', 'radio.3', 'radio.4', 'radio.5'] as const;
const NOTE = ['note.1', 'note.2', 'note.3', 'note.4'] as const;

const read = (ids: readonly (keyof typeof script)[]) => ids.map((id) => script[id].text).join(' ');

export function Journal() {
  const story = useGame((s) => s.story);
  return (
    <section className="screen solid journal">
      <h2>Journal</h2>
      <p>{objective(story)}</p>
      <Parts />
      <Objectives />
      {story.radioHeard && (
        <p>
          <b>Radio message.</b> “{read(RADIO)}”
        </p>
      )}
      {story.noteRead && (
        <p>
          <b>The old note.</b> “{read(NOTE)}”
        </p>
      )}
      <button onClick={resume}>Close</button>
    </section>
  );
}
