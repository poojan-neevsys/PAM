import { NonCompetingContinuationRecord, PostAwardAmendmentRecord } from './grantModel';
import { SavedFilterStore } from './savedFilters';

// Post-award amendments and non-competing continuations.
export class ApplicationStore extends SavedFilterStore {
  // AB#ST-019, FR-GDP-08: stores one Post-Award Amendment of a grant (grant_paa). Values are bound parameters.
  addPostAwardAmendment(
    grantId: number,
    p: { applicationNumber: string; paaType: string; dateReceived: string; status: string; substatus: string }
  ): number {
    const result = this.db
      .prepare('INSERT INTO grant_paa (grant_id, application_number, paa_type, date_received, status, substatus) VALUES (?, ?, ?, ?, ?, ?)')
      .run(grantId, p.applicationNumber.trim(), p.paaType.trim(), p.dateReceived.trim(), p.status.trim(), p.substatus.trim());
    return Number(result.lastInsertRowid);
  }

  // AB#ST-019, FR-GDP-08, criterion 1: the Post-Award Amendments of a grant, with the active alerts of each application number.
  // Order and the open/completed choice are applied by the caller (postAwardAmendments.ts).
  listPostAwardAmendments(grantId: number): PostAwardAmendmentRecord[] {
    const rows = this.db
      .prepare('SELECT id, application_number AS applicationNumber, paa_type AS paaType, date_received AS dateReceived, status, substatus FROM grant_paa WHERE grant_id = ? ORDER BY id')
      .all(grantId) as unknown as Omit<PostAwardAmendmentRecord, 'alerts'>[];
    return rows.map((r) => {
      const applicationNumber = String(r.applicationNumber);
      // A PAA without an application number has no alerts of its own.
      const alerts = applicationNumber.trim() === '' ? [] : this.applicationAlerts(grantId, applicationNumber);
      return {
        id: Number(r.id),
        applicationNumber,
        paaType: String(r.paaType),
        dateReceived: String(r.dateReceived),
        status: String(r.status),
        substatus: String(r.substatus),
        alerts,
      };
    });
  }

  // AB#ST-020, FR-GDP-09: stores one Non-Competing Continuation of a grant (grant_ncc). Values are bound parameters.
  addNonCompetingContinuation(
    grantId: number,
    p: { applicationNumber: string; dateReceived: string; status: string; substatus: string }
  ): number {
    const result = this.db
      .prepare('INSERT INTO grant_ncc (grant_id, application_number, date_received, status, substatus) VALUES (?, ?, ?, ?, ?)')
      .run(grantId, p.applicationNumber.trim(), p.dateReceived.trim(), p.status.trim(), p.substatus.trim());
    return Number(result.lastInsertRowid);
  }

  // AB#ST-020, criterion 1 (FR-GDP-09): the Non-Competing Continuations of a grant, with the active alerts of each application
  // number. Order and the open/completed choice are applied by the caller (ncc.ts).
  listNonCompetingContinuations(grantId: number): NonCompetingContinuationRecord[] {
    const rows = this.db
      .prepare('SELECT id, application_number AS applicationNumber, date_received AS dateReceived, status, substatus FROM grant_ncc WHERE grant_id = ? ORDER BY id')
      .all(grantId) as unknown as Omit<NonCompetingContinuationRecord, 'alerts'>[];
    return rows.map((r) => {
      const applicationNumber = String(r.applicationNumber);
      // An NCC without an application number has no alerts of its own.
      const alerts = applicationNumber.trim() === '' ? [] : this.applicationAlerts(grantId, applicationNumber);
      return {
        id: Number(r.id),
        applicationNumber,
        dateReceived: String(r.dateReceived),
        status: String(r.status),
        substatus: String(r.substatus),
        alerts,
      };
    });
  }

  // AB#PAM-10, FR-FLT-01 (Amendment and NCC reports, AC2): the distinct PAA types, PAA statuses and NCC statuses stored on the
  // applications, the choices of their filter boxes. Read in SQL, so the boxes list their values even when the grid is empty.
  listPaaTypes(): string[] {
    return (this.db
      .prepare("SELECT DISTINCT TRIM(paa_type) AS v FROM grant_paa WHERE TRIM(paa_type) <> '' ORDER BY TRIM(paa_type)")
      .all() as unknown as { v: string }[]).map((r) => String(r.v));
  }

  listPaaStatuses(): string[] {
    return (this.db
      .prepare("SELECT DISTINCT TRIM(status) AS v FROM grant_paa WHERE TRIM(status) <> '' ORDER BY TRIM(status)")
      .all() as unknown as { v: string }[]).map((r) => String(r.v));
  }

  listNccStatuses(): string[] {
    return (this.db
      .prepare("SELECT DISTINCT TRIM(status) AS v FROM grant_ncc WHERE TRIM(status) <> '' ORDER BY TRIM(status)")
      .all() as unknown as { v: string }[]).map((r) => String(r.v));
  }
}
