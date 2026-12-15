/**
 * Feature switches. pam.feature.contactEdit (ST-001, AC1/AC2):
 * off by default (matches Production); on by default in development and test.
 * Override with the PAM_FEATURE_CONTACTEDIT environment variable ("true"/"false").
 */
export function isUpstreamWritebackEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  // ST-007 AC8: pam.feature.upstreamWriteback is off unless explicitly enabled.
  return env.PAM_FEATURE_UPSTREAMWRITEBACK?.trim().toLowerCase() === 'true';
}

export function isAssignmentEditEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  // ST-011 AC1/AC2: pam.feature.assignmentEdit is off unless explicitly enabled (matches Production).
  return env.PAM_FEATURE_ASSIGNMENTEDIT?.trim().toLowerCase() === 'true';
}

// AB#ST-012, criterion 1 (FR-MET-01): the daily usage capture jobs are off unless explicitly enabled.
export function isUsageCaptureEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.PAM_FEATURE_USAGECAPTURE?.trim().toLowerCase() === 'true';
}

// AB#ST-029, criterion 1 (N-08): the inactivity emails (the 30-day deactivation warning) are off unless explicitly enabled.
export function isInactivityEmailsEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.PAM_FEATURE_INACTIVITYEMAILS?.trim().toLowerCase() === 'true';
}

export function isContactEditEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  const override = env.PAM_FEATURE_CONTACTEDIT?.trim().toLowerCase();
  if (override === 'true') return true;
  if (override === 'false') return false;
  return env.NODE_ENV === 'development' || env.NODE_ENV === 'test';
}
