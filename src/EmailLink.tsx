import type { CSSProperties } from 'react';

// ST-003 AC5 (FR-GEN-03): an email address opens the user's mail program with the address in To.
// The address is rendered as text (React escapes it); only the mailto target is URL-encoded.
// An empty value renders nothing, so callers can show their own placeholder.
// AB#PAM-14, U-09.4 G-CON-28: an optional style (the Assignments panel's dotted-underline link).
export function EmailLink({ address, style }: { address: string; style?: CSSProperties }) {
  const v = address.trim();
  if (v === '') return null;
  return <a href={`mailto:${encodeURIComponent(v)}`} style={style}>{v}</a>;
}

// AB#ST-003, criterion 5: a list of addresses (separated by ";" or ",") with a mailto link for each.
// An empty list shows the fallback text.
export function EmailLinks({ value, fallback = '' }: { value: string; fallback?: string }) {
  const list = value.split(/[;,]/).map((a) => a.trim()).filter((a) => a !== '');
  if (list.length === 0) return <>{fallback}</>;
  return (
    <>
      {list.map((a, i) => (
        <span key={`${i}-${a}`}>
          {i > 0 ? '; ' : ''}
          <EmailLink address={a} />
        </span>
      ))}
    </>
  );
}
