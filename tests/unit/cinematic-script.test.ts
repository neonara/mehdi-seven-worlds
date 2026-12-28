import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../../src/data/audio.manifest.json';
import dialogue from '../../src/data/level01.dialogue.json';
import { lineSeconds } from '../../src/core/dialogue';
import { APPROVED_SOUNDS } from '../../src/levels/level01/audio/approved';
import { DURATION, IMAGES, SCRIPT, VILLAGE_LAMP, type ImageId } from '../../src/cinematic/script';
import { audibleCues, sample } from '../../src/cinematic/timeline';

/** Width and height from a PNG's header. */
function pngSize(path: string) {
  const b = readFileSync(path);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

/** Width and height from a WebP's header (lossless, extended or lossy). */
function webpSize(path: string) {
  const b = readFileSync(path);
  expect(b.toString('ascii', 0, 4)).toBe('RIFF');
  expect(b.toString('ascii', 8, 12)).toBe('WEBP');
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8L') {
    return {
      width: 1 + (b[21] | ((b[22] & 0x3f) << 8)),
      height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)),
    };
  }
  if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  if (kind === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  throw new Error(`not a WebP: ${kind}`);
}

const IDS = Object.keys(IMAGES) as ImageId[];
const allText = [
  ...SCRIPT.cards.map((c) => c.text),
  // The other wordings under review are held to the same rules.
  ...SCRIPT.cards.flatMap((c) => c.alternatives ?? []),
  ...SCRIPT.captions.map((c) => c.text),
  ...SCRIPT.cues.flatMap((c) => (c.caption ? [c.caption] : [])),
];

describe('the cinematic stills', () => {
  it('are Mehdi\'s four approved stills and nothing of Nour\'s', () => {
    expect([...IDS].sort()).toEqual(['front', 'portrait', 'profile', 'rear']);
    const approved = [
      'game_media/Cinematic Portrait of a Doctor in Scrubs.png',
      'game_media/Confident Doctor in Navy Scrubs.png',
      'game_media/Medical Professional in Profile.png',
      'game_media/Rear View Medical Professional in Navy Scrubs.png',
    ];
    expect(IDS.map((id) => IMAGES[id].source).sort()).toEqual([...approved].sort());
    for (const id of IDS) {
      expect(IMAGES[id].url).toMatch(/^assets\/cinematic\/mehdi-[a-z]+\.webp$/);
      expect(`${IMAGES[id].url} ${IMAGES[id].source}`).not.toMatch(/nour|supplied|references/i);
    }
    // The folder holds these four, the opening film's two copies (film.ts), and the revised opening's one portrait of Nour (see cinematic-nour.test.ts):
    // no framed photograph, no whole character sheet.
    expect(readdirSync('public/assets/cinematic').sort()).toEqual(
      [...IDS.map((id) => IMAGES[id].url.split('/').pop()!), 'nour-portrait.webp', 'opening-film-1080.mp4', 'opening-film-720.mp4'].sort(),
    );
  });

  it('are shipped with the source\'s own pixels and proportions', () => {
    for (const id of IDS) {
      const image = IMAGES[id];
      expect(existsSync(`public/${image.url}`), image.url).toBe(true);
      expect(existsSync(image.source), image.source).toBe(true);
      const shipped = webpSize(`public/${image.url}`);
      expect(shipped, image.url).toEqual({ width: image.width, height: image.height });
      expect(pngSize(image.source), image.source).toEqual(shipped);
    }
  });

  it('are recorded in the asset provenance', () => {
    const text = readFileSync('public/assets/PROVENANCE.md', 'utf8');
    for (const id of IDS) expect(text).toContain(`\`${IMAGES[id].url.replace('assets/', '')}\``);
  });

  it('are the only pictures the script uses, each at a real time', () => {
    for (const s of SCRIPT.stills) {
      expect(IDS).toContain(s.image);
      expect(s.from).toBeGreaterThanOrEqual(0);
      expect(s.to).toBeLessThanOrEqual(DURATION);
      expect(s.fadeIn + s.fadeOut).toBeLessThanOrEqual(s.to - s.from);
      expect(s.push[0]).toBe(1);
    }
  });
});

describe('the script', () => {
  it('runs about two minutes', () => {
    expect(SCRIPT.duration).toBe(DURATION);
    expect(DURATION).toBeGreaterThanOrEqual(110);
    expect(DURATION).toBeLessThanOrEqual(135);
  });

  it('keeps every card and caption short, readable, ordered and on its own', () => {
    for (const lines of [SCRIPT.cards, SCRIPT.captions]) {
      expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
      let previousEnd = 0;
      for (const line of lines) {
        expect(line.text.length, line.text).toBeLessThanOrEqual(60);
        expect(line.from, line.id).toBeGreaterThanOrEqual(previousEnd);
        expect(line.to, line.id).toBeLessThanOrEqual(DURATION);
        // Up long enough to read at the game's own reading rule, with a third to spare for the fades.
        expect(line.to - line.from, line.text).toBeGreaterThanOrEqual(1.3 * lineSeconds(line.text));
        previousEnd = line.to;
      }
    }
    // A card and a caption are never up together.
    for (const card of SCRIPT.cards) {
      for (const cap of SCRIPT.captions) expect(card.to <= cap.from || cap.to <= card.from, `${card.id} / ${cap.id}`).toBe(true);
    }
  });

  it('marks every line for review and none as final', () => {
    for (const line of [...SCRIPT.cards, ...SCRIPT.captions]) expect(['new', 'proposed', 'review']).toContain(line.status);
    const review = SCRIPT.cards.filter((c) => c.status === 'review');
    expect(review.map((c) => c.id)).toEqual(['card.light']);
    expect(review[0].alternatives!.length).toBeGreaterThanOrEqual(2);
    expect(review[0].alternatives).not.toContain(review[0].text);
  });

  it('takes the proposed lines from the story proposal word for word', () => {
    const bible = readFileSync('design/story-bible-proposal.md', 'utf8').replaceAll('...', '…');
    const proposed = [...SCRIPT.cards, ...SCRIPT.captions].filter((l) => l.status === 'proposed');
    expect(proposed.length).toBe(4);
    for (const line of proposed) expect(bible, line.text).toContain(line.text);
  });

  it('says nothing about who Nour is to Mehdi, whether she is alive, or any later world', () => {
    const text = allText.join(' ').toLowerCase();
    for (const forbidden of [
      /alive/, /birthday/, /cake/, /candle/, /watcher/, /generator/, /bell/,
      /lighthouse|night ward|archive|glass garden|winter line|keeper's house|drowned/,
      /girlfriend|boyfriend|wife|husband|fianc|partner|married|lover|\blove|together|kiss|home\b/,
      /remember|memory|memories|yesterday|used to/,
    ]) {
      expect(text, String(forbidden)).not.toMatch(forbidden);
    }
  });

  it('keeps the Keeper unseen: one cold line and no picture', () => {
    expect(SCRIPT.cards.filter((c) => c.tone === 'keeper').map((c) => c.text)).toEqual(['Nobody comes.']);
  });

  it('leaves the game\'s own title and World 1 cards alone: none is repeated', () => {
    const own = new Set(Object.values(dialogue).map((d) => d.text.toLowerCase()));
    for (const text of allText) {
      expect(own.has(text.toLowerCase()), text).toBe(false);
      expect(text).not.toMatch(/seven worlds|forgotten village/i);
    }
  });
});

describe('the seven lights', () => {
  it('are seven, left to right, and only the first is warm and stays', () => {
    const lights = SCRIPT.lights;
    expect(lights).toHaveLength(7);
    expect(lights.map((l) => l.x)).toEqual([...lights.map((l) => l.x)].sort((a, b) => a - b));
    expect(lights.every((l) => l.x > 0 && l.x < 1)).toBe(true);
    expect(lights[0].color).toBe(VILLAGE_LAMP);
    expect(lights[0].fadesOut).toBeUndefined();
    for (const l of lights.slice(1)) {
      expect(l.color).not.toBe(VILLAGE_LAMP);
      expect(l.fadesOut).toBeDefined();
      // Mysterious: no name, no label, nothing but a light.
      expect(Object.keys(l).sort()).toEqual(['appears', 'color', 'fadesOut', 'id', 'peak', 'x']);
    }
    expect(lights[0].peak).toBeGreaterThan(lights[1].peak);
  });

  it('shows the first as the village\'s own street lamp', () => {
    const village = readFileSync('src/levels/level01/VillageProps.tsx', 'utf8');
    expect(village).toContain(`new Color('${VILLAGE_LAMP}')`);
  });
});

describe('the flicker', () => {
  it('never flashes more than three times in any second, and the pool dies for good', () => {
    const all = [...SCRIPT.pool.flickers, ...SCRIPT.lights.flatMap((l) => l.flickers ?? [])];
    const starts = all.map((f) => f.at).sort((a, b) => a - b);
    for (const f of all) {
      expect(f.length).toBeGreaterThan(0);
      expect(f.depth).toBeGreaterThan(0);
      expect(f.depth).toBeLessThanOrEqual(1);
    }
    for (const start of starts) expect(starts.filter((s) => s >= start && s < start + 1).length).toBeLessThanOrEqual(3);
    for (const f of SCRIPT.pool.flickers) expect(f.at + f.length).toBeLessThan(SCRIPT.pool.diesAt);
    expect(sample(SCRIPT.pool.level, SCRIPT.pool.diesAt + 0.5)).toBe(0);
    expect(sample(SCRIPT.pool.level, SCRIPT.pool.diesAt - 1)).toBeGreaterThan(0.3);
  });
});

describe('the sound cues', () => {
  const ids = SCRIPT.cues.map((c) => c.id);

  it('are silent until the owner picks and approves: only the rain (C10) has a sound, and it is approved', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(SCRIPT.cues.filter((c) => c.sound !== null).map((c) => `${c.id}:${c.sound}`)).toEqual(['cue.rain:amb.rain']);
    expect(audibleCues(SCRIPT, APPROVED_SOUNDS).map((c) => c.id)).toEqual(['cue.rain']);
    // A chosen sound is always one of the cue's own candidates from the listening sheet.
    for (const c of SCRIPT.cues) if (c.sound) expect(c.candidates).toContain(c.sound);
    // The cinematic adds nothing to what the game plays.
    expect([...APPROVED_SOUNDS].filter((s) => s.startsWith('cinematic'))).toEqual([]);
  });

  it('offer only sounds the project already holds', () => {
    const known = Object.keys(manifest.sounds);
    for (const cue of SCRIPT.cues) for (const sound of cue.candidates) expect(known, `${cue.id}: ${sound}`).toContain(sound);
  });

  it('match the listening sheet, cue by cue and file by file', () => {
    const sheet = readFileSync('game_media/review/cinematic-12-17/sounds.html', 'utf8');
    const sounds = manifest.sounds as Record<string, { files: { url: string }[] }>;
    const sheets = new Set(SCRIPT.cues.map((c) => c.sheet));
    expect([...sheets].sort()).toEqual(['C1', 'C10', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9']);
    for (const cue of SCRIPT.cues) {
      for (const sound of cue.candidates) {
        for (const file of sounds[sound].files) expect(sheet, `${cue.id}: ${file.url}`).toContain(file.url.split('/').pop()!);
      }
    }
  });

  it('keep the silence deliberate, and inside the dark', () => {
    const silence = SCRIPT.cues.find((c) => c.kind === 'silence')!;
    expect(silence.until! - silence.at).toBeGreaterThanOrEqual(2);
    expect(silence.at).toBeGreaterThanOrEqual(SCRIPT.pool.diesAt);
    for (const c of SCRIPT.cues.filter((c) => c.kind === 'effect' && c.id !== 'cue.light-dies')) {
      expect(c.at < silence.at || c.at >= silence.until!, c.id).toBe(true);
    }
  });
});
