import type { FilterValue } from './grantModel';
import { AssignmentStatus, GRANTOR_ASSIGNMENT_ROLES, grantRoleCode } from './assignmentModel';

export interface Contact {
  id: number;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface ContactInput {
  name: string;
  email: string;
}

// Combined name -> first word is the first name, the rest is the last name.
export function splitName(full: string): { firstName: string; lastName: string } {
  const t = full.trim();
  const i = t.search(/\s/);
  if (i < 0) return { firstName: t, lastName: '' };
  return { firstName: t.slice(0, i), lastName: t.slice(i).trim().replace(/\s+/g, ' ') };
}

// AB#PAM-16, criterion 1: a stored name that is a system id ("###pam###<id>" or "pam-<id>") is never shown as a name.
const SYSTEM_ID_NAME = /^(?:###pam###|pam-)[0-9a-z]/i;
export function isSystemIdName(name: string): boolean {
  return SYSTEM_ID_NAME.test((name ?? '').trim());
}

// AB#PAM-16, criterion 1 (display) and criterion 2: the name to show; a system-id name shows the email instead (empty when none).
export function displayContactName(name: string, email: string): string {
  if (!isSystemIdName(name)) return name;
  return (email ?? '').trim();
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

export interface ExistingContact {
  name: string;
  email: string;
  phone: string;
  source: string;
}

export interface RecipientContactInput {
  name: string;
  organization: string;
  jobTitle: string;
  department: string;
  email: string;
  phone: string;
  roles: string[];
  portalAccess: boolean;
  comment: string;
}

export interface EditContactInput {
  name: string;
  phone: string;
  jobTitle: string;
  department: string;
  portalAccess: boolean;
  comment: string;
  // Recipient roles (RECIPIENT_CONTACT_ROLES); when omitted, roles are left unchanged.
  roles?: string[];
  // Organization (recipient name or UEI); when omitted it is left unchanged.
  organization?: string;
}

export interface EditableContact extends EditContactInput {
  organization: string;
  pamCreated: boolean;
  email: string;
  roles: string[];
}

// AB#R-84, criterion 5: the roles offered on Add Contact and Edit. AO and PI/PD are no longer offered.
export const RECIPIENT_CONTACT_ROLES = [
  'Data Team Member',
  'Finance Team Member',
  'Program Team Member',
  'Support Team Member',
] as const;

// AB#R-84, criterion 5: a contact that already has one of these roles keeps it; it is not offered.
export const RETIRED_RECIPIENT_CONTACT_ROLES = ['AO', 'PI/PD'] as const;

export const EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// ST-037 AC7: 10 digits with an optional extension; returns "(123) 111-2222 EXT. 1234", or null when invalid.
export function formatPhone(raw: string): string | null {
  if (raw.length > 50) return null;
  const m = /^\(?(\d{3})\)?[\s.-]*(\d{3})[\s.-]*(\d{4})(?:\s*(?:ext\.?|x)\s*(\d+))?$/i.exec(raw.trim());
  if (!m) return null;
  return `(${m[1]}) ${m[2]}-${m[3]}${m[4] ? ` EXT. ${m[4]}` : ''}`;
}

// ST-007 AC5: server-side validation; returns messages keyed by field.
export function validateRecipientContact(i: RecipientContactInput): Record<string, string> {
  const e: Record<string, string> = {};
  const name = i.name.trim();
  // Email is checked as submitted (no trimming) so surrounding whitespace is rejected.
  const email = i.email;
  // ST-037 VAL-15 (AC1, AC2): required; letters, spaces, hyphen, apostrophe, period.
  // AB#R-84, criterion 6: Full Name allows 255 characters.
  if (name === '') e.name = 'A value is required';
  else if (name.length > 255 || !/^[\p{L} '.-]+$/u.test(name)) e.name = 'Enter a valid name';
  // ST-037 VAL-16 (AC3)
  if (i.organization.trim() === '') e.organization = 'A value is required';
  else if (i.organization.trim().length > 200) e.organization = 'Enter an organization of up to 200 characters.';
  // ST-037 VAL-17 (AC4, AC5)
  if (email.trim() === '') e.email = 'A value is required';
  else if (email.length > 255 || !EMAIL_PATTERN.test(email)) e.email = 'Email must be a valid email address';
  // ST-037 VAL-18 (AC7): optional.
  if (i.phone.trim() !== '' && formatPhone(i.phone) === null) e.phone = 'Enter a valid phone number';
  // AB#R-84, criterion 6: Job Title allows 255 characters.
  if (i.jobTitle.trim().length > 255) e.jobTitle = 'Enter a job title of up to 255 characters.';
  if (i.department.trim().length > 200) e.department = 'Enter a department of up to 200 characters.';
  if (i.comment.trim().length > 2000) e.comment = 'Enter a comment of up to 2000 characters.';
  // Roles are optional; only offered values (plus the retired roles a contact already holds) are accepted.
  const known = [...RECIPIENT_CONTACT_ROLES, ...RETIRED_RECIPIENT_CONTACT_ROLES] as readonly string[];
  if (!i.roles.every((r) => known.includes(r))) {
    e.roles = 'Choose valid roles.';
  }
  return e;
}

export type ContactType = 'Grantor' | 'Recipient';

// The contact type of a role, for contacts without a stored type: GMS, GMO, PO and PAO are grantor staff, every other role is a
// recipient contact.
export function contactTypeOfRole(role: string): ContactType {
  return GRANTOR_ASSIGNMENT_ROLES.includes(grantRoleCode(role)) ? 'Grantor' : 'Recipient';
}

// Each filter is a list of picked values (any of them matches) or one text (part of the value matches), see filterMatches.
export interface ContactFilters {
  portfolio?: FilterValue;
  region?: FilterValue;
  grantProgram?: FilterValue;
  programOffice?: FilterValue;
  contactType?: FilterValue;
  recipient?: FilterValue;
  organization?: FilterValue;
  source?: FilterValue;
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
  // A contact record is Active or Inactive; a person who is only on assignments has the status of those.
  status: AssignmentStatus | 'Inactive';
  statusColor: string;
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
  // The choices of the Source and Organization filters.
  choices?: { source: string[]; organization: string[] };
}

export interface ContactDetailAssignment {
  role: string;
  fain: string;
  projectPeriod: string;
  pmsStatus: string;
  startDate: string;
  endDate: string;
  status: string;
  statusColor: string;
  source: string;
}

export interface ContactDetail {
  name: string;
  email: string;
  phone: string;
  jobTitle: string;
  // AB#PAM-14, G-CDP-03: the stored comment of the contact (empty when none is recorded).
  comment: string;
  recipients: string[];
  departments: string[];
  sources: string[];
  lastUpdated: string;
  assignments: ContactDetailAssignment[];
  // AB#R-59, criterion 3: the source of each association (Grant Associations Source column).
  grantAssociations: { fain: string; role: string; projectPeriod: string; pmsStatus: string; source: string }[];
}
