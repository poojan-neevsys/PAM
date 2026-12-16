import { OBLIGATION_BUCKETS } from './grantObligationPeriod';
import type { ObligationKey } from './grantObligationPeriod';

// AB#ST-009, criteria 1 and 4 (FR-GRT-02): segment colours of the stacked bar, one per bucket.
const SEGMENT_COLORS: Record<ObligationKey, string> = {
  first: '#005FAA',
  middle: '#82C272',
  last: '#F2A900',
  outside: '#9D9D9D',
};

// AB#ST-009, criteria 1-4 (FR-GRT-02): the stacked bar of active grants by obligation period bucket. The legend below the bar
// carries the same links (keyboard and screen reader path); each link filters the grid to its bucket, and the selected
// bucket's link clears the filter. The bar segments are mouse targets only (hidden from assistive technology).
// AB#ST-017, criterion 1: the card is titled "Grant Obligation Period Breakdown" and sits between the metric tiles and the All Grants card.
export function ObligationPeriodChart({
  counts,
  selected,
  hrefFor,
}: {
  counts: Record<ObligationKey, number>;
  selected?: ObligationKey;
  hrefFor: (key: ObligationKey | undefined) => string;
}) {
  const total = OBLIGATION_BUCKETS.reduce((n, b) => n + counts[b.key], 0);
  return (
    <section aria-labelledby="obligation-title" id="obligation-period">
      <h2 id="obligation-title">Grant Obligation Period Breakdown</h2>
      {total === 0 ? (
        <p>No active grants with a budget period.</p>
      ) : (
        <div
          aria-hidden="true"
          style={{ display: 'flex', width: '100%', height: 24, borderRadius: 4, overflow: 'hidden', marginBottom: 8 }}
        >
          {OBLIGATION_BUCKETS.filter((b) => counts[b.key] > 0).map((b) => (
            <a
              key={b.key}
              href={hrefFor(b.key)}
              tabIndex={-1}
              title={`${b.label}: ${counts[b.key]}`}
              style={{ flex: `${counts[b.key]} 0 0`, background: SEGMENT_COLORS[b.key], display: 'block' }}
            />
          ))}
        </div>
      )}
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {OBLIGATION_BUCKETS.map((b) => {
          const n = counts[b.key];
          const on = selected === b.key;
          return (
            <li key={b.key}>
              <span
                aria-hidden="true"
                style={{ display: 'inline-block', width: 12, height: 12, background: SEGMENT_COLORS[b.key], marginRight: 6 }}
              />
              <a href={hrefFor(on ? undefined : b.key)} aria-current={on ? 'true' : undefined}>{b.label}</a>
              {`: ${n} ${n === 1 ? 'grant' : 'grants'}`}
            </li>
          );
        })}
      </ul>
      {selected !== undefined && <p><a href={hrefFor(undefined)}>Show all grants</a></p>}
    </section>
  );
}
