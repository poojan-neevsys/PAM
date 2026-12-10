// Upstream writeback of grantor assignments (ST-016, AC1).
export interface AssignmentWriteback {
  grantId: number;
  fain: string;
  assignments: { id: number; role: string; name: string; email: string; startDate: string; endDate: string }[];
}

export type UpstreamClient = (payload: AssignmentWriteback) => Promise<void>;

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
