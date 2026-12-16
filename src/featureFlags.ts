/**
 * Feature switches. pam.feature.contactEdit (ST-001, AC1/AC2):
 * set with the PAM_FEATURE_CONTACTEDIT environment variable ("true"/"false"); off when unset.
 * Development and test configurations set it to "true" explicitly (AB#ST-029, NFR-MNT-01).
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

// AB#ST-035, criterion 1 (NFR-MNT-04.2): the MPA processing switch (PAM_MPA_PROCESSING) is off unless explicitly enabled.
export function isMpaProcessingEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.PAM_MPA_PROCESSING?.trim().toLowerCase() === 'true';
}

// AB#ST-035, criterion 1 (NFR-MNT-04.2): the test mode switch (PAM_TEST_MODE) is off unless explicitly enabled. It only
// adds test mode; the production check of the mail code still applies on top of it (see isTestModeOn).
export function isTestModeEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.PAM_TEST_MODE?.trim().toLowerCase() === 'true';
}

// AB#ST-036, criteria 1-2 (NFR-MNT-05.2): outside Production the application refuses to start when MPA or email test mode
// is off. The MPA and email test modes are the one test mode switch (PAM_TEST_MODE, see isTestModeEnabled). Returns the
// message to show when PAM must not start, or null when it may start.
export function testModeStartupError(env: Record<string, string | undefined> = process.env): string | null {
  const deployment = (env.PAM_DEPLOYMENT_ENVIRONMENT ?? '').trim().toLowerCase();
  // AB#ST-036, criterion 1 (fail closed): when NODE_ENV says production but the deployment is not identified as production,
  // the environment settings disagree. PAM does not start, whatever PAM_TEST_MODE says.
  if (deployment !== 'production' && (env.NODE_ENV ?? '').trim().toLowerCase() === 'production') {
    return 'PAM environment settings disagree: NODE_ENV is production but PAM_DEPLOYMENT_ENVIRONMENT is not production. Set both to the same environment.';
  }
  if (deployment === 'production') return null;
  if (isTestModeEnabled(env)) return null;
  return 'PAM is not running in Production, so MPA and email test mode must be on. Set PAM_TEST_MODE=true, or set PAM_DEPLOYMENT_ENVIRONMENT=production.';
}

// AB#ST-035, criterion 1: the mail code is in test mode when the test mode switch is on, or when the deployment is not
// positively identified as production (PAM_DEPLOYMENT_ENVIRONMENT). Switching test mode off never sends to real recipients
// outside production, so the safety rule of ST-008 (NFR-SEC-09) is kept.
export function isTestModeOn(
  env: Record<string, string | undefined> = process.env
): boolean {
  return isTestModeEnabled(env) || (env.PAM_DEPLOYMENT_ENVIRONMENT ?? '').trim().toLowerCase() !== 'production';
}

// AB#ST-029, criterion 1 (NFR-MNT-01): no environment-name branching in code. The same build reads only the
// PAM_FEATURE_CONTACTEDIT setting; each environment's configuration sets it to "true" or "false". Unset means off.
export function isContactEditEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.PAM_FEATURE_CONTACTEDIT?.trim().toLowerCase() === 'true';
}
