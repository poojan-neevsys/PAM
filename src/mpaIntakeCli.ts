import { processMpaIntakeMessage } from './mpaIntake';

// ST-001 AC1 (FR-MPA-01): the intake boundary. The mail transport delivers each email addressed to
// the MPA intake address as one JSON document on stdin (see MpaIntakeMessage in mpaIntake.ts).
// Settings come from the environment (PAM_MPA_*), the database from PAM_DB_PATH.

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk: string) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', reject);
  });
}

if (require.main === module) {
  readStdin()
    .then((text) => {
      const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
      return processMpaIntakeMessage(dbPath, JSON.parse(text));
    })
    .then((result) => {
      // Only ids and the outcome are written back; no email content or addresses.
      process.stdout.write(`${JSON.stringify(result)}\n`);
    })
    .catch(() => {
      // Generic message: parser and database details are not shown to the transport.
      process.stderr.write('MPA intake: the email could not be processed.\n');
      process.exitCode = 1;
    });
}
