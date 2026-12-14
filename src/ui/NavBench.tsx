/** Opened with `?navbench`: measures the Watcher's pathfinding on this device. */
import { useState } from 'react';
import { benchmark } from '../levels/level01/watcher/bench';

export default function NavBench() {
  const [result, setResult] = useState<ReturnType<typeof benchmark> | 'running' | null>(null);
  const run = () => {
    setResult('running');
    // Let the label paint before the main thread is busy.
    setTimeout(() => setResult(benchmark()), 50);
  };
  const ms = (v: number) => `${v.toFixed(2)} ms`;

  return (
    <div className="nav-bench">
      <button type="button" onClick={run} disabled={result === 'running'}>
        {result === 'running' ? 'Measuring…' : 'Measure pathfinding'}
      </button>
      {result && result !== 'running' && (
        <dl>
          <dt>Grid build</dt>
          <dd>{ms(result.buildMs)}</dd>
          <dt>Path, average</dt>
          <dd>{ms(result.averageMs)}</dd>
          <dt>Path, 99th / worst</dt>
          <dd>
            {ms(result.p99Ms)} / {ms(result.worstMs)}
          </dd>
          <dt>Watcher per frame</dt>
          <dd>{ms(result.frameMs)}</dd>
          <dt>Verdict</dt>
          <dd>{result.withinBudget ? 'Grid is fine' : 'Too slow: use waypoints'}</dd>
        </dl>
      )}
    </div>
  );
}
