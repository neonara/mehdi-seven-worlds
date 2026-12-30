/** The view through the scope: a dark tube round a fine reticle, and how far away what it is on is. Decides nothing. */
import { useScope } from '../player/scope';
import { BAZOOKA } from '../core/combat/config';

const TICKS = [10, 20, 30, 40];

export function ScopeView() {
  const { on, metres, head } = useScope();
  if (!on) return null;
  return (
    <div className={`scope${head ? ' on-head' : ''}`} data-testid="scope" data-head={head} aria-hidden="true">
      <svg viewBox="-100 -100 200 200">
        <circle className="rim" r="99" />
        {/* Heavy posts from the edge, thin lines to the middle, and a gap so that nothing covers the target. */}
        <path className="post" d="M-99 0H-52M52 0H99M0 99V52" />
        <path className="line" d="M-52 0H-4M4 0H52M0 -99V-4M0 4V52" />
        <path className="line" d={TICKS.map((t) => `M${t} -1.6V1.6M${-t} -1.6V1.6M-1.6 ${t}H1.6`).join('')} />
        <circle className="dot" r="0.7" />
        {head && <path className="lock" d="M-9 -5V-9H-5M5 -9H9V-5M9 5V9H5M-5 9H-9V5" />}
      </svg>
      <p>
        <span>{BAZOOKA.scope.zoom}×</span>
        <span data-testid="scope-range">{metres === null ? '– –' : `${metres} m`}</span>
      </p>
    </div>
  );
}
