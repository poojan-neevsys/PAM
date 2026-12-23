import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DashboardMetricsPage, POST_AWARD_CARDS } from '../dist/DashboardMetricsPage.js';

test('monthly chart reports when all line values are absent', () => {
  const postAwardValues = Object.fromEntries(
    POST_AWARD_CARDS.flatMap((card) => card.lines.map((line) => [line.label, [null, null, null, null, null, null]]))
  );
  const html = renderToStaticMarkup(
    createElement(DashboardMetricsPage, {
      metrics: { tiles: [], grantsByProgramOffice: [], alertsByType: [] },
      postAwardValues,
      now: new Date('2026-06-15T12:00:00Z'),
    })
  );

  assert.equal((html.match(/role="status"/g) ?? []).length, POST_AWARD_CARDS.length);
  assert.match(html, /No monthly values have been recorded/);
});
