import { OBLIGATION_BUCKETS } from './grantObligationPeriod';
import type { ObligationKey } from './grantObligationPeriod';

// AB#ST-009, criteria 1 and 4 (FR-GRT-02) / AB#PAM-12 (U-08a), criterion 3: segment colours of the stacked bar, one per bucket,
// in the order of 07-grants.md (In first 120 days, In between, In last 120 days, Outside of obligation period end date).
const SEGMENT_COLORS: Record<ObligationKey, string> = {
  first: '#507847',
  middle: '#82C272',
  last: '#00A88F',
  outside: '#0087AC',
};

// AB#ST-009, criteria 1-4 (FR-GRT-02): the stacked bar of active grants by obligation period bucket. The bar segments link to the
// grid filtered to their bucket (mouse targets, hidden from assistive technology). The four labels under the large counts keep the
// same links (keyboard and screen reader path); the selected bucket's link clears the filter. "Show all grants" clears it too.
// AB#ST-017, criterion 1: the card is titled "Grant Obligation Period Breakdown" and sits between the metric tiles and the All Grants card.
// AB#PAM-12 (U-08a), criterion 3: one 36px stacked bar on the left (about 55% width) and four equal columns on the right, each with a
// large count and a coloured dot with its label (10px muted), instead of a list of links.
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
    // AB#PAM-14, U-08.1 G-GRT-01 (AC2): the obligation breakdown is its own white card on the grey page.
    <section aria-labelledby="obligation-title" id="obligation-period" className="card">
      <h2
        id="obligation-title"
        style={{ margin: 0, paddingBottom: 12, borderBottom: '1px solid #E5E5E5', marginBottom: 12, fontSize: 18, fontWeight: 600, color: '#264A64' }}
      >
        Grant Obligation Period Breakdown
      </h2>
      {total === 0 ? (
        <p>No active grants with a budget period.</p>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
          <div style={{ flex: '0 0 55%', minWidth: 0 }}>
            <div aria-hidden="true" style={{ display: 'flex', width: '100%', height: 36, overflow: 'hidden' }}>
              {OBLIGATION_BUCKETS.filter((b) => counts[b.key] > 0).map((b) => (
                <a
                  key={b.key}
                  href={hrefFor(b.key)}
                  tabIndex={-1}
                  title={`${b.label}: ${counts[b.key].toLocaleString('en-US')}`}
                  style={{ flex: `${counts[b.key]} 0 0`, background: SEGMENT_COLORS[b.key], display: 'block' }}
                />
              ))}
            </div>
          </div>
          <div style={{ flex: '1 1 0', minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
            {OBLIGATION_BUCKETS.map((b) => {
              const n = counts[b.key];
              const on = selected === b.key;
              return (
                <div key={b.key}>
                  <p style={{ margin: 0, fontSize: 24, fontWeight: 700, color: '#264A64' }}>{n.toLocaleString('en-US')}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 10, color: '#6B6B6B' }}>
                    <span
                      aria-hidden="true"
                      style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: SEGMENT_COLORS[b.key], marginRight: 6 }}
                    />
                    <a
                      href={hrefFor(on ? undefined : b.key)}
                      aria-current={on ? 'true' : undefined}
                      style={{ color: 'inherit', textDecoration: 'none' }}
                    >
                      {b.label}
                    </a>
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {selected !== undefined && <p><a href={hrefFor(undefined)}>Show all grants</a></p>}
    </section>
  );
}
