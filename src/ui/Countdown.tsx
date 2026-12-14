/** The mission clock: top centre, plain until it matters, with a brief word at each warning. */
import { clockText, urgency, warningText } from '../core/missionClock';
import { useGame } from '../levels/level01/story/store';

/** How long a warning stays up, in shown seconds. */
const FLAG_SECONDS = 4;

export function Countdown() {
  const left = useGame((s) => s.left);
  const warning = useGame((s) => s.warning);
  // Seconds, not a timer of its own: pausing and coming back cannot replay an old warning.
  const flag = warning && warning.left - left < FLAG_SECONDS ? warning : null;
  return (
    <div className={`clock ${urgency(left)}`} role="timer" aria-label="Time left">
      <span className="time">{clockText(left)}</span>
      {flag && (
        <b key={flag.n} className="flag">
          {warningText(flag.left)}
        </b>
      )}
    </div>
  );
}
