import { ASSIGNMENT_STATUS_COLORS, CURRENT_ASSIGNMENT_SQL, assignmentStatus, easternToday, expandRoles, grantRoleCode, isPrimaryAssignment, joinRoles, parseRoles, roleSortOrder } from './assignmentModel';
import { AssignmentStore } from './assignments';
import { ByContactResult, Contact, ContactDetail, ContactFilters, ContactInput, ContactRow, ContactType, EditContactInput, EditableContact, ExistingContact, RECIPIENT_CONTACT_ROLES, RecipientContactInput, contactTypeOfRole, formatPhone, isSystemIdName, splitName, validateRecipientContact } from './contactModel';
import { FilterValue, RecipientContactSummary, filterMatches, filterValues, grantStatusValue } from './grantModel';
import { formatDisplayPeriod } from '../displayFormat';
import { linkedFilterOptions } from '../linkedFilters';

// AB#PAM-16, criteria 1, 4: the By Contact grid sorts by any of its columns; an unknown key falls back to the default (Name A to Z).
export const CONTACT_SORT_KEYS = ['name', 'phone', 'email', 'jobTitle', 'contactType', 'organization', 'source', 'status'] as const;
export type ContactSortKey = (typeof CONTACT_SORT_KEYS)[number];
export interface ContactSort {
  key: ContactSortKey;
  dir: 'asc' | 'desc';
}
export const DEFAULT_CONTACT_SORT: ContactSort = { key: 'name', dir: 'asc' };

// AB#pam-24 R-93: the By Contact list filters that link to each other (linkedFilters.ts).
type LinkedContactKey = 'portfolio' | 'region' | 'grantProgram' | 'programOffice' | 'contactType' | 'recipient' | 'organization' | 'source';
const LINKED_CONTACT_KEYS: LinkedContactKey[] = [
  'portfolio', 'region', 'grantProgram', 'programOffice', 'contactType', 'recipient', 'organization', 'source',
];
// One row's value(s) for each linked filter: a grant with several offices ("A;B") and a contact with several sources ("A, B").
function linkedContactValue(row: ContactRow, key: LinkedContactKey): string[] {
  if (key === 'programOffice') return row.programOffice.split(';').map((s) => s.trim());
  if (key === 'source') return row.source.split(',').map((s) => s.trim());
  return [String(row[key] ?? '')];
}

// AB#PAM-16, criteria 1, 3: one comparer shared by all the rows (case-insensitive, as the grid ignores upper and lower case).
const CONTACT_TEXT_ORDER = new Intl.Collator(undefined, { sensitivity: 'base' });

// AB#PAM-16, criterion 1 (sort the full list before paging): sorts every row by the chosen column. Empty values go last in both
// directions (criterion 3). Ties keep the order the rows came in.
export function sortContactRows(rows: readonly ContactRow[], sort: ContactSort): ContactRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  return rows
    // AB#PAM-16, criterion 2: a system-id name sorts as an empty name, so it goes last.
    .map((row, i) => ({ row, i, v: (sort.key === 'name' && isSystemIdName(row.name) ? '' : String(row[sort.key] ?? '')).trim() }))
    .sort((a, b) => {
      if (a.v === '' || b.v === '') {
        if (a.v === b.v) return a.i - b.i;
        return a.v === '' ? 1 : -1;
      }
      return CONTACT_TEXT_ORDER.compare(a.v, b.v) * sign || a.i - b.i;
    })
    .map((x) => x.row);
}

// Contacts: the contact grid, contact detail and recipient contact add/edit.
export class ContactDataStore extends AssignmentStore {
  // AB#PAM-10, criterion 4 (FR-REC-04): the contacts of one recipient, read in SQL from the assignments of its grants (the grants
  // with that recipient name; with a UEI given, only those with that UEI). Grantor contacts hold a grantor role (GMS, GMO, PO,
  // PAO); recipient contacts hold any other role. Each contact lists its roles and the number of its grants that are not CLOSED.
  listRecipientContacts(recipient: string, uei?: string): { recipientContacts: RecipientContactSummary[]; grantorContacts: RecipientContactSummary[] } {
    const clauses = ['TRIM(g.recipient) = ?'];
    const params: string[] = [recipient.trim()];
    if (uei !== undefined) {
      clauses.push('TRIM(g.uei) = ?');
      params.push(uei.trim());
    }
    const rows = this.db
      .prepare(
        `SELECT a.name AS name, a.email AS email, a.phone AS phone, a.job_title AS jobTitle, a.source AS source,
                a.role AS role, g.id AS grantId, g.status AS status
           FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
          WHERE ${clauses.join(' AND ')} AND ${CURRENT_ASSIGNMENT_SQL}
          ORDER BY a.name, a.id`
      )
      .all(...params) as unknown as {
        name: string; email: string; phone: string; jobTitle: string; source: string; role: string; grantId: number; status: string;
      }[];
    const groups = new Map<string, {
      name: string; email: string; phone: string; jobTitle: string; source: string; recipientSide: boolean; roles: Set<string>; grants: Set<number>;
    }>();
    // AB#R-85, criterion 4: an inactive (deleted) contact is not in the active lists.
    const inactiveKeys = this.inactiveContactKeys();
    for (const r of expandRoles(rows)) {
      const role = grantRoleCode(r.role);
      if (role === '') continue;
      if (inactiveKeys.has(`${r.name}\u0000${r.email}`)) continue;
      const recipientSide = contactTypeOfRole(role) === 'Recipient';
      const key = `${recipientSide ? 'R' : 'G'}\u0000${r.name}\u0000${r.email}`;
      let group = groups.get(key);
      if (group === undefined) {
        // AB#PAM-14, U-16.2 (G-RDP-09, G-RDP-10): phone, job title and source are those of the first stored assignment of the contact.
        group = {
          name: r.name, email: r.email, phone: r.phone ?? '', jobTitle: r.jobTitle ?? '', source: r.source ?? '',
          recipientSide, roles: new Set<string>(), grants: new Set<number>(),
        };
        groups.set(key, group);
      }
      group.roles.add(role);
      if (grantStatusValue(r.status) !== 'Closed') group.grants.add(Number(r.grantId));
    }
    const summaries = [...groups.values()].map((g) => ({
      name: g.name,
      email: g.email,
      phone: g.phone,
      jobTitle: g.jobTitle,
      source: g.source,
      roles: [...g.roles].sort((a, b) => roleSortOrder(a) - roleSortOrder(b) || a.localeCompare(b)),
      activeGrants: g.grants.size,
      recipientSide: g.recipientSide,
    }));
    const byName = (a: RecipientContactSummary, b: RecipientContactSummary) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email);
    return {
      recipientContacts: summaries.filter((s) => s.recipientSide).sort(byName).map(({ recipientSide: _side, ...s }) => s),
      grantorContacts: summaries.filter((s) => !s.recipientSide).sort(byName).map(({ recipientSide: _side, ...s }) => s),
    };
  }

  listContactHistory(email: string): { name: string; event: string; createdAt: string }[] {
    return this.db
      .prepare('SELECT name, event, created_at AS createdAt FROM contact_history WHERE email = ? ORDER BY id')
      .all(email) as unknown as { name: string; event: string; createdAt: string }[];
  }

  // ST-007 AC1: type-ahead search of existing contacts by name or email.
  searchContacts(q: string): ExistingContact[] {
    // '!' is the single-character LIKE escape.
    const term = q.trim().toLowerCase().replace(/[!%_]/g, (m) => `!${m}`);
    if (term === '') return [];
    const like = `%${term}%`;
    const fromAssignments = this.db
      .prepare(
        `SELECT name, email, MAX(phone) AS phone, MIN(source) AS source
         FROM grant_assignment
         WHERE LOWER(name) LIKE ? ESCAPE '!' OR LOWER(email) LIKE ? ESCAPE '!'
         GROUP BY name, email`
      )
      .all(like, like) as unknown as ExistingContact[];
    const fromContacts = this.db
      .prepare(
        `SELECT name, email, phone, CASE WHEN source = '' THEN 'PAM' ELSE source END AS source FROM contact
         WHERE LOWER(name) LIKE ? ESCAPE '!' OR LOWER(email) LIKE ? ESCAPE '!'`
      )
      .all(like, like) as unknown as ExistingContact[];
    const merged = new Map<string, ExistingContact>();
    for (const c of [...fromAssignments, ...fromContacts]) {
      const k = `${c.name}|${c.email}`;
      const prev = merged.get(k);
      if (!prev) merged.set(k, { ...c });
      else {
        if (prev.phone === '') prev.phone = c.phone;
        prev.source = c.source;
      }
    }
    // Only the contact table reliably says where a contact comes from (no source: created in PAM);
    // legacy assignments default to source 'PAM' and are not trusted.
    for (const c of merged.values()) {
      if (c.source === 'PAM' && !this.hasPamContactRow(c.name, c.email)) c.source = 'Unknown';
    }
    // AB#R-85, criterion 4: an inactive (deleted) contact is not offered by the Add Contact search.
    for (const [k, c] of [...merged.entries()]) {
      if (this.isInactiveContact(c.name, c.email)) merged.delete(k);
    }
    return [...merged.values()]
      .sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email))
      .slice(0, 10);
  }

  protected hasPamContactRow(name: string, email: string): boolean {
    return !!this.db.prepare('SELECT 1 AS x FROM contact WHERE name = ? AND email = ?').get(name, email);
  }

  // Resolves an organization typed as recipient name or UEI to the recipient name.
  resolveRecipient(org: string): string | undefined {
    const v = org.trim();
    if (v === '') return undefined;
    const row = this.db
      .prepare('SELECT recipient FROM grant_record WHERE recipient = ? OR (uei <> \'\' AND uei = ?) ORDER BY id LIMIT 1')
      .get(v, v) as unknown as { recipient: string } | undefined;
    return row?.recipient;
  }

  // Not-closed grants; limited to one recipient when given.
  listGrantChoices(recipient?: string): { id: number; fain: string; recipient: string }[] {
    return this.listGrants()
      .filter((g) => recipient === undefined || g.recipient === recipient)
      .map((g) => ({ id: g.id, fain: g.fain, recipient: g.recipient }));
  }

  // ST-007 AC6/AC7: saves a new PAM contact on each selected grant and writes a history event per grant.
  // The actor (signed-in user name) is recorded on each history row; empty for automation ("System").
  addRecipientContact(input: RecipientContactInput, grantIds: number[], actor: string = ''): { ok: true } | { ok: false; errors: Record<string, string> } {
    const errors = validateRecipientContact(input);
    const recipient = this.resolveRecipient(input.organization);
    if (!errors.organization && recipient === undefined) errors.organization = 'Enter a recipient name or UEI that exists.';
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    const allowed = new Set(this.listGrantChoices(recipient).map((g) => g.id));
    const ids = [...new Set(grantIds)];
    // AB#R-84, criterion 3: SAVE works without a grant; the contact is saved and no grant is associated. Any grant picked must
    // belong to the recipient.
    if (!ids.every((id) => allowed.has(id))) {
      return { ok: false, errors: { grants: 'Choose at least one grant of the organization.' } };
    }
    const now = new Date().toISOString();
    // AB#R-39, criterion 1: the new assignment starts today (Eastern), so it shows on the grant's lists.
    const startDate = easternToday();
    // Roles are optional; a contact without roles is stored with an empty role.
    // ST-025 criterion 2: all roles of the contact on one grant go into one comma-separated value.
    const roleValue = joinRoles([...new Set(input.roles)]);
    // AB#R-84, criterion 3: a contact saved without a grant keeps its details too. The contact table gets the phone, job title
    // and role columns when an existing database does not have them yet.
    const contactCols = this.db.prepare('PRAGMA table_info(contact)').all() as unknown as { name: string }[];
    for (const col of ['phone', 'job_title', 'role']) {
      if (!contactCols.some((c) => c.name === col)) {
        this.db.exec(`ALTER TABLE contact ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
      }
    }
    this.db.exec('BEGIN');
    try {
      const ins = this.db.prepare(
        `INSERT INTO grant_assignment (grant_id, role, name, phone, email, source, updated_at, job_title, department, comment, portal_access, start_date)
         VALUES (?, ?, ?, ?, ?, 'PAM', ?, ?, ?, ?, ?, ?)`
      );
      // AC6: also keep the contact in the contact table so the Contacts page lists it.
      if (!this.hasPamContactRow(input.name.trim(), input.email.trim())) {
        this.db
          .prepare('INSERT INTO contact (name, email, organization, first_name, last_name, phone, job_title, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .run(input.name.trim(), input.email.trim(), recipient ?? input.organization.trim(),
            splitName(input.name).firstName, splitName(input.name).lastName,
            formatPhone(input.phone) ?? input.phone.trim(), input.jobTitle.trim(), roleValue);
      }
      for (const id of ids) {
        ins.run(id, roleValue, input.name.trim(), formatPhone(input.phone) ?? input.phone.trim(), input.email.trim(), now, input.jobTitle.trim(),
          input.department.trim(), input.comment.trim(), input.portalAccess ? 1 : 0, startDate);
        // AB#ST-009, criterion 1: the added contact is a history event on the grant, with its user and the new values
        // (name, organization, roles, email, phone, job title, department, portal access, comment).
        const added = [
          `Name: ${input.name.trim()}`,
          `Organization: ${recipient ?? input.organization.trim()}`,
          `Roles: ${roleValue}`,
          `Email: ${input.email.trim()}`,
          `Phone: ${formatPhone(input.phone) ?? input.phone.trim()}`,
          `Job Title: ${input.jobTitle.trim()}`,
          `Department: ${input.department.trim()}`,
          `Portal access: ${input.portalAccess ? 'Yes' : 'No'}`,
          `Comment: ${input.comment.trim()}`,
        ].join('; ');
        this.writeGrantHistory(id, `Contact added (Source = PAM): ${input.name.trim()}`, now, actor, 'Contact', '', added);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return { ok: true };
  }

  // ST-007 AC1/AC2: associates an existing contact; only contacts created in PAM are allowed.
  associateExistingContact(name: string, email: string, grantIds: number[], actor: string = ''): 'ok' | 'notPam' | 'invalid' {
    // Only the contact table proves PAM creation (legacy assignments default to source 'PAM').
    if (!this.hasPamContactRow(name, email)) return 'notPam';
    const rows = this.db
      .prepare("SELECT role, phone, job_title AS jobTitle, department, comment, portal_access AS portal FROM grant_assignment WHERE name = ? AND email = ? AND source = 'PAM'")
      .all(name, email) as unknown as { role: string; phone: string; jobTitle: string; department: string; comment: string; portal: number }[];
    if (rows.length === 0) {
      rows.push({ role: '', phone: '', jobTitle: '', department: '', comment: '', portal: 0 });
    }
    const allowed = new Set(this.listGrantChoices().map((g) => g.id));
    const ids = [...new Set(grantIds)];
    if (ids.length === 0 || !ids.every((id) => allowed.has(id))) return 'invalid';
    const template = rows[0];
    const roleList = [...new Set(rows.flatMap((r) => parseRoles(r.role)))];
    const now = new Date().toISOString();
    // AB#R-39, criterion 1: a contact linked to a grant starts today (Eastern).
    const startDate = easternToday();
    this.db.exec('BEGIN');
    try {
      const has = this.db.prepare('SELECT id, role, start_date AS startDate FROM grant_assignment WHERE grant_id = ? AND name = ? AND email = ? ORDER BY id');
      const upd = this.db.prepare(
        "UPDATE grant_assignment SET role = ?, updated_at = ?, start_date = CASE WHEN start_date IS NULL OR TRIM(start_date) = '' THEN ? ELSE start_date END WHERE id = ?"
      );
      const del = this.db.prepare('DELETE FROM grant_assignment WHERE id = ?');
      const ins = this.db.prepare(
        `INSERT INTO grant_assignment (grant_id, role, name, phone, email, source, updated_at, job_title, department, comment, portal_access, start_date)
         VALUES (?, ?, ?, ?, ?, 'PAM', ?, ?, ?, ?, ?, ?)`
      );
      for (const id of ids) {
        const existing = has.all(id, name, email) as unknown as { id: number; role: string; startDate: string | null }[];
        // AB#ST-009, criterion 1: the old and new roles of the contact on this grant (empty old value when none existed).
        let before = '';
        let after: string;
        if (existing.length === 0) {
          after = joinRoles(roleList);
          ins.run(id, after, name, template.phone, email, now, template.jobTitle, template.department, template.comment, template.portal, startDate);
        } else {
          // ST-025 criterion 2: merge into the existing comma-separated roles of the contact on this grant.
          before = joinRoles([...new Set(existing.flatMap((x) => parseRoles(x.role)))]);
          after = joinRoles([...new Set([...existing.flatMap((x) => parseRoles(x.role)), ...roleList])]);
          // AB#R-39, criterion 1-2: an undated assignment gets today (Eastern) as its start date, so it shows on the grant's lists.
          const undated = existing[0].startDate === null || String(existing[0].startDate).trim() === '';
          if (after !== existing[0].role || undated) upd.run(after, now, startDate, existing[0].id);
          for (const extra of existing.slice(1)) del.run(extra.id);
        }
        // AB#ST-009, criterion 1: the associated contact is a history event on the grant, with its user and the old and new values.
        this.writeGrantHistory(id, `Contact associated (Source = PAM): ${name}`, now, actor, 'Contact',
          `${name}; Roles: ${before}`, `${name}; Roles: ${after}`);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return 'ok';
  }

  // ST-008: current editable values of a contact; pamCreated is proven only by the contact table.
  getEditableContact(name: string, email: string): EditableContact | undefined {
    const row = this.db
      .prepare(
        `SELECT phone, job_title AS jobTitle, department, comment, portal_access AS portal
         FROM grant_assignment WHERE name = ? AND email = ? ORDER BY id LIMIT 1`
      )
      .get(name, email) as unknown as
      | { phone: string; jobTitle: string; department: string; comment: string; portal: number }
      | undefined;
    const pam = this.hasPamContactRow(name, email);
    if (!row && !pam) return undefined;
    const roleRows = [...new Set(
      (this.db
        .prepare("SELECT DISTINCT role FROM grant_assignment WHERE name = ? AND email = ? AND role <> ''")
        .all(name, email) as unknown as { role: string }[]).flatMap((r) => parseRoles(r.role))
    )].sort().map((role) => ({ role }));
    // Stored organization for PAM contacts; otherwise (or for legacy rows) the recipient of the first grant.
    const stored = this.db
      .prepare('SELECT organization FROM contact WHERE name = ? AND email = ? ORDER BY id LIMIT 1')
      .get(name, email) as unknown as { organization: string } | undefined;
    const fromGrant = this.db
      .prepare(
        `SELECT g.recipient AS recipient FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
         WHERE a.name = ? AND a.email = ? ORDER BY a.id LIMIT 1`
      )
      .get(name, email) as unknown as { recipient: string } | undefined;
    return {
      pamCreated: pam,
      organization: stored?.organization || fromGrant?.recipient || '',
      roles: roleRows.map((r) => r.role),
      name,
      email,
      phone: row?.phone ?? '',
      jobTitle: row?.jobTitle ?? '',
      department: row?.department ?? '',
      comment: row?.comment ?? '',
      portalAccess: (row?.portal ?? 0) === 1,
    };
  }

  // ST-008 AC1/AC2/AC3: PAM-created contacts edit every field except email; other sources edit Comment only.
  // Each change writes a history event with old and new values on every affected grant.
  // AB#ST-009, criterion 1: the actor (signed-in user name) is recorded with the history rows; empty means "System".
  updateRecipientContact(
    name: string,
    email: string,
    input: EditContactInput,
    actor: string = ''
  ): { ok: true } | { ok: false; notFound?: true; errors: Record<string, string> } {
    const current = this.getEditableContact(name, email);
    if (!current) return { ok: false, notFound: true, errors: {} };
    const allowedRoles = RECIPIENT_CONTACT_ROLES as readonly string[];
    const next: EditContactInput = current.pamCreated
      ? input
      : { ...input, name: current.name, phone: current.phone, jobTitle: current.jobTitle, department: current.department, portalAccess: current.portalAccess, roles: undefined };
    const errors = validateRecipientContact({
      name: next.name, organization: '-', jobTitle: next.jobTitle, department: next.department,
      email, phone: next.phone, roles: next.roles ?? [], portalAccess: next.portalAccess, comment: next.comment,
    });
    delete errors.organization;
    // Email is read-only on edit (ST-037 AC6); fields of other-source contacts are not editable, so not validated.
    delete errors.email;
    if (!current.pamCreated) {
      delete errors.name;
      delete errors.phone;
    }
    // Organization is editable for PAM contacts only; a changed value must name an existing recipient or UEI.
    let newOrg = current.organization;
    if (current.pamCreated && input.organization !== undefined && input.organization.trim() !== current.organization) {
      const typed = input.organization.trim();
      if (typed === '') errors.organization = 'A value is required';
      else if (typed.length > 200) errors.organization = 'Enter an organization of up to 200 characters.';
      else {
        const resolved = this.resolveRecipient(typed);
        if (resolved === undefined) errors.organization = 'Enter a recipient name or UEI that exists.';
        else newOrg = resolved;
      }
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    // Roles outside the editable set are preserved as they are.
    const keptRoles = current.roles.filter((r) => !allowedRoles.includes(r));
    const newRoles = next.roles === undefined ? current.roles : [...new Set([...next.roles, ...keptRoles])].sort();
    const clean: EditContactInput = {
      name: next.name.trim(), phone: formatPhone(next.phone) ?? next.phone.trim(), jobTitle: next.jobTitle.trim(),
      department: next.department.trim(), portalAccess: next.portalAccess, comment: next.comment.trim(),
    };
    const rolesChanged = newRoles.join(',') !== current.roles.join(',');
    const labels: [string, string, string][] = [
      ['Name', current.name, clean.name],
      ['Organization', current.organization, newOrg],
      ['Phone', current.phone, clean.phone],
      ['Job Title', current.jobTitle, clean.jobTitle],
      ['Department', current.department, clean.department],
      ['Recipient Portal access', current.portalAccess ? 'Yes' : 'No', clean.portalAccess ? 'Yes' : 'No'],
      ['Roles', current.roles.join(', '), newRoles.join(', ')],
      ['Comment', current.comment, clean.comment],
    ];
    const changes = labels.filter(([, o, n]) => o !== n);
    if (changes.length === 0) return { ok: true };
    const now = new Date().toISOString();
    const text = `Contact edited: ${changes.map(([l, o, n]) => `${l} "${o}" -> "${n}"`).join('; ')}`;
    this.db.exec('BEGIN');
    try {
      const grants = this.db
        .prepare('SELECT DISTINCT grant_id AS g FROM grant_assignment WHERE name = ? AND email = ?')
        .all(name, email) as unknown as { g: number }[];
      if (current.pamCreated) {
        this.db
          .prepare(
            `UPDATE grant_assignment SET name = ?, phone = ?, job_title = ?, department = ?, portal_access = ?, comment = ?, updated_at = ?
             WHERE name = ? AND email = ? AND source = 'PAM'`
          )
          .run(clean.name, clean.phone, clean.jobTitle, clean.department, clean.portalAccess ? 1 : 0, clean.comment, now, name, email);
        this.db
          .prepare('UPDATE contact SET name = ?, organization = ?, first_name = ?, last_name = ? WHERE name = ? AND email = ?')
          .run(clean.name, newOrg, splitName(clean.name).firstName, splitName(clean.name).lastName, name, email);
        if (rolesChanged) this.applyRoles(grants.map((x) => x.g), clean.name, email, newRoles, now);
      } else {
        this.db
          .prepare('UPDATE grant_assignment SET comment = ?, updated_at = ? WHERE name = ? AND email = ?')
          .run(clean.comment, now, name, email);
      }
      // AB#ST-009, criterion 1: each history row keeps the user, the changed fields, and their old and new values.
      const field = changes.map(([l]) => l).join(', ');
      const oldText = changes.map(([l, o]) => `${l}: ${o}`).join('; ');
      const newText = changes.map(([l, , n]) => `${l}: ${n}`).join('; ');
      for (const { g } of grants) this.writeGrantHistory(g, text, now, actor, field, oldText, newText);
      // AC3: always recorded, also for a contact without any grant.
      this.db
        .prepare('INSERT INTO contact_history (name, email, event, created_at, user_name, field, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(clean.name, email, text, now, actor.trim() || 'System', field, oldText, newText);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return { ok: true };
  }

  // AB#R-85, criterion 4: keys (name and email) of the inactive contacts.
  protected inactiveContactKeys(): Set<string> {
    const rows = this.db
      .prepare('SELECT name, email FROM contact WHERE is_active = 0')
      .all() as unknown as { name: string; email: string }[];
    return new Set(rows.map((r) => `${r.name}\u0000${r.email}`));
  }

  // AB#R-85, criterion 1: the Source of the contact record ('PAM' when stored empty, as in searchContacts); undefined when there is no record.
  protected contactRecordSource(name: string, email: string): string | undefined {
    const row = this.db
      .prepare('SELECT source FROM contact WHERE name = ? AND email = ? ORDER BY id LIMIT 1')
      .get(name, email) as unknown as { source: string | null } | undefined;
    if (!row) return undefined;
    const source = (row.source ?? '').trim();
    return source === '' ? 'PAM' : source;
  }

  // AB#R-85, criterion 4: true when the contact record is inactive (deleted).
  isInactiveContact(name: string, email: string): boolean {
    return !!this.db.prepare('SELECT 1 AS x FROM contact WHERE name = ? AND email = ? AND is_active = 0').get(name, email);
  }

  // AB#R-85, criterion 6: the inactive contact with this email, if any (the Add Contact form offers to restore it).
  findInactiveContactByEmail(email: string): { name: string; email: string } | undefined {
    const v = email.trim();
    if (v === '') return undefined;
    return this.db
      .prepare('SELECT name, email FROM contact WHERE email = ? AND is_active = 0 ORDER BY id LIMIT 1')
      .get(v) as unknown as { name: string; email: string } | undefined;
  }

  // AB#R-85, criteria 1-3: deletes a PAM contact. The record is kept and marked inactive; its grant links end today; each
  // grant and the contact get a history event with the user and time. Only PAM-created contacts can be deleted.
  deleteRecipientContact(name: string, email: string, actor: string = '', today: string = easternToday()): 'ok' | 'notFound' | 'notPam' | 'inactive' {
    // AB#R-85, criterion 1: the contact record's own Source must be PAM; any other source (or a name with no record) is refused.
    const source = this.contactRecordSource(name, email);
    if (source === undefined) {
      const known = this.db.prepare('SELECT 1 AS x FROM grant_assignment WHERE name = ? AND email = ? LIMIT 1').get(name, email);
      return known ? 'notPam' : 'notFound';
    }
    if (source !== 'PAM') return 'notPam';
    if (this.isInactiveContact(name, email)) return 'inactive';
    const now = new Date().toISOString();
    const grants = this.db
      .prepare('SELECT DISTINCT grant_id AS g FROM grant_assignment WHERE name = ? AND email = ?')
      .all(name, email) as unknown as { g: number }[];
    const text = `Contact deleted (Source = PAM): ${name}; grant links ended ${today}`;
    this.db.exec('BEGIN');
    try {
      this.db.prepare('UPDATE contact SET is_active = 0 WHERE name = ? AND email = ?').run(name, email);
      this.db
        .prepare(
          `UPDATE grant_assignment SET end_date = CASE WHEN end_date = '' OR end_date > ? THEN ? ELSE end_date END, updated_at = ?
            WHERE name = ? AND email = ?`
        )
        .run(today, today, now, name, email);
      for (const { g } of grants) this.writeGrantHistory(g, text, now, actor, 'Contact', 'Active', 'Inactive');
      this.writeContactHistory(name, email, text, now, actor, 'Contact', 'Active', 'Inactive');
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return 'ok';
  }

  // AB#R-85, criterion 5: restores an inactive contact to active. Its old grant links are not brought back.
  restoreRecipientContact(name: string, email: string, actor: string = ''): 'ok' | 'notFound' | 'notPam' | 'active' {
    const source = this.contactRecordSource(name, email);
    if (source === undefined) return 'notFound';
    if (source !== 'PAM') return 'notPam';
    if (!this.isInactiveContact(name, email)) return 'active';
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.db.prepare('UPDATE contact SET is_active = 1 WHERE name = ? AND email = ?').run(name, email);
      this.writeContactHistory(name, email, `Contact restored: ${name}`, now, actor, 'Contact', 'Inactive', 'Active');
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return 'ok';
  }

  // ST-008 AC1: makes each grant's PAM assignments of the contact match the chosen roles.
  protected applyRoles(grantIds: number[], name: string, email: string, roles: string[], now: string): void {
    const sel = this.db.prepare("SELECT id, role FROM grant_assignment WHERE grant_id = ? AND name = ? AND email = ? AND source = 'PAM' ORDER BY id");
    const del = this.db.prepare('DELETE FROM grant_assignment WHERE id = ?');
    const upd = this.db.prepare('UPDATE grant_assignment SET role = ?, updated_at = ? WHERE id = ?');
    for (const g of grantIds) {
      const rows = sel.all(g, name, email) as unknown as { id: number; role: string }[];
      if (rows.length === 0) continue;
      // ST-025 criterion 2: one row per grant holding the comma-separated roles.
      upd.run(joinRoles(roles), now, rows[0].id);
      for (const r of rows.slice(1)) del.run(r.id);
    }
  }

  // ST-004 AC1-AC3: By Contact rows (toggle + filters) and right-rail statistics. One row per contact: every contact record, plus
  // each person (name and email) who is only on assignments. AB#PAM-16: the rows are sorted here, before the grid pages them.
  listContacts(
    filters: ContactFilters = {},
    scope: 'active' | 'all' = 'active',
    today: string = new Date().toISOString().slice(0, 10),
    sort: ContactSort = DEFAULT_CONTACT_SORT
  ): ByContactResult {
    type GrantPart = Pick<ContactRow, 'recipient' | 'programOffice' | 'portfolio' | 'region' | 'grantProgram'> & { grantStatus: string };
    // The assignments of one person: every role and source, and the ids of the first ones (any, with a phone, with a job title, on a
    // grant that passes the filters).
    type AssignedPerson = { name: string; email: string; roles: string; sources: string; firstId: number; phoneId: number | null; jobTitleId: number | null; grantId: number | null };
    type AssignmentPart = { id: number; name: string; email: string; phone: string; jobTitle: string; grantId: number; startDate: string; endDate: string };
    type StoredContact = Pick<ContactRow, 'name' | 'phone' | 'email' | 'source' | 'jobTitle' | 'organization'> & { storedType: string; isActive: number };
    // stored: has a contact record. grant: the first grant of the contact that passes the grant filters.
    // firstGrant: its first grant, whatever the filters. sources: every single source on its records.
    type Person = StoredContact & { stored: boolean; grantor: boolean; status: ContactRow['status']; sources: Set<string>; grant?: GrantPart; firstGrant?: GrantPart };
    const grants = new Map((this.db
      .prepare(
        `SELECT id, recipient, program_office AS programOffice, portfolio, region, grant_program AS grantProgram, status AS grantStatus
           FROM grant_record`
      )
      .all() as unknown as (GrantPart & { id: number })[]).map((g) => [g.id, g] as const));
    const people = new Map<string, Person>();
    const splitSources = (text: string) => text.split(',').map((s) => s.trim()).filter((s) => s !== '');
    for (const c of this.db
      .prepare(
        `SELECT name, phone, email, source, job_title AS jobTitle, organization, contact_type AS storedType, is_active AS isActive
           FROM contact ORDER BY id`
      )
      .all() as unknown as StoredContact[]) {
      const key = `${c.name}|${c.email}`;
      if (!people.has(key)) people.set(key, { ...c, stored: true, grantor: false, status: c.isActive === 0 ? 'Inactive' : 'Active', sources: new Set(splitSources(c.source)) });
    }
    const passing = () => JSON.stringify([...grants].filter(([, g]) =>
      filterMatches(g.portfolio, filters.portfolio) &&
      filterMatches(g.region, filters.region) &&
      filterMatches(g.grantProgram, filters.grantProgram) &&
      // A grant with several offices holds them as "A;B".
      g.programOffice.split(';').some((office) => filterMatches(office, filters.programOffice)) &&
      filterMatches(g.recipient, filters.recipient)).map(([id]) => id));
    const picked = (v?: FilterValue) => filterValues(v).length > 0;
    const grantFilter = [filters.portfolio, filters.region, filters.grantProgram, filters.programOffice].some(picked);
    const recipientFilter = picked(filters.recipient);
    const filtered = grantFilter || recipientFilter;
    // Active: started (no start date or not after today) and not ended. SQL groups the assignments by person, so only one row per
    // person is read. NOT INDEXED: reading the table once is faster than following the person index for every row.
    const inScope = scope === 'active' ? "(end_date = '' OR end_date >= ?) AND (start_date = '' OR start_date <= ?)" : '1 = 1';
    const scopeParams = scope === 'active' ? [today, today] : [];
    const assigned = this.db
      .prepare(
        `SELECT name, email, GROUP_CONCAT(DISTINCT role) AS roles, GROUP_CONCAT(DISTINCT source) AS sources, MIN(id) AS firstId,
                MIN(CASE WHEN phone <> '' THEN id END) AS phoneId, MIN(CASE WHEN job_title <> '' THEN id END) AS jobTitleId,
                ${filtered ? 'MIN(CASE WHEN grant_id IN (SELECT value FROM json_each(?)) THEN id END)' : 'MIN(id)'} AS grantId
           FROM grant_assignment NOT INDEXED WHERE ${inScope}
          GROUP BY name, email ORDER BY firstId`
      )
      .all(...(filtered ? [passing()] : []), ...scopeParams) as unknown as AssignedPerson[];
    const assignmentSql = 'SELECT id, name, email, phone, job_title AS jobTitle, grant_id AS grantId, start_date AS startDate, end_date AS endDate FROM grant_assignment';
    const firstIds = [...new Set(assigned.flatMap((a) => [a.firstId, a.phoneId, a.jobTitleId, a.grantId]))].filter((id) => id !== null);
    const firsts = new Map((this.db
      .prepare(`${assignmentSql} WHERE id IN (SELECT value FROM json_each(?))`)
      .all(JSON.stringify(firstIds)) as unknown as AssignmentPart[]).map((a) => [a.id, a] as const));
    const first = (id: number | null) => (id === null ? undefined : firsts.get(id));
    const grantOf = (id: number | null) => grants.get(first(id)?.grantId ?? -1);
    for (const a of assigned) {
      const key = `${a.name}|${a.email}`;
      let p = people.get(key);
      if (p === undefined) {
        p = { name: a.name, phone: '', email: a.email, source: '', jobTitle: '', organization: '', storedType: '', isActive: 1, stored: false, grantor: false, status: 'Expired', sources: new Set() };
        people.set(key, p);
      }
      p.firstGrant = grantOf(a.firstId);
      for (const s of splitSources(a.sources)) p.sources.add(s);
      // A contact with a stored type needs its assignments only for the grant filters.
      if (p.storedType !== '' && !filtered) continue;
      p.grantor = parseRoles(a.roles).some((r) => contactTypeOfRole(r) === 'Grantor');
      p.phone ||= first(a.phoneId)?.phone ?? '';
      p.jobTitle ||= first(a.jobTitleId)?.jobTitle ?? '';
      p.grant = grantOf(a.grantId);
    }
    // A person without a contact record takes the status of the assignments.
    const unstored = [...people.values()].filter((p) => !p.stored).map((p) => [p.email, p.name]);
    if (unstored.length > 0) {
      for (const a of this.db
        .prepare(`${assignmentSql} WHERE (email, name) IN (SELECT value ->> 0, value ->> 1 FROM json_each(?)) AND ${inScope}`)
        .all(JSON.stringify(unstored), ...scopeParams) as unknown as AssignmentPart[]) {
        const p = people.get(`${a.name}|${a.email}`);
        if (p === undefined || p.status === 'Active') continue;
        const status = assignmentStatus(a, grants.get(a.grantId)?.grantStatus ?? '', today);
        if (status !== 'Expired') p.status = status;
      }
    }
    const rows: ContactRow[] = [];
    const choices = { source: new Set<string>(), organization: new Set<string>() };
    for (const p of people.values()) {
      if (scope === 'active' && p.status === 'Inactive') continue;
      const contactType: ContactType =
        p.storedType === 'Grantor' || p.storedType === 'Recipient' ? p.storedType : p.grantor ? 'Grantor' : 'Recipient';
      const organizationOf = (g?: GrantPart) => p.organization || (contactType === 'Recipient' ? g?.recipient : g?.programOffice) || '';
      const organization = organizationOf(p.grant);
      // The choices of the Source and Organization filters: the values of every contact of the tab, before the filters.
      for (const s of p.sources) choices.source.add(s);
      choices.organization.add(organizationOf(p.firstGrant).trim());
      // A contact with no grant that passes is still shown when its own organization is the recipient looked for.
      if (p.grant === undefined && (grantFilter || (recipientFilter && !filterMatches(organization, filters.recipient)))) continue;
      if (!filterMatches(contactType, filters.contactType) || !filterMatches(organization, filters.organization)) continue;
      if (picked(filters.source) && ![...p.sources].some((s) => filterMatches(s, filters.source))) continue;
      rows.push({
        status: p.status,
        statusColor: p.status === 'Inactive' ? ASSIGNMENT_STATUS_COLORS.Expired : ASSIGNMENT_STATUS_COLORS[p.status],
        name: p.name,
        phone: p.phone ?? '',
        email: p.email,
        // AB#PAM-14, U-09.6 G-CON-39 (AC4): the stored job title, uppercase, or empty (shown as "–").
        jobTitle: (p.jobTitle ?? '').trim().toUpperCase(),
        contactType,
        organization,
        // Every source of the contact, so the column, the Source filter and the breakdown agree.
        source: [...p.sources].sort().join(', '),
        portfolio: p.grant?.portfolio ?? '',
        region: p.grant?.region ?? '',
        grantProgram: p.grant?.grantProgram ?? '',
        programOffice: p.grant?.programOffice ?? '',
        recipient: p.grant?.recipient ?? organization,
      });
    }
    const sortedRows = sortContactRows(rows, sort);
    const grantorContacts = rows.filter((c) => c.contactType === 'Grantor').length;
    const recipientRows = rows.filter((c) => c.contactType === 'Recipient');
    const recipients = new Set(recipientRows.map((c) => c.organization));
    // AB#PAM-16, criteria 3-4: a contact's source text can hold several sources ("A, B"); each one is counted on its own, once per contact.
    const bySource = new Map<string, number>();
    for (const c of rows) {
      const sources = new Set(c.source.split(',').map((s) => s.trim()).filter((s) => s !== ''));
      for (const s of sources) bySource.set(s, (bySource.get(s) ?? 0) + 1);
    }
    const sorted = (values: Set<string>) => [...values].filter((v) => v !== '').sort((a, b) => a.localeCompare(b));
    return {
      rows: sortedRows,
      choices: { source: sorted(choices.source), organization: sorted(choices.organization) },
      stats: {
        totalGrantorContacts: grantorContacts,
        totalRecipientContacts: recipientRows.length,
        averageContactsPerRecipient:
          recipients.size === 0 ? 0 : Math.round((recipientRows.length / recipients.size) * 100) / 100,
      },
      // AB#PAM-16, criterion 3: the legend lists single sources, largest first.
      sourceBreakdown: [...bySource.entries()]
        .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
        .map(([source, count]) => ({ source, count })),
    };
  }

  // AB#pam-24 R-93, criteria 1-3: the By Contact filter lists, linked to the picked filters. The rows are the contacts of the tab with no
  // filter applied; a picked filter limits the other lists to values that give rows, and a filter's own picks do not limit its own list.
  // With nothing picked, each list is its base list as before.
  linkedContactFilterOptions(
    filters: ContactFilters,
    base: Record<string, string[]>,
    scope: 'active' | 'all' = 'active'
  ): Record<string, string[]> {
    const picked = {} as Record<LinkedContactKey, string[]>;
    for (const key of LINKED_CONTACT_KEYS) picked[key] = filterValues(filters[key]);
    const rows = this.listContacts({}, scope).rows;
    return linkedFilterOptions<ContactRow, LinkedContactKey>(
      rows,
      picked,
      linkedContactValue,
      undefined,
      base as Partial<Record<LinkedContactKey, readonly string[]>>
    );
  }

  // ST-005 AC1-AC3: detail for one recipient contact, identified by name and email.
  getContactDetail(
    name: string,
    email: string,
    scope: 'active' | 'all' = 'active',
    today: string = new Date().toISOString().slice(0, 10),
    contactType: ContactType = 'Recipient'
  ): ContactDetail | undefined {
    const raw = this.db
      .prepare(
        `SELECT a.role AS role, a.phone AS phone, a.source AS source, a.start_date AS startDate, a.end_date AS endDate,
                a.updated_at AS updatedAt, a.job_title AS jobTitle, a.department AS department, a.comment AS comment,
                g.fain AS fain, g.status AS pmsStatus, g.recipient AS recipient, g.program_office AS programOffice,
                g.project_period_start AS projectPeriodStart, g.project_period_end AS projectPeriodEnd
         FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
         WHERE a.name = ? AND a.email = ?
         ORDER BY g.fain, a.id`
      )
      .all(name, email) as unknown as {
      role: string;
      phone: string;
      source: string;
      startDate: string;
      endDate: string;
      fain: string;
      pmsStatus: string;
      recipient: string;
      programOffice: string;
      jobTitle: string;
      department: string;
      comment: string;
      projectPeriodStart: string;
      projectPeriodEnd: string;
      updatedAt?: string;
    }[];
    const record = (this.db
      .prepare(
        `SELECT contact_type AS storedType, organization, source AS storedSource, phone, job_title AS jobTitle
           FROM contact WHERE name = ? AND email = ? ORDER BY id LIMIT 1`
      )
      .all(name, email) as unknown as { storedType: string; organization: string; storedSource: string; phone: string; jobTitle: string }[])[0];
    const isStoredType = record?.storedType === contactType;
    const recipientRows = expandRoles(raw)
      // ST-006 AC1: a contact of the stored type shows all its roles; otherwise the role decides the side it is on.
      .filter((r) => isStoredType || contactTypeOfRole(r.role) === contactType)
      .sort((x, y) => (x.fain < y.fain ? -1 : x.fain > y.fain ? 1 : 0));
    if (recipientRows.length === 0) {
      // A contact record that is on no grant.
      if (!isStoredType) return undefined;
      return {
        name, email, phone: record.phone, jobTitle: record.jobTitle, comment: '',
        recipients: record.organization === '' ? [] : [record.organization],
        departments: [], sources: record.storedSource === '' ? [] : [record.storedSource], lastUpdated: '', assignments: [], grantAssociations: [],
      };
    }
    const first = recipientRows[0];
    const uniq = (v: string[]) => [...new Set(v.filter((x) => x !== ''))].sort((x, y) => x.localeCompare(y));
    // AB#PAM-14, G-CDP-06 (criterion 6): the grant's project period as M/D/YYYY-M/D/YYYY (the dash when not recorded).
    const period = (r: { projectPeriodStart: string; projectPeriodEnd: string }) =>
      formatDisplayPeriod(r.projectPeriodStart, r.projectPeriodEnd);
    const assignments = recipientRows
      .filter((r) => scope === 'all' || !((r.endDate !== '' && r.endDate < today) || (r.startDate !== '' && r.startDate > today)))
      .map((r) => {
        const status = assignmentStatus(r, r.pmsStatus, today);
        return {
          role: r.role,
          fain: r.fain,
          projectPeriod: period(r),
          pmsStatus: r.pmsStatus,
          startDate: r.startDate,
          endDate: r.endDate,
          status,
          statusColor: ASSIGNMENT_STATUS_COLORS[status],
          source: r.source,
        };
      });
    return {
      name,
      email,
      phone: first.phone,
      // AB#PAM-14, G-CDP-01 / G-CDP-02 / G-CDP-03: the stored job title, department and comment of the contact.
      jobTitle: first.jobTitle,
      comment: first.comment,
      recipients: uniq(recipientRows.map((r) => r.recipient)),
      departments: uniq(recipientRows.map((r) => r.department)),
      sources: uniq(recipientRows.map((r) => r.source)),
      // Latest recorded update across the contact's assignments; empty when none is recorded.
      lastUpdated: recipientRows.map((r) => r.updatedAt ?? '').reduce((m, v) => (v > m ? v : m), ''),
      assignments,
      // AB#R-40, criterion 2 (AC4): main roles (GMS, GMO, PO, PAO, AO, Grant ADO, PI/PD) show only under Primary Assignments.
      grantAssociations: recipientRows.filter((r) => !isPrimaryAssignment(r.role)).map((r) => ({
        fain: r.fain,
        role: r.role,
        projectPeriod: period(r),
        pmsStatus: r.pmsStatus,
        // AB#R-59, criterion 3: the association's source, as on the assignments.
        source: r.source,
      })),
    };
  }

  // AB#ST-003, criterion 1: Contact Detail is keyed by name and email, but the By Recipient rows carry names only.
  // This maps each contact name to the email of its assignment (first by id). Names without an email are left out.
  listContactEmailsByName(): Map<string, string> {
    const rows = this.db
      .prepare("SELECT name, email FROM grant_assignment WHERE email <> '' ORDER BY id")
      .all() as unknown as { name: string; email: string }[];
    const byName = new Map<string, string>();
    for (const r of rows) {
      if (!byName.has(r.name)) byName.set(r.name, r.email);
    }
    return byName;
  }

  list(): Contact[] {
    this.backfillNames();
    const rows = this.db
      .prepare('SELECT id, name, email, first_name AS firstName, last_name AS lastName FROM contact ORDER BY name, id')
      .all() as unknown as Contact[];
    // Rows written without split fields (e.g. seed data) fall back to splitting the combined name.
    return rows.map((r) => (r.firstName === '' && r.lastName === '' ? { ...r, ...splitName(r.name) } : r));
  }

  // AB#ST-009, criterion 1 (NFR-AUD-01): adding a contact writes a contact history row (user, time, new values) in the same
  // transaction as the insert. The actor is the signed-in user name; empty means "System".
  add(input: ContactInput, actor: string = ''): void {
    const s = splitName(input.name);
    const name = input.name.trim();
    const email = input.email.trim();
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare('INSERT INTO contact (name, email, first_name, last_name) VALUES (?, ?, ?, ?)')
        .run(name, email, s.firstName, s.lastName);
      this.writeContactHistory(name, email, 'Contact added', now, actor, 'Contact', '', `Name: ${name}; Email: ${email}`);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  // AB#ST-009, criterion 1 (NFR-AUD-01): editing a contact writes a contact history row with the user, time, changed fields and
  // their old and new values, in the same transaction as the update. Nothing is written when no value changed.
  update(id: number, input: ContactInput, actor: string = ''): boolean {
    const current = this.db.prepare('SELECT name, email FROM contact WHERE id = ?').get(id) as unknown as
      | { name: string; email: string }
      | undefined;
    if (current === undefined) return false;
    const s = splitName(input.name);
    const name = input.name.trim();
    const email = input.email.trim();
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      const result = this.db
        .prepare('UPDATE contact SET name = ?, email = ?, first_name = ?, last_name = ? WHERE id = ?')
        .run(name, email, s.firstName, s.lastName, id);
      const changed = Number(result.changes) > 0;
      const labels: [string, string, string][] = [
        ['Name', String(current.name), name],
        ['Email', String(current.email), email],
      ];
      const changes = labels.filter(([, o, n]) => o !== n);
      if (changed && changes.length > 0) {
        const text = `Contact edited: ${changes.map(([l, o, n]) => `${l} "${o}" -> "${n}"`).join('; ')}`;
        const oldText = changes.map(([l, o]) => `${l}: ${o}`).join('; ');
        const newText = changes.map(([l, , n]) => `${l}: ${n}`).join('; ');
        this.writeContactHistory(name, email, text, now, actor, changes.map(([l]) => l).join(', '), oldText, newText);
      }
      this.db.exec('COMMIT');
      return changed;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  // AB#ST-009, criterion 1: one contact history row with its user ("System" when empty), time, field and old/new values.
  protected writeContactHistory(
    name: string,
    email: string,
    event: string,
    createdAt: string,
    actor: string,
    field: string,
    oldValue: string,
    newValue: string
  ): void {
    this.db
      .prepare('INSERT INTO contact_history (name, email, event, created_at, user_name, field, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(name, email, event, createdAt, actor.trim() || 'System', field, oldValue, newValue);
  }
}
