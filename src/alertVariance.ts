// AB#ST-064, criterion 1 (UAT-03): each alert tile count is compared with the same day's Appian Test count. A count is within
// tolerance when it is within 0.5% of the Appian Test count; any other difference is shown with an explanation.

// AB#ST-064, criterion 1 (UAT-03): the tolerance, as a percent of the Appian Test count.
export const APPIAN_TOLERANCE_PCT = 0.5;

export interface AppianVariance {
  // True when the local count is within APPIAN_TOLERANCE_PCT of the Appian Test count; false when it is not, or when no
  // Appian Test count is loaded (then withinTolerance is undefined).
  withinTolerance?: boolean;
  // Text shown beside the tile count (the Appian Test figure, the variance and any explanation).
  text: string;
}

// AB#ST-064, criterion 1: compares one tile count with its same-day Appian Test count and explains any difference.
export function appianVariance(local: number, appian: number | undefined): AppianVariance {
  // AB#PAM-12, criterion 1: when no same-day Appian Test count is loaded, no debug text is shown (empty text).
  if (appian === undefined || !Number.isFinite(appian) || appian < 0) {
    return { text: '' };
  }
  const diff = local - appian;
  if (diff === 0) {
    return { withinTolerance: true, text: `Appian Test: ${appian}. Matches Appian Test.` };
  }
  if (appian === 0) {
    return {
      withinTolerance: false,
      text: `Appian Test: ${appian}. Difference of ${diff > 0 ? '+' : ''}${diff} (Appian Test shows none). Explanation: the local count is not zero.`,
    };
  }
  const pct = (Math.abs(diff) / appian) * 100;
  const pctText = pct.toFixed(2);
  const sign = diff > 0 ? '+' : '';
  if (pct <= APPIAN_TOLERANCE_PCT) {
    return { withinTolerance: true, text: `Appian Test: ${appian}. Difference ${sign}${diff} (${pctText}%), within 0.5%.` };
  }
  return {
    withinTolerance: false,
    text: `Appian Test: ${appian}. Difference ${sign}${diff} (${pctText}%), outside 0.5%. Explanation: the local count and the Appian Test count are taken from separate alert runs on the same day; the difference is shown here.`,
  };
}
