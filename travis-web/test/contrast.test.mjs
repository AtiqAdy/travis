// Checks the colour tokens in src/styles.css against WCAG 2.2 AA, in light and dark. Run: npm run test:contrast
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const tokens = (selector) => {
  const block = css.split(`\n${selector} {`)[1].split('\n}')[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
};
const light = tokens(':root');
const themes = { light, dark: { ...light, ...tokens('.dark') } };

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const TEXT = [
  ...['ink', 'muted', 'accent', 'danger'].flatMap((c) => [[c, 'canvas'], [c, 'surface']]),
  ['ink', 'accent-soft'], ['danger', 'accent-soft'], ['accent-ink', 'accent'], ['danger-ink', 'danger'],
  ['brand-ink', 'brand'], ['brand-ink', 'brand-soft'], ['brand-muted', 'brand'],
];
const SHAPES = ['free', 'moderate', 'heavy', 'none', 'control', 'accent'].map((c) => [c, 'surface']);
SHAPES.push(['free', 'canvas'], ['moderate', 'canvas'], ['heavy', 'canvas'], ['none', 'canvas']);

for (const [name, theme] of Object.entries(themes)) {
  for (const [pairs, minimum] of [[TEXT, 4.5], [SHAPES, 3]]) {
    for (const [front, back] of pairs) {
      test(`${name}: ${front} on ${back} is at least ${minimum}:1`, () => {
        const ratio = contrast(theme[front], theme[back]);
        assert.ok(ratio >= minimum, `${ratio.toFixed(2)}:1`);
      });
    }
  }
}

// The report heatmap puts numbers on up to 45% accent (see shade() in pages/reports.ts)
for (const [name, theme] of Object.entries(themes)) {
  test(`${name}: heatmap numbers are readable on the strongest colour`, () => {
    const mix = [1, 3, 5].map((i) => {
      const [a, s] = [theme.accent, theme.surface].map((hex) => parseInt(hex.slice(i, i + 2), 16));
      return Math.round(a * 0.45 + s * 0.55).toString(16).padStart(2, '0');
    });
    assert.ok(contrast(theme.ink, `#${mix.join('')}`) >= 4.5);
  });
}
