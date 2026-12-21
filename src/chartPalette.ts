// AB#ST-010, criterion 1 (00-shared.md, Charts): the Appian chart palette, in order. Donut segments and line series use it.
export const CHART_PALETTE = ['#507847', '#82C272', '#00A88F', '#0087AC', '#005FAA', '#26448C', '#323B81'];

// AB#ST-010, criterion 1 (00-shared.md, Charts): grey segments (Cancelled, NCC Past End Date) and the fixed line colours
// of the UEI Alerts Trend chart. Matched on the item label.
const GREY = '#9D9D9D';
const FIXED_LINE_COLORS: Record<string, string> = {
  'UEI Expired': '#B50909',
  'UEI Expiring in 120 Days': '#FFBE2E',
  'UEI Expiring in 60 Days': '#00BDE3',
  'UEI Expiring in 30 Days': GREY,
};

// AB#ST-010, criterion 1: the colour of a donut segment or a line series. Known labels keep their fixed colour; every other
// item takes the next palette colour by position.
// AB#PAM-14, G-RPT-26 (AC7): the Amendments (PAA) Alert Breakdown segments. The exact hex of the yellow and navy segments is not in
// the record; assumption: the Appian yellow (#FFBE2E, as the UEI 120 Days line) and the palette navy (#26448C).
const PAA_ALERT_COLORS: Record<string, string> = {
  'PAA Past End Date': GREY,
  'PAA Active 45+ Days': '#FFBE2E',
  'PAA Active 1+ Year': '#26448C',
};

export function chartColor(label: string, index: number, lineChart = false): string {
  if (lineChart && FIXED_LINE_COLORS[label] !== undefined) return FIXED_LINE_COLORS[label];
  if (PAA_ALERT_COLORS[label] !== undefined) return PAA_ALERT_COLORS[label];
  if (/cancelled|past end date/i.test(label)) return GREY;
  return CHART_PALETTE[index % CHART_PALETTE.length];
}
