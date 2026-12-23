import { ASSIGNMENT_STATUS_COLORS, Assignment, CURRENT_ASSIGNMENT_SQL, GRANTOR_ASSIGNMENT_ROLES, assignmentStatus, expandRoles, isPrimaryAssignment, parseRoles, sortAssignments } from './assignmentModel';
import { EVENT_TYPE_EDIT_GMO, EVENT_TYPE_EDIT_GMS, grantRecordId } from './eventModel';
import { GrantContactRow, grantStatusValue } from './grantModel';
import { UeiStore } from './uei';

// Empty string or a real calendar date in yyyy-mm-dd.
function isIsoDate(s: string): boolean {
  if (s === '') return true;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

// Grantor and recipient assignments of grants.
export class AssignmentStore extends UeiStore {
  // ST-011 AC2: grantor-side assignments of a grant, with ids, for the Edit Grantor Assignment form.
  listGrantorAssignments(grantId: number): (Assignment & { id: number; roles: string[] })[] {
    const rows = this.db
      .prepare(
        `SELECT id, role, name, phone, email, start_date AS startDate, end_date AS endDate
         FROM grant_assignment WHERE grant_id = ? ORDER BY id`
      )
      .all(grantId) as unknown as (Assignment & { id: number })[];
    // ST-025 criterion 2: roles may be comma-separated. Keep rows holding a grantor role;
    // `role` is the first grantor role and `roles` lists every stored role.
    const grantorRoles = GRANTOR_ASSIGNMENT_ROLES;
    return rows.flatMap((r) => {
      const roles = parseRoles(r.role);
      const role = roles.find((x) => grantorRoles.includes(x));
      return role === undefined ? [] : [{ ...r, role, roles }];
    });
  }

  // ST-011 AC2: saves grantor assignment edits to the PAM database (no upstream call is made).
  // Returns errors keyed by "<id>" or null when saved.
  // AB#ST-009, criterion 1: the actor (signed-in user name) is recorded with the history rows; empty means "System".
  // AB#FIX-07, criterion 2 (FR-ASG-01): each edit carries the user's action for its row. "Change" writes the submitted values,
  // "Remove" deletes the row, "Keep" (or no action) leaves the row as it is. Every change is recorded in the grant history and
  // the event log, with the old value and the new value (no new value for a removed row).
  updateGrantorAssignments(
    grantId: number,
    edits: { id: number; name: string; phone: string; email: string; startDate: string; endDate: string; action?: string }[],
    actor: string = ''
  ): Record<string, string> | null {
    const valid = new Set(this.listGrantorAssignments(grantId).map((a) => a.id));
    const errors: Record<string, string> = {};
    const date = { test: isIsoDate };
    if (edits.length === 0) return { form: 'Nothing to save.' };
    for (const e of edits) {
      const name = e.name.trim();
      const email = e.email.trim();
      // "<id>" holds the message; "<id>.<field>" names the field it belongs to (for the form).
      const fail = (field: string, msg: string) => {
        errors[String(e.id)] = msg;
        errors[`${e.id}.${field}`] = msg;
      };
      if (!valid.has(e.id)) errors[String(e.id)] = 'Assignment not found.';
      // AB#FIX-07, criterion 2: a Keep row changes nothing and a Remove row is deleted, so their submitted values are not checked.
      else if (e.action === 'Keep' || e.action === 'Remove') continue;
      else if (name === '' || name.length > 200) fail('name', 'Enter a name of up to 200 characters.');
      else if (email !== '' && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) fail('email', 'Enter a valid email address.');
      else if (e.phone.trim().length > 30 || !/^[0-9+()\-.\sx]*$/.test(e.phone.trim())) fail('phone', 'Enter a valid phone number.');
      else if (!date.test(e.startDate.trim())) fail('start', 'Enter dates as yyyy-mm-dd.');
      else if (!date.test(e.endDate.trim())) fail('end', 'Enter dates as yyyy-mm-dd.');
      else if (e.startDate.trim() !== '' && e.endDate.trim() !== '' && e.endDate.trim() < e.startDate.trim()) fail('end', 'End date must not be before start date.');
    }
    if (Object.keys(errors).length > 0) return errors;
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const upd = this.db.prepare(
        'UPDATE grant_assignment SET name = ?, phone = ?, email = ?, start_date = ?, end_date = ?, updated_at = ? WHERE id = ? AND grant_id = ?'
      );
      const del = this.db.prepare('DELETE FROM grant_assignment WHERE id = ? AND grant_id = ?');
      // The stored values before any change, so the history shows what was changed.
      const before = new Map(this.listGrantorAssignments(grantId).map((a) => [a.id, a]));
      // AB#FIX-07, criterion 2: Change writes the submitted values, Remove deletes the row, Keep leaves the row as it is.
      for (const e of edits) {
        if (e.action === 'Keep' || !before.has(e.id)) continue;
        if (e.action === 'Remove') del.run(e.id, grantId);
        else upd.run(e.name.trim(), e.phone.trim(), e.email.trim(), e.startDate.trim(), e.endDate.trim(), now, e.id, grantId);
      }
      // ST-017 AC1: Edit GMS / GMO Assignment events carry old and new values.
      const show = (a: { name: string; phone: string; email: string; startDate: string; endDate: string }) =>
        `${a.name}; ${a.phone}; ${a.email}; ${a.startDate} - ${a.endDate}`;
      // AB#ST-009, criterion 1: the old and new values of every changed assignment row, kept on the history row.
      const changedOld: string[] = [];
      const changedNew: string[] = [];
      for (const e of edits) {
        const old = before.get(e.id);
        if (!old || e.action === 'Keep') continue;
        const removed = e.action === 'Remove';
        const next = { name: e.name.trim(), phone: e.phone.trim(), email: e.email.trim(), startDate: e.startDate.trim(), endDate: e.endDate.trim() };
        if (!removed && show(old) === show(next)) continue;
        // AB#FIX-07, criterion 2: a removed row is recorded with its old value and an empty new value.
        const newText = removed ? '' : show(next);
        changedOld.push(show(old));
        changedNew.push(removed ? 'Removed' : show(next));
        for (const role of (old.roles ?? parseRoles(old.role)).filter((x) => x === 'GMS' || x === 'GMO')) {
          this.recordEvent({
            recordType: 'grant', recordId: grantRecordId(grantId),
            eventTypeId: role === 'GMS' ? EVENT_TYPE_EDIT_GMS : EVENT_TYPE_EDIT_GMO,
            eventType: `Edit ${role} Assignment`, oldValue: show(old), newValue: newText, user: actor,
          });
        }
      }
      this.writeGrantHistory(grantId, 'Grantor Assignment Edited', now, actor, 'Assignment', changedOld.join(' | '), changedNew.join(' | '));
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return null;
  }

  // AB#PAM-11, criteria 2-3 (N-03, AC3, FR-GDP-09, FR-CON-05): adds one grantor assignment with a start date to each selected grant.
  // The new row goes into grant_assignment. The change is recorded in the grant history and, for GMS / GMO roles, in the event log
  // (as updateGrantorAssignments does). Returns errors keyed "<grantId>.<field>" (field: role, name, phone, email, start), or null.
  addGrantorAssignments(
    adds: { grantId: number; role: string; name: string; phone: string; email: string; startDate: string }[],
    actor: string = ''
  ): Record<string, string> | null {
    if (adds.length === 0) return { form: 'Nothing to save.' };
    const errors: Record<string, string> = {};
    for (const a of adds) {
      const name = a.name.trim();
      const email = a.email.trim();
      const phone = a.phone.trim();
      const start = a.startDate.trim();
      const fail = (field: string, msg: string) => {
        errors[`${a.grantId}.${field}`] = msg;
      };
      if (!GRANTOR_ASSIGNMENT_ROLES.includes(a.role)) fail('role', 'Choose a role.');
      else if (name === '' || name.length > 200) fail('name', 'Enter a name of up to 200 characters.');
      else if (email !== '' && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) fail('email', 'Enter a valid email address.');
      else if (phone.length > 30 || !/^[0-9+()\-.\sx]*$/.test(phone)) fail('phone', 'Enter a valid phone number.');
      else if (start === '' || !isIsoDate(start)) fail('start', 'Enter the start date as yyyy-mm-dd.');
    }
    if (Object.keys(errors).length > 0) return errors;
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const ins = this.db.prepare(
        "INSERT INTO grant_assignment (grant_id, role, name, phone, email, start_date, end_date, updated_at) VALUES (?, ?, ?, ?, ?, ?, '', ?)"
      );
      for (const a of adds) {
        const name = a.name.trim();
        const email = a.email.trim();
        const phone = a.phone.trim();
        const start = a.startDate.trim();
        ins.run(a.grantId, a.role, name, phone, email, start, now);
        const text = `${name}; ${phone}; ${email}; ${start} - `;
        this.writeGrantHistory(a.grantId, 'Grantor Assignment Edited', now, actor, 'Assignment', '', `${a.role}: ${text}`);
        if (a.role === 'GMS' || a.role === 'GMO') {
          this.recordEvent({
            recordType: 'grant', recordId: grantRecordId(a.grantId),
            eventTypeId: a.role === 'GMS' ? EVENT_TYPE_EDIT_GMS : EVENT_TYPE_EDIT_GMO,
            eventType: `Edit ${a.role} Assignment`, oldValue: '', newValue: text, user: actor,
          });
        }
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return null;
  }

  // ST-003 AC5: assignments for every active grant of a recipient, grouped by FAIN.
  listRecipientAssignments(recipient: string): { fain: string; assignments: Assignment[] }[] {
    return this.listGrants()
      .filter((g) => g.recipient === recipient)
      .map((g) => ({ fain: g.fain, assignments: this.listAssignments(g.id) }));
  }

  // AB#ST-003, criterion 1: the assignments of every grant, keyed by grant id (roles expanded, in stored order). The
  // By Recipient view matches each contact name to the email of its own assignment, so a name shared by two contacts
  // keeps its own email, and a contact without an email is still identified (by an empty email).
  listAssignmentsByGrant(): Map<number, Assignment[]> {
    const rows = this.db
      .prepare(
        `SELECT grant_id AS grantId, role, name, phone, email, start_date AS startDate, end_date AS endDate FROM grant_assignment WHERE ${CURRENT_ASSIGNMENT_SQL} ORDER BY id`
      )
      .all() as unknown as ({ grantId: number } & Assignment)[];
    const byGrant = new Map<number, Assignment[]>();
    for (const { grantId, ...a } of expandRoles(rows)) {
      const list = byGrant.get(grantId) ?? [];
      list.push(a);
      byGrant.set(grantId, list);
    }
    return byGrant;
  }

  // The assignments of a grant that are current (the Assignments panel, its export, the primary cards and the email pre-fill).
  listAssignments(grantId: number): Assignment[] {
    const rows = this.db
      .prepare(
        `SELECT role, name, phone, email, start_date AS startDate, end_date AS endDate FROM grant_assignment WHERE grant_id = ? AND ${CURRENT_ASSIGNMENT_SQL}`
      )
      .all(grantId) as unknown as Assignment[];
    return sortAssignments(expandRoles(rows));
  }

  // ST-025 criterion 1: assignments of a grant whose role is a primary assignment role.
  listPrimaryAssignments(grantId: number): Assignment[] {
    return this.listAssignments(grantId).filter((a) => isPrimaryAssignment(a.role));
  }

  // AB#PAM-10, criterion 4 (FR-GDP-10): the upcoming and expired assignments of a grant, with their Status (assignmentStatus) and
  // Source. Active assignments are left out. SQL keeps only the rows that can be upcoming or expired (a start after today, an end
  // before today, or a closed grant); the status is then read by assignmentStatus, as on the By Contact view. Parameterized.
  listUpcomingExpiredAssignments(grantId: number, today: string = new Date().toISOString().slice(0, 10)): GrantContactRow[] {
    const rows = this.db
      .prepare(
        `SELECT a.role AS role, a.name AS name, a.phone AS phone, a.email AS email, a.start_date AS startDate,
                a.end_date AS endDate, a.source AS source, g.status AS grantStatus
           FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
          WHERE a.grant_id = ?
            AND (UPPER(TRIM(g.status)) IN ('CLOSED', 'C')
                 OR SUBSTR(a.start_date, 1, 10) > ?
                 OR (a.end_date <> '' AND SUBSTR(a.end_date, 1, 10) < ?))
          ORDER BY a.id`
      )
      .all(grantId, today, today) as unknown as {
        role: string; name: string; phone: string; email: string; startDate: string; endDate: string; source: string; grantStatus: string;
      }[];
    return expandRoles(rows)
      .map((r): GrantContactRow => {
        const status = assignmentStatus(r, grantStatusValue(r.grantStatus), today);
        return {
          role: String(r.role),
          name: String(r.name),
          phone: String(r.phone ?? ''),
          email: String(r.email ?? ''),
          startDate: String(r.startDate ?? ''),
          endDate: String(r.endDate ?? ''),
          status,
          statusColor: ASSIGNMENT_STATUS_COLORS[status],
          source: String(r.source ?? ''),
        };
      })
      .filter((r) => r.status !== 'Active');
  }

  // AB#PAM-14, U-15.5 G-GDP-33 (AC8): the other contacts linked to a grant (Grant Associations): its assignment rows that do not hold a
  // primary role (the primary ones are the Primary Assignments cards), one entry per role, with the stored Source. Parameterized.
  // AB#R-39, criterion 3: the date rule (CURRENT_ASSIGNMENT_SQL) is not applied here, so contacts with no dates are shown.
  listGrantAssociationContacts(grantId: number): { role: string; name: string; phone: string; email: string; source: string }[] {
    const rows = this.db
      .prepare('SELECT role, name, phone, email, source FROM grant_assignment WHERE grant_id = ? ORDER BY id')
      .all(grantId) as unknown as { role: string; name: string; phone: string; email: string; source: string }[];
    return expandRoles(rows)
      .filter((r) => !isPrimaryAssignment(r.role))
      .map((r) => ({
        role: String(r.role ?? ''),
        name: String(r.name ?? ''),
        phone: String(r.phone ?? ''),
        email: String(r.email ?? ''),
        source: String(r.source ?? ''),
      }));
  }
}
