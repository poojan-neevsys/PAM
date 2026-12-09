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

// Contacts are saved to the PAM database (sqlite) with parameterized queries.
export class ContactStore {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS contact (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL)'
    );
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
