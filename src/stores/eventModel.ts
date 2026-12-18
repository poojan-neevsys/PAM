
export interface EmailTemplate {
  id: number;
  name: string;
  subject: string;
  body: string;
}

// AB#ST-015 (FR-ADM-03): one email template as the Email templates admin screen shows it (its on/off state included).
export interface AdminEmailTemplate {
  id: number;
  name: string;
  alertType: string;
  subject: string;
  // The stored template text (read-only on this screen; shown so the administrator can view it).
  body: string;
  active: boolean;
}

// ST-027 / BR-EML-02: GMPA_EMAIL_TEMPLATE id of Custom Email.
export const CUSTOM_EMAIL_TEMPLATE_ID = 9;

// AB#ST-016, criterion 3: a grant history event with the id of its sent email (0 when none).
export interface GrantActivityEntry extends EventLogEntry {
  emailId: number;
}

// AB#PAM-10, criterion 1 (FR-GDP-02): one PAM note of a grant as stored (grant_note).
export interface GrantNoteRecord {
  id: number;
  tag: string;
  text: string;
  createdBy: string;
  createdAt: string;
}

// AB#ST-016, criterion 3: one sent email as shown by the "View Email" page.
export interface SentEmailDetail {
  id: number;
  senderName: string;
  senderEmail: string;
  toAddresses: string;
  ccAddresses: string;
  subject: string;
  body: string;
  templateType: string;
  sentAt: string;
}

// AB#ST-011, criterion 1 (FR-MGT-08, BR-MPA-12): 'grantProgram' is the record type of a grant program's event history
// (record id = the grant program name); the Payment Review Inbox changes are written there.
export const EVENT_RECORD_TYPES = ['grant', 'recipient', 'paymentRequest', 'grantProgram'] as const;

export type EventRecordType = (typeof EVENT_RECORD_TYPES)[number];

export interface EventLogEntry {
  recordType: EventRecordType;
  recordId: string;
  eventTypeId: number;
  eventType: string;
  user: string;
  // ST-012 AC5: name of the field a change is about (empty for events that change no field).
  field?: string;
  oldValue: string;
  newValue: string;
  comment: string;
  createdAt: string;
}

// Event type ids follow the GMPA_EVENT_TYPE order in FR-HIS-01 (Add/Edit/Delete Note = 1-3, Sent Email = 4).
export const EVENT_TYPE_ADD_NOTE = 1;

export const EVENT_TYPE_SENT_EMAIL = 4;

export const EVENT_TYPE_EDIT_GMS = 6;

export const EVENT_TYPE_EDIT_GMO = 7;

// AB#ST-027, criterion 1 (FR-REC-05): UEI events on a grant (shown in the Recipient History).
export const EVENT_TYPE_UEI_DATA_PULLED = 19;

export const EVENT_TYPE_UEI_EXPIRATION_CHANGED = 20;

export const EVENT_TYPE_UEI_EXPIRED = 22;

// AB#ST-011, criterion 1 (AC4): dedicated event type ids of the grant program event history (record type 'grantProgram').
// They are not part of GMPA_EVENT_TYPE (1-3 are the Add/Edit/Delete Note types), so inbox events are never read as notes.
export const EVENT_TYPE_INBOX_CREATED = 101;

export const EVENT_TYPE_INBOX_MODIFIED = 102;

// Grant records in the event log are keyed "g-<id>"; ids written as the bare number are still read.
export const grantRecordId = (id: number): string => `g-${id}`;

// ST-017 AC2: pam.history.excludedGrantEvents and pam.history.excludedRecipientEvents.
export const EXCLUDED_GRANT_EVENTS: readonly number[] = [1, 2, 3, 13];

export const EXCLUDED_RECIPIENT_EVENTS: readonly number[] = [1, 2, 3, 6, 7, 9];
