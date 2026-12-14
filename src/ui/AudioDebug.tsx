import { useEffect, useState } from 'react';

/** `?audiodebug`: what the sound system is doing, for checking on a real phone. */
export default function AudioDebug() {
  const [text, setText] = useState('Audio starts with the level.');
  useEffect(() => {
    const id = setInterval(() => {
      const stats = window.__audio?.stats();
      if (stats) {
        setText(
          [
            `${stats.state}${stats.paused ? ' (paused)' : ''}`,
            `loaded ${stats.loaded}, failed ${stats.failed.length}, voices ${stats.voices}`,
            `loops: ${Object.keys(stats.loops).join(' ') || 'none'}`,
            `playing: ${stats.playing.join(' ')}`,
            ...stats.failed,
          ].join('\n'),
        );
      }
    }, 500);
    return () => clearInterval(id);
  }, []);
  return <pre className="audio-debug">{text}</pre>;
}
