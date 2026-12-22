// Test deployments only: gives 9 open payment requests a received time of now, so they are not overdue.
// The PAM administrators (PAM_ADMIN_EMAILS) become extra owners of 2 of them, one routed and one Return of Funds, so these
// show in their "My Assigned Payment Requests" on Home. The other 7 keep their owners.
// Run by docker-entrypoint.sh on the local copy of the database when PAM_REFRESH_TEST_REQUESTS=true:
//   node refresh-test-requests.cjs /data/pam.db
const { DatabaseSync } = require('node:sqlite');
const { calculateDueTime } = require('./dist/mpaRouting/dueTime.js');
const { joinAssignedEmails, parseAssignedEmails } = require('./dist/mpaRouting/assignments.js');
const { readAdminEmails } = require('./dist/signIn.js');

const NEEDS_ROUTING = 3;
const ROUTED = 4;
const RETURN_OF_FUNDS = 2;

const db = new DatabaseSync(process.argv[2]);
const now = new Date();
const dueAt = calculateDueTime(now).toISOString();
const admins = readAdminEmails();
const isReturn = (r) => r.reason.toLowerCase() === 'return of funds';

db.exec('BEGIN IMMEDIATE');
try {
  // Requests that already have a reason and an amount come first, then the newest.
  const open = db
    .prepare(
      `SELECT ID AS id, REQUEST_REF AS ref, STATUS AS status, TRIM(COALESCE(REQUEST_REASON, '')) AS reason,
              TRIM(COALESCE(REQUESTED_AMOUNT, '')) AS amount, ASSIGNED_EMAILS AS owners
       FROM PAM_WF_PAYMENT_REQUEST
       WHERE STATUS IN ('Needs Routing', 'Open') AND COALESCE(REQUEST_REF, '') <> ''
       ORDER BY reason = '', amount = '', ID DESC`
    )
    .all();
  const routed = open.filter((r) => r.status === 'Open');
  const returns = routed.filter(isReturn).slice(0, RETURN_OF_FUNDS);
  const others = routed.filter((r) => !isReturn(r));
  const picked = [
    ...open.filter((r) => r.status === 'Needs Routing').slice(0, NEEDS_ROUTING).map((r) => ({ ...r, reason: r.reason || 'Expired Payment' })),
    ...others.slice(0, ROUTED).map((r) => ({ ...r, reason: r.reason || 'Expired Payment' })),
    ...returns,
    // Too few Return of Funds requests: the reason is set on other routed ones.
    ...others.slice(ROUTED, ROUTED + RETURN_OF_FUNDS - returns.length).map((r) => ({ ...r, reason: 'Return of Funds' })),
  ];
  const shared = [picked.find((r) => r.status === 'Open' && !isReturn(r)), picked.find((r) => r.status === 'Open' && isReturn(r))];
  const save = db.prepare(
    'UPDATE PAM_WF_PAYMENT_REQUEST SET RECEIVED_AT = ?, DUE_AT = ?, REQUEST_REASON = ?, REQUESTED_AMOUNT = ?, ASSIGNED_EMAILS = ? WHERE ID = ?'
  );
  for (const r of picked) {
    const owners = shared.includes(r) ? joinAssignedEmails([...parseAssignedEmails(r.owners), ...admins]) : r.owners;
    save.run(now.toISOString(), dueAt, r.reason, r.amount || '1000.00', owners, r.id);
  }
  db.exec('COMMIT');
  console.log(`Test payment requests refreshed: ${picked.length} of ${NEEDS_ROUTING + ROUTED + RETURN_OF_FUNDS}, due ${dueAt}.`);
  for (const r of picked) console.log(`  ${r.ref}  ${r.status === 'Open' ? 'Routed' : r.status}, ${r.reason}${shared.includes(r) ? ', administrators added as owners' : ''}`);
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
} finally {
  db.close();
}
