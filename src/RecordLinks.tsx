// AB#ST-003 (FR-GEN-03, FR-GEN-09): links to record pages. A link between PAM pages has no target, so it opens in the
// same browser tab (criterion 3). Links to outside systems open in a new tab (criterion 4, see Quick Links in Home.tsx).
// Email addresses use EmailLink (criterion 5).

// Grant Detail by the grant's id (the By Grant view with the grant selected).
export const grantDetailHref = (id: number): string => `/grants/${id}`;

// Grant Detail for a FAIN when the grant id is not at hand; the server looks the grant up (/grant-detail).
export const grantDetailByFainHref = (fain: string): string => `/grant-detail?fain=${encodeURIComponent(fain)}`;

// Recipient Detail by the recipient name (criterion 6).
export const recipientDetailHref = (name: string): string => `/recipient-detail?name=${encodeURIComponent(name)}`;

// Payment Request Detail by its numeric id (the path also accepts the Request ID).
export const paymentRequestDetailHref = (id: number): string => `/payment-requests/${id}`;

// FR-GEN-09: Grant Program, Program Office and Portfolio values open their record (management) pages.
// AB#ST-003, criterion 2: the record page is for the clicked value, so the value travels in ?value=.
export const GRANT_PROGRAM_PAGE = '/grant-programs';
export const PROGRAM_OFFICE_PAGE = '/program-offices';
export const PORTFOLIO_PAGE = '/portfolios';
export const grantProgramHref = (value: string): string => `${GRANT_PROGRAM_PAGE}?value=${encodeURIComponent(value)}`;
export const programOfficeHref = (value: string): string => `${PROGRAM_OFFICE_PAGE}?value=${encodeURIComponent(value)}`;
export const portfolioHref = (value: string): string => `${PORTFOLIO_PAGE}?value=${encodeURIComponent(value)}`;

// Shows a value as a link to its record page; an empty value shows nothing.
export function ValueLink({ href, value }: { href: string; value: string }) {
  if (value.trim() === '') return null;
  return <a href={href}>{value}</a>;
}

// AB#ST-003, criterion 1: a FAIN opens Grant Detail (the grant is found by its FAIN on the server).
export function FainLink({ fain }: { fain: string }) {
  return <ValueLink href={grantDetailByFainHref(fain)} value={fain} />;
}

// AB#ST-003, criterion 6: each recipient name in a list opens its Recipient Detail.
export function RecipientLinks({ names }: { names: string[] }) {
  return (
    <>
      {names.map((n, i) => (
        <span key={`${i}-${n}`}>
          {i > 0 ? ', ' : ''}
          <ValueLink href={recipientDetailHref(n)} value={n} />
        </span>
      ))}
    </>
  );
}

// Roles of recipient-side contacts; other roles are grantor staff (the same split as By Contact).
const RECIPIENT_SIDE_ROLES: readonly string[] = ['AO', 'PI/PD'];

// AB#ST-003, criterion 1: a contact name opens Contact Detail; grantor contacts carry type=grantor.
export function ContactLink({ name, email, role }: { name: string; email: string; role: string }) {
  if (name.trim() === '') return null;
  const grantor = !RECIPIENT_SIDE_ROLES.includes(role);
  const href = `/contact-detail?name=${encodeURIComponent(name)}&email=${encodeURIComponent(email)}${grantor ? '&type=grantor' : ''}`;
  return <a href={href}>{name}</a>;
}
