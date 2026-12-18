import { EVENT_TYPE_UEI_DATA_PULLED, EVENT_TYPE_UEI_EXPIRATION_CHANGED, EVENT_TYPE_UEI_EXPIRED, grantRecordId } from './eventModel';
import { Sf425Store } from './sf425';

// Grant UEI values and their change history.
export class UeiStore extends Sf425Store {
  // ST-026: recipient UEI of a grant (empty when unknown).
  getGrantUei(grantId: number): string {
    const row = this.db.prepare('SELECT uei FROM grant_record WHERE id = ?').get(grantId) as unknown as { uei: string } | undefined;
    return row?.uei ?? '';
  }

  // ST-026 AC1: UEI registration expiration date (yyyy-mm-dd, empty when unknown).
  getGrantUeiExpiration(grantId: number): string {
    const row = this.db.prepare('SELECT uei_expiration_date AS d FROM grant_record WHERE id = ?').get(grantId) as unknown as { d: string } | undefined;
    return row?.d ?? '';
  }

  // ST-026 data ingestion: write paths for the values behind the ###...### placeholders.
  // The upstream sources (SAM.gov UEI, document budgets, SF-425 reports) call these; all use parameterized queries.
  setGrantUei(grantId: number, uei: string, expirationDate: string): boolean {
    const exp = expirationDate.trim();
    if (exp !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(exp)) throw new Error('Invalid expiration date.');
    const current = this.db.prepare('SELECT uei, uei_expiration_date AS exp FROM grant_record WHERE id = ?')
      .get(grantId) as unknown as { uei: string; exp: string } | undefined;
    if (current === undefined) return false;
    const next = { uei: uei.trim(), exp };
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      // AB#ST-007, criterion 2: a change to the grant record stamps its Last Updated time.
      const changed = Number(this.db.prepare('UPDATE grant_record SET uei = ?, uei_expiration_date = ?, updated_at = ? WHERE id = ?')
        .run(next.uei, exp, now, grantId).changes) > 0;
      // AB#ST-027, criterion 1 (FR-REC-05): the UEI events of the grant are written with the change.
      if (changed) {
        this.recordUeiChanges(grantId, { uei: String(current.uei ?? ''), exp: String(current.exp ?? '') }, next, now.slice(0, 10));
        // AB#PAM-11, criterion 2: a new UEI becomes the grant's current UEI in its UEI history (grant_uei).
        if (next.uei !== String(current.uei ?? '').trim()) this.setCurrentGrantUei(grantId, next.uei, now.slice(0, 10));
      }
      this.db.exec('COMMIT');
      return changed;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  // AB#PAM-11, criterion 2 (FR-REC-03): makes uei the current UEI of the grant in grant_uei. Each period a UEI is current is its
  // own row with the day it became current as its start date: a change adds a new row (the earlier rows are kept as history, and
  // a UEI used again later gets a new row with its new start date). Nothing changes when uei is already current. An empty UEI
  // leaves no current UEI. Parameterized.
  protected setCurrentGrantUei(grantId: number, uei: string, today: string): void {
    const current = this.db
      .prepare('SELECT uei FROM grant_uei WHERE grant_id = ? AND is_current = 1 ORDER BY id DESC LIMIT 1')
      .get(grantId) as unknown as { uei: string } | undefined;
    if (current !== undefined && String(current.uei ?? '').trim() === uei) return;
    this.db.prepare('UPDATE grant_uei SET is_current = 0 WHERE grant_id = ? AND is_current = 1').run(grantId);
    if (uei === '') return;
    this.db.prepare('INSERT INTO grant_uei (grant_id, uei, start_date, is_current) VALUES (?, ?, ?, 1)').run(grantId, uei, today);
  }

  // AB#PAM-11, criterion 2: the UEI history of a grant, the current UEI first, then the most recent start date first.
  listGrantUeis(grantId: number): { uei: string; startDate: string; isCurrent: boolean }[] {
    return (this.db
      .prepare(
        `SELECT uei, start_date AS startDate, is_current AS isCurrent FROM grant_uei WHERE grant_id = ?
         ORDER BY is_current DESC, start_date DESC, id DESC`
      )
      .all(grantId) as unknown as { uei: string; startDate: string; isCurrent: number }[])
      .map((r) => ({ uei: String(r.uei), startDate: String(r.startDate ?? ''), isCurrent: Number(r.isCurrent) === 1 }));
  }

  // AB#ST-027, criterion 1 (FR-REC-05): writes the UEI events for a change of the stored UEI data of a grant:
  // UEI Data Pulled (the UEI or its expiration date changed), UEI Expiration Changed (the expiration date changed) and
  // UEI Expired (the expiration date is now before today and was not before). Nothing is written when nothing changed.
  protected recordUeiChanges(
    grantId: number,
    before: { uei: string; exp: string },
    after: { uei: string; exp: string },
    today: string
  ): void {
    const recordId = grantRecordId(grantId);
    if (after.uei === before.uei && after.exp === before.exp) return;
    this.recordEvent({ recordType: 'grant', recordId, eventTypeId: EVENT_TYPE_UEI_DATA_PULLED, eventType: 'UEI Data Pulled',
      field: 'UEI', oldValue: before.uei, newValue: after.uei });
    if (after.exp !== before.exp) {
      this.recordEvent({ recordType: 'grant', recordId, eventTypeId: EVENT_TYPE_UEI_EXPIRATION_CHANGED, eventType: 'UEI Expiration Changed',
        field: 'UEI Expiration Date', oldValue: before.exp, newValue: after.exp });
    }
    const expiredNow = after.exp !== '' && after.exp < today;
    const expiredBefore = before.exp !== '' && before.exp < today;
    if (expiredNow && !expiredBefore) {
      this.recordEvent({ recordType: 'grant', recordId, eventTypeId: EVENT_TYPE_UEI_EXPIRED, eventType: 'UEI Expired',
        field: 'UEI Expiration Date', oldValue: before.exp, newValue: after.exp });
    }
  }
}
