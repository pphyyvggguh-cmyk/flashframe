import assert from 'node:assert/strict';
import test from 'node:test';
import type { OutputFormat, PhotoCount, ThemeId } from '../types/photobooth';
import { getRenderDimensions, OUTPUT_FORMATS } from './formats';
import { computeComposition } from './layoutEngine';
import { getCompatibleThemes, THEME_LIBRARY } from './themeLibrary';

const COUNTS: PhotoCount[] = [2, 3, 4, 6, 8];
const FORMATS: OutputFormat[] = ['2x6', '3R', '4R', '5R', 'square', 'a4'];

test('all 15 themes have exact compositions for every photo count and output format without overlaps or out-of-bounds windows', () => {
  assert.equal(THEME_LIBRARY.length, 15);

  for (const theme of THEME_LIBRARY) {
    for (const count of COUNTS) {
      for (const format of FORMATS) {
        const comp = computeComposition(theme.id as ThemeId, count, format, 'export', false);
        assert.equal(
          comp.windows.length,
          count,
          `${theme.id} ${count} ${format} should have ${count} windows`
        );

        for (let i = 0; i < comp.windows.length; i++) {
          const w = comp.windows[i];
          assert.equal(w.index, i);
          assert.ok(w.width > 0.05 && w.height > 0.05, `Window ${i} too small`);
          assert.ok(w.x >= 0 && w.x + w.width <= 1.001, `Window ${i} X out of bounds`);
          assert.ok(w.y >= 0 && w.y + w.height <= 1.001, `Window ${i} Y out of bounds`);
        }

        // Pairwise non-overlap check
        for (let a = 0; a < comp.windows.length; a++) {
          for (let b = a + 1; b < comp.windows.length; b++) {
            const wa = comp.windows[a];
            const wb = comp.windows[b];
            const overlapX = wa.x < wb.x + wb.width - 0.001 && wa.x + wa.width > wb.x + 0.001;
            const overlapY = wa.y < wb.y + wb.height - 0.001 && wa.y + wa.height > wb.y + 0.001;
            assert.equal(
              overlapX && overlapY,
              false,
              `Windows ${a} and ${b} overlap in ${theme.id} ${count} ${format}`
            );
          }
        }
      }
    }
  }
});

test('getCompatibleThemes filters cleanly and includes F1, Frieren, Music, and all 7 Classic Studio themes across all counts', () => {
  for (const count of COUNTS) {
    const themes = getCompatibleThemes(count);
    assert.ok(themes.some((t) => t.id === 'ferrari'));
    assert.ok(themes.some((t) => t.id === 'mercedes'));
    assert.ok(themes.some((t) => t.id === 'mclaren'));
    assert.ok(themes.some((t) => t.id === 'redbull'));
    assert.ok(themes.some((t) => t.id === 'frieren'));
    assert.ok(themes.some((t) => t.id === 'lany'));
    assert.ok(themes.some((t) => t.id === 'bruno-mars'));
    assert.ok(themes.some((t) => t.id === 'justin-bieber'));
    assert.ok(themes.some((t) => t.id === 'classic-photobooth'));
    assert.ok(themes.some((t) => t.id === 'polaroid'));
    assert.ok(themes.some((t) => t.id === 'vintage-film'));
    assert.ok(themes.some((t) => t.id === 'minimal-editorial'));
    assert.ok(themes.some((t) => t.id === 'scrapbook'));
    assert.ok(themes.some((t) => t.id === 'romantic-scrapbook'));
    assert.ok(themes.some((t) => t.id === 'retro-magazine'));
  }
  const animeThemes = THEME_LIBRARY.filter((t) => t.category === 'anime');
  assert.equal(animeThemes.length, 1);
  assert.equal(animeThemes[0].id, 'frieren');
  const classicThemes = THEME_LIBRARY.filter((t) => t.category === 'classic');
  assert.equal(classicThemes.length, 7);
});

test('300 DPI export dimensions and low-memory safe mode scale accurately', () => {
  assert.deepEqual(getRenderDimensions('2x6', 'export', false), {
    width: 600,
    height: 1800,
    dpi: 300,
  });
  assert.deepEqual(getRenderDimensions('4R', 'export', false), {
    width: 1200,
    height: 1800,
    dpi: 300,
  });
  assert.deepEqual(getRenderDimensions('a4', 'export', false), {
    width: 2480,
    height: 3508,
    dpi: 300,
  });

  const safeA4 = getRenderDimensions('a4', 'export', true);
  assert.ok(safeA4.height <= 2048);
  assert.ok(Math.abs(safeA4.width / safeA4.height - OUTPUT_FORMATS.a4.aspectRatio) < 0.01);
});
