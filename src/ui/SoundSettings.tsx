import { useVolumes } from '../core/audio/settings';
import { APPROVED_SOUNDS } from '../levels/level01/audio/approved';

const SLIDERS = [
  ['master', 'Master'],
  ['music', 'Music'],
  ['effects', 'Effects'],
  ['ambience', 'Ambience'],
] as const;

export function SoundSettings() {
  const volumes = useVolumes();
  return (
    <fieldset className="sound">
      <legend>Sound</legend>
      {APPROVED_SOUNDS.size === 0 && <p>No sound yet: the recordings are waiting for approval.</p>}
      {SLIDERS.map(([key, label]) => (
        <label key={key}>
          <span>{label}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(volumes[key] * 100)}
            onChange={(e) => volumes.change({ [key]: Number(e.target.value) / 100 })}
          />
        </label>
      ))}
      <button aria-pressed={volumes.muted} onClick={() => volumes.change({ muted: !volumes.muted })}>
        {volumes.muted ? 'Sound off' : 'Sound on'}
      </button>
    </fieldset>
  );
}
