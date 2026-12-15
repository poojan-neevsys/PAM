// AB#ST-006, criteria 1-2 (FR-HOME-06): the Quick Links on Home. The URLs come from setting pam.quickLinks.
// The setting is read from the PAM_QUICKLINKS environment variable (same pattern as the other pam.* settings:
// pam.quickLinks -> PAM_QUICKLINKS). Its value is a JSON object that maps each link label to its https URL, e.g.
// {"GrantSolutions":"https://...","PMS":"https://...","Grants.gov":"https://...","SAM.gov":"https://...","USASpending.gov":"https://..."}

export interface QuickLink {
  label: string;
  href: string;
}

// Used only when the setting is missing, is not valid JSON, or has no usable https address for the link.
const QUICK_LINK_DEFAULTS: QuickLink[] = [
  { label: 'GrantSolutions', href: 'https://www.grantsolutions.gov' },
  { label: 'PMS', href: 'https://pms.psc.gov' },
  { label: 'Grants.gov', href: 'https://www.grants.gov' },
  { label: 'SAM.gov', href: 'https://sam.gov' },
  { label: 'USASpending.gov', href: 'https://www.usaspending.gov' },
];

// Only absolute https addresses are used as links (no script or relative targets).
function isUsableHttpsUrl(raw: string): boolean {
  if (raw === '' || raw.length > 2000) return false;
  try {
    return new URL(raw).protocol === 'https:';
  } catch {
    return false;
  }
}

// Parses the pam.quickLinks setting into a label -> URL map; anything malformed yields an empty map.
function parseQuickLinksSetting(raw: string | undefined): Record<string, unknown> {
  const text = (raw ?? '').trim();
  if (text === '') return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Not valid JSON: the defaults are used.
  }
  return {};
}

// AB#ST-006, criterion 1: the five Quick Links in their display order, with the URL from pam.quickLinks.
export function readQuickLinks(env: Record<string, string | undefined> = process.env): QuickLink[] {
  const configured = parseQuickLinksSetting(env.PAM_QUICKLINKS);
  return QUICK_LINK_DEFAULTS.map((d) => {
    const value = configured[d.label];
    const href = typeof value === 'string' ? value.trim() : '';
    return { label: d.label, href: isUsableHttpsUrl(href) ? href : d.href };
  });
}
