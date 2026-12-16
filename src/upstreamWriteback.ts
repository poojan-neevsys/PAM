// Upstream writeback of grantor assignments (ST-016, AC1).
export interface AssignmentWriteback {
  grantId: number;
  fain: string;
  assignments: { id: number; role: string; name: string; email: string; startDate: string; endDate: string }[];
}

export type UpstreamClient = (payload: AssignmentWriteback) => Promise<void>;

// AB#ST-059, criterion 1 (TR-INT-05, open decision D-011): the Upstream writeback switch. It is read from PAM_UPSTREAM_WRITEBACK_ENABLED
// and is off unless the value is "true". In this build it is off, so contact and assignment changes are saved to the PAM database only.
export const UPSTREAM_WRITEBACK_SWITCH = 'PAM_UPSTREAM_WRITEBACK_ENABLED';

export function upstreamWritebackEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return (env[UPSTREAM_WRITEBACK_SWITCH] ?? '').trim().toLowerCase() === 'true';
}

// Retries after the first failed call (PF-06: "retry up to three times").
export const WRITEBACK_MAX_RETRIES = 3;

// No upstream endpoint is configured in this repository, so a switched-on call fails until a client is supplied.
export const unconfiguredUpstreamClient: UpstreamClient = async () => {
  throw new Error('Upstream writeback client is not configured.');
};

// ST-016 AC1: calls upstream, retrying up to 3 times; every failed attempt goes to the error log.
// Returns true only when a call succeeded.
export async function writebackWithRetry(
  client: UpstreamClient,
  payload: AssignmentWriteback,
  logFailure: (attempt: number, message: string) => void
): Promise<boolean> {
  for (let attempt = 1; attempt <= WRITEBACK_MAX_RETRIES + 1; attempt++) {
    try {
      await client(payload);
      return true;
    } catch (err) {
      // Only the error message is logged, never the payload (personal data).
      logFailure(attempt, err instanceof Error ? err.message.slice(0, 500) : 'Unknown error');
    }
  }
  return false;
}

// AB#ST-059, criteria 1-2 (TR-INT-05): the Upstream call for a contact or assignment change. With the switch off (enabled false)
// no call is made and the change stays in the PAM database only (returns false). With the switch on, failed attempts go to logFailure
// (ContactStore.logWritebackError, UPV2_ADMIN_WRITEBACK_ERROR_LOG).
export async function writebackIfEnabled(
  enabled: boolean,
  client: UpstreamClient,
  payload: AssignmentWriteback,
  logFailure: (attempt: number, message: string) => void
): Promise<boolean> {
  if (!enabled) return false;
  return writebackWithRetry(client, payload, logFailure);
}
