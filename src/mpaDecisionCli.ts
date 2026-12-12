import { processMpaDecisionEmail } from './mpaDecision';

// AB#ST-022 (FR-MPA-13, PF-03): the decision-email boundary. The mail transport delivers each email sent to the decision
// address as one JSON document on stdin (the same shape as the intake message, see MpaIntakeMessage in mpaIntake.ts).
// The sender is accepted only through the allowed sender domains, and the request only through its Decision Key, so the
// email is not trusted as an authenticated actor on its own. Settings come from the environment (PAM_*), the database from PAM_DB_PATH.

// AB#ST-022 (security): the transport payload is capped, so an oversized input cannot exhaust process memory. The limit
// is an assumption (1 MB); a larger payload is refused and nothing is processed.
export const MAX_DECISION_INPUT_BYTES = 1024 * 1024;

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    process.stdin.on('data', (chunk: Buffer) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_DECISION_INPUT_BYTES) {
        settled = true;
        chunks.length = 0;
        process.stdin.destroy();
        reject(new Error('Decision input is too large.'));
        return;
      }
      chunks.push(chunk);
    });
    process.stdin.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    process.stdin.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

if (require.main === module) {
  readStdin()
    .then((text) => {
      const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
      return processMpaDecisionEmail(dbPath, JSON.parse(text));
    })
    .then((result) => {
      // Only the outcome and the Request ID are written back; no email content or addresses.
      process.stdout.write(`${JSON.stringify(result)}\n`);
    })
    .catch(() => {
      // Generic message: parser and database details are not shown to the transport.
      process.stderr.write('MPA decision: the email could not be processed.\n');
      process.exitCode = 1;
    });
}
