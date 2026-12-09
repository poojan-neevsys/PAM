import { DatabaseSync } from 'node:sqlite';

export interface Contact {
  id: number;
  name: string;
  email: string;
}

export interface ContactInput {
  name: string;
  email: string;
}

// Server-side validation; returns an error message or null.
export function validateContact(input: ContactInput): string | null {
  const name = input.name.trim();
  const email = input.email.trim();
  if (name.length === 0 || name.length > 200) return 'Enter a name of up to 200 characters.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export const GRANT_ROLES = ['GMS', 'GMO', 'PO', 'PAO', 'AO', 'PI/PD'] as const;
export type GrantRole = (typeof GRANT_ROLES)[number];

export interface Assignment {
  role: string;
  name: string;
  phone: string;
  email: string;
  startDate: string;
  endDate: string;
}

export interface GrantRow {
  id: number;
  fain: string;
  recipient: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  // Names per role, alphabetical.
  people: Record<GrantRole, string[]>;
}

export interface GrantFilters {
  region?: string;
  grantProgram?: string;
  programOffice?: string;
  gms?: string;
  gmo?: string;
  po?: string;
  pao?: string;
  ao?: string;
  pipd?: string;
}

export interface RecipientFilters {
  recipient?: string;
  region?: string;
  grantProgram?: string;
  programOffice?: string;
}

export interface RecipientRow {
  name: string;
  activeGrants: number;
  people: Record<GrantRole, string[]>;
  grants: GrantRow[];
}

export type ContactType = 'Grantor' | 'Recipient';
// Assumption: recipient-side roles; all other roles are grantor staff.
const RECIPIENT_ROLES: string[] = ['AO', 'PI/PD'];

export interface ContactFilters {
  portfolio?: string;
  region?: string;
  grantProgram?: string;
  programOffice?: string;
  contactType?: string;
  recipient?: string;
  organization?: string;
  source?: string;
}

export interface ContactRow {
  name: string;
  phone: string;
  email: string;
  jobTitle: string;
  contactType: ContactType;
  organization: string;
  source: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  recipient: string;
}

export interface ContactStats {
  totalGrantorContacts: number;
  totalRecipientContacts: number;
  averageContactsPerRecipient: number;
}

export interface ByContactResult {
  rows: ContactRow[];
  stats: ContactStats;
  sourceBreakdown: { source: string; count: number }[];
}

// ST-002 AC4: alphabetical within a role; AC3: ordered GMS, GMO, PO, PAO, AO, PI/PD.
export function sortAssignments(list: Assignment[]): Assignment[] {
  const rank = (r: string) => {
    const i = (GRANT_ROLES as readonly string[]).indexOf(r);
    return i < 0 ? GRANT_ROLES.length : i;
  };
  return [...list].sort(
    (a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name)
  );
}

// Contacts are saved to the PAM database (sqlite) with parameterized queries.
export class ContactStore {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS contact (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL)'
    );
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_record (id INTEGER PRIMARY KEY AUTOINCREMENT, fain TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'\', region TEXT NOT NULL DEFAULT \'\', grant_program TEXT NOT NULL DEFAULT \'\', program_office TEXT NOT NULL DEFAULT \'\')'
    );
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS grant_assignment (id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id INTEGER NOT NULL, role TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT \'\', email TEXT NOT NULL DEFAULT \'\', start_date TEXT NOT NULL DEFAULT \'\', end_date TEXT NOT NULL DEFAULT \'\')'
    );
    // ST-003: recipient column added for existing databases.
    const cols = this.db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[];
    if (!cols.some((c) => c.name === 'recipient')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN recipient TEXT NOT NULL DEFAULT ''");
    }
    // ST-004: source on assignments and portfolio on grants, added for existing databases.
    const acols = this.db.prepare('PRAGMA table_info(grant_assignment)').all() as unknown as { name: string }[];
    if (!acols.some((c) => c.name === 'source')) {
      this.db.exec("ALTER TABLE grant_assignment ADD COLUMN source TEXT NOT NULL DEFAULT 'PAM'");
    }
    const gcols = this.db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[];
    if (!gcols.some((c) => c.name === 'portfolio')) {
      this.db.exec("ALTER TABLE grant_record ADD COLUMN portfolio TEXT NOT NULL DEFAULT ''");
    }
  }

  // ST-004 AC1-AC3: By Contact rows (toggle + filters) and right-rail statistics.
  listContacts(
    filters: ContactFilters = {},
    scope: 'active' | 'all' = 'active',
    today: string = new Date().toISOString().slice(0, 10)
  ): ByContactResult {
    const raw = this.db
      .prepare(
        `SELECT a.name AS name, a.phone AS phone, a.email AS email, a.role AS jobTitle, a.source AS source,
                a.end_date AS endDate, a.start_date AS startDate, g.recipient AS recipient, g.program_office AS programOffice,
                g.portfolio AS portfolio, g.region AS region, g.grant_program AS grantProgram
         FROM grant_assignment a JOIN grant_record g ON g.id = a.grant_id
         ORDER BY a.name, a.id`
      )
      .all() as unknown as (Omit<ContactRow, 'contactType' | 'organization'> & { endDate: string; startDate: string })[];
    const has = (v: string, f?: string) => !f || v.toLowerCase().includes(f.trim().toLowerCase());
    const seen = new Set<string>();
    const rows: ContactRow[] = [];
    for (const r of raw) {
      // Active: started (no start date or not after today) and not ended.
      if (scope === 'active' && ((r.endDate !== '' && r.endDate < today) || (r.startDate !== '' && r.startDate > today))) {
        continue;
      }
      const contactType: ContactType = RECIPIENT_ROLES.includes(r.jobTitle) ? 'Recipient' : 'Grantor';
      const organization = contactType === 'Recipient' ? r.recipient : r.programOffice;
      const key = [r.email === '' ? r.name : r.email, r.jobTitle, organization, r.source].join('|');
      if (seen.has(key)) continue;
      if (
        !(
          has(r.portfolio, filters.portfolio) &&
          has(r.region, filters.region) &&
          has(r.grantProgram, filters.grantProgram) &&
          has(r.programOffice, filters.programOffice) &&
          (!filters.contactType || filters.contactType === contactType) &&
          has(r.recipient, filters.recipient) &&
          has(organization, filters.organization) &&
          has(r.source, filters.source)
        )
      ) {
        continue;
      }
      seen.add(key);
      rows.push({
        name: r.name,
        phone: r.phone,
        email: r.email,
        jobTitle: r.jobTitle,
        contactType,
        organization,
        source: r.source,
        portfolio: r.portfolio,
        region: r.region,
        grantProgram: r.grantProgram,
        programOffice: r.programOffice,
        recipient: r.recipient,
      });
    }
    const grantorContacts = rows.filter((c) => c.contactType === 'Grantor').length;
    const recipientRows = rows.filter((c) => c.contactType === 'Recipient');
    const recipients = new Set(recipientRows.map((c) => c.organization));
    const bySource = new Map<string, number>();
    for (const c of rows) bySource.set(c.source, (bySource.get(c.source) ?? 0) + 1);
    return {
      rows,
      stats: {
        totalGrantorContacts: grantorContacts,
        totalRecipientContacts: recipientRows.length,
        averageContactsPerRecipient:
          recipients.size === 0 ? 0 : Math.round((recipientRows.length / recipients.size) * 100) / 100,
      },
      sourceBreakdown: [...bySource.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([source, count]) => ({ source, count })),
    };
  }

  // ST-003 AC2: only recipients with at least one grant that is not CLOSED.
  listRecipients(filters: RecipientFilters = {}): RecipientRow[] {
    const grants = this.listGrants({
      region: filters.region,
      grantProgram: filters.grantProgram,
      programOffice: filters.programOffice,
    });
    const has = (v: string, f?: string) => !f || v.toLowerCase().includes(f.trim().toLowerCase());
    const byName = new Map<string, GrantRow[]>();
    for (const g of grants) {
      if (!has(g.recipient, filters.recipient)) continue;
      const list = byName.get(g.recipient) ?? [];
      list.push(g);
      byName.set(g.recipient, list);
    }
    return [...byName.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, gs]) => {
        const people = { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] } as Record<GrantRole, string[]>;
        for (const r of GRANT_ROLES) {
          // ST-003 AC3: unique names, alphabetical.
          people[r] = [...new Set(gs.flatMap((g) => g.people[r]))].sort((x, y) => x.localeCompare(y));
        }
        return { name, activeGrants: gs.length, people, grants: gs };
      });
  }

  // ST-003 AC5: assignments for every active grant of a recipient, grouped by FAIN.
  listRecipientAssignments(recipient: string): { fain: string; assignments: Assignment[] }[] {
    return this.listGrants()
      .filter((g) => g.recipient === recipient)
      .map((g) => ({ fain: g.fain, assignments: this.listAssignments(g.id) }));
  }

  // ST-002 AC1/AC2: By Grant rows, excluding CLOSED grants, with filters.
  listGrants(filters: GrantFilters = {}): GrantRow[] {
    const grants = this.db
      .prepare(
        "SELECT id, fain, recipient, region, grant_program AS grantProgram, program_office AS programOffice FROM grant_record WHERE UPPER(TRIM(status)) <> 'CLOSED' ORDER BY fain, id"
      )
      .all() as unknown as Omit<GrantRow, 'people'>[];
    const assignments = this.db
      .prepare('SELECT grant_id AS grantId, role, name FROM grant_assignment ORDER BY name')
      .all() as unknown as { grantId: number; role: string; name: string }[];
    const has = (v: string, f?: string) => !f || v.toLowerCase().includes(f.trim().toLowerCase());
    const rows: GrantRow[] = grants.map((g) => {
      const people = { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] } as Record<GrantRole, string[]>;
      for (const a of assignments) {
        if (a.grantId === g.id && a.role in people) people[a.role as GrantRole].push(a.name);
      }
      for (const r of GRANT_ROLES) people[r].sort((x, y) => x.localeCompare(y));
      return { ...g, people };
    });
    const roleFilters: [GrantRole, string | undefined][] = [
      ['GMS', filters.gms],
      ['GMO', filters.gmo],
      ['PO', filters.po],
      ['PAO', filters.pao],
      ['AO', filters.ao],
      ['PI/PD', filters.pipd],
    ];
    return rows.filter(
      (g) =>
        has(g.region, filters.region) &&
        has(g.grantProgram, filters.grantProgram) &&
        has(g.programOffice, filters.programOffice) &&
        roleFilters.every(([r, f]) => !f || g.people[r].some((n) => has(n, f)))
    );
  }

  getGrant(id: number): GrantRow | undefined {
    return this.listGrants().find((g) => g.id === id);
  }

  listAssignments(grantId: number): Assignment[] {
    const rows = this.db
      .prepare(
        'SELECT role, name, phone, email, start_date AS startDate, end_date AS endDate FROM grant_assignment WHERE grant_id = ?'
      )
      .all(grantId) as unknown as Assignment[];
    return sortAssignments(rows);
  }

  list(): Contact[] {
    return this.db.prepare('SELECT id, name, email FROM contact ORDER BY name, id').all() as Contact[];
  }

  add(input: ContactInput): void {
    this.db
      .prepare('INSERT INTO contact (name, email) VALUES (?, ?)')
      .run(input.name.trim(), input.email.trim());
  }

  update(id: number, input: ContactInput): boolean {
    const result = this.db
      .prepare('UPDATE contact SET name = ?, email = ? WHERE id = ?')
      .run(input.name.trim(), input.email.trim(), id);
    return Number(result.changes) > 0;
  }
}
