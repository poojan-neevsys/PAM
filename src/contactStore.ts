// Re-exports the data-area modules in src/stores/ under their original names; ContactStore is the last class of the
// src/stores/ chain (core -> ... -> grantRelationships), so existing imports and `new ContactStore(path)` keep working.
import { GrantRelationshipStore } from './stores/grantRelationships';

export { Contact, ContactInput, splitName, validateContact, ExistingContact, RecipientContactInput, EditContactInput, EditableContact, RECIPIENT_CONTACT_ROLES, EMAIL_PATTERN, formatPhone, validateRecipientContact, ContactType, ContactFilters, ContactRow, ContactStats, ByContactResult, ContactDetailAssignment, ContactDetail } from './stores/contactModel';
export { isActiveAssignment, AssignmentStatus, ASSIGNMENT_STATUS_COLORS, assignmentStatus, PRIMARY_ASSIGNMENT_ROLES, parseRoles, joinRoles, isPrimaryAssignment, GRANT_ROLES, GrantRole, grantRoleCode, Assignment, sortAssignments } from './stores/assignmentModel';
export { EmailTemplate, AdminEmailTemplate, GrantActivityEntry, GrantNoteRecord, SentEmailDetail, EVENT_RECORD_TYPES, EventRecordType, EventLogEntry, EVENT_TYPE_ADD_NOTE, EVENT_TYPE_SENT_EMAIL, EVENT_TYPE_EDIT_GMS, EVENT_TYPE_EDIT_GMO, EVENT_TYPE_UEI_DATA_PULLED, EVENT_TYPE_UEI_EXPIRATION_CHANGED, EVENT_TYPE_UEI_EXPIRED, EVENT_TYPE_INBOX_CREATED, EVENT_TYPE_INBOX_MODIFIED, grantRecordId, EXCLUDED_GRANT_EVENTS, EXCLUDED_RECIPIENT_EVENTS } from './stores/eventModel';
export { GrantContactRow, GrantRow, AssignedGrantRow, FilterValue, filterValues, GRANT_STATUS_OPTIONS, GRANT_STATUS_DEFAULTS, grantStatusValue, GridPage, PagedRows, GrantFilters, RecipientFilters, RecipientRow, RecipientContactSummary, RecipientGridGrant, RecipientGridGroup, GRANT_PROGRESS_DAYS, GrantProgressCounts, GrantStoredFinancials, FfrReportView, PostAwardAmendmentRecord, NonCompetingContinuationRecord, GroupRecordKind, GRANTS_SAVED_FILTER_GRID, GrantRelationshipRows } from './stores/grantModel';
export { PaymentRequestRow, PaymentQueueRow, PaymentRequestGrantLine, PaymentRequestEmail, PaymentRequestWorkflow, SentEmailAttachment, PaymentRequestEmailLog } from './stores/paymentModel';

// Contacts are saved to the PAM database (sqlite) with parameterized queries.
export class ContactStore extends GrantRelationshipStore {}
