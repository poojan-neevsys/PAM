import type { MpaIntakeMessage } from './mpaIntake';

// AB#PAM-10, criterion 1 (FR-MPA-01, PF-03): reads an .eml file (RFC 822 headers with MIME parts, attachments included) into the
// MpaIntakeMessage shape that processMpaIntakeMessage and processMpaDecisionEmail accept. Only what PAM uses is read: the From,
// To, Cc and Subject headers, the plain-text and HTML bodies, and every attachment (base64 in the result). Nothing is executed.

interface MimeEntity {
  headers: Map<string, string>;
  body: Buffer;
}

interface HeaderValue {
  value: string;
  params: Map<string, string>;
}

interface MimeLeaf {
  type: string;
  charset: string;
  filename: string;
  isAttachment: boolean;
  bytes: Buffer;
}

// Guards against a malformed message that nests multipart parts without end.
const MAX_MIME_DEPTH = 10;

// Decodes one quoted-printable text (latin1 characters, one per byte) to bytes.
function decodeQuotedPrintable(text: string): Buffer {
  const cleaned = text.replace(/=\r?\n/g, '');
  const out: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const hex = cleaned.slice(i + 1, i + 3);
    if (cleaned[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(hex)) {
      out.push(parseInt(hex, 16));
      i += 2;
    } else {
      out.push(cleaned.charCodeAt(i) & 0xff);
    }
  }
  return Buffer.from(out);
}

// Decodes bytes to text in the given charset; an unknown charset is read as UTF-8.
function decodeText(bytes: Buffer, charset: string): string {
  try {
    return new TextDecoder(charset || 'utf-8').decode(bytes);
  } catch {
    return bytes.toString('utf8');
  }
}

// RFC 2047 encoded words in a header value ("=?utf-8?B?...?=" or "=?utf-8?Q?...?="). The raw header is latin1 text, one character per
// byte, so it is turned back into bytes first.
function decodeHeaderValue(raw: string): string {
  const text = Buffer.from(raw, 'latin1').toString('utf8');
  return text.replace(/=\?([^?\s]+)\?([BbQq])\?([^?\s]*)\?=/g, (_whole, charset: string, enc: string, data: string) => {
    const bytes = enc.toUpperCase() === 'B' ? Buffer.from(data, 'base64') : decodeQuotedPrintable(data.replace(/_/g, ' '));
    return decodeText(bytes, charset.split('*')[0]);
  });
}

// Splits a header value into its main value and its parameters ("text/plain; charset=utf-8"). Parameter values are decoded here;
// RFC 2231 "name*=" values are already decoded to text.
function parseHeaderValue(raw: string | undefined): HeaderValue {
  const text = raw ?? '';
  const semi = text.indexOf(';');
  const value = (semi < 0 ? text : text.slice(0, semi)).trim().toLowerCase();
  const params = new Map<string, string>();
  const rest = semi < 0 ? '' : text.slice(semi);
  const pattern = /;\s*([^=;\s]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]*))/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(rest)) !== null) {
    const name = match[1].toLowerCase();
    let v = match[2] !== undefined ? match[2].replace(/\\(.)/g, '$1') : (match[3] ?? '').trim();
    if (name.endsWith('*')) {
      const rfc = /^([^']*)'[^']*'(.*)$/.exec(v);
      if (rfc) {
        try {
          v = decodeURIComponent(rfc[2]);
        } catch {
          // A value that is not valid percent-encoding is kept as it is.
        }
      }
      params.set(name.slice(0, -1), v);
    } else if (!params.has(name)) {
      params.set(name, decodeHeaderValue(v));
    }
  }
  return { value, params };
}

// Header names are lower-cased; the first occurrence of a header is kept. Folded lines (starting with a space or tab) are joined.
function parseHeaders(text: string): Map<string, string> {
  const lines: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (/^[ \t]/.test(line) && lines.length > 0) lines[lines.length - 1] += ` ${line.trim()}`;
    else if (line !== '') lines.push(line);
  }
  const headers = new Map<string, string>();
  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const name = line.slice(0, colon).trim().toLowerCase();
    if (!headers.has(name)) headers.set(name, line.slice(colon + 1).trim());
  }
  return headers;
}

// Splits raw bytes at the first blank line into headers and body. The latin1 text has one character per byte, so its indexes are
// byte offsets into the buffer.
function splitEntity(bytes: Buffer): MimeEntity {
  const text = bytes.toString('latin1');
  const match = /\r?\n\r?\n/.exec(text);
  const headerEnd = match ? match.index : text.length;
  const bodyStart = match ? match.index + match[0].length : text.length;
  return { headers: parseHeaders(text.slice(0, headerEnd)), body: bytes.subarray(bodyStart) };
}

// The parts of a multipart body, without their delimiter lines. Preamble and epilogue are ignored.
function splitMultipart(body: Buffer, boundary: string): Buffer[] {
  const text = body.toString('latin1');
  const delimiter = `--${boundary}`;
  const parts: Buffer[] = [];
  let cursor = text.indexOf(delimiter);
  while (cursor >= 0) {
    const afterDelimiter = cursor + delimiter.length;
    if (text.startsWith('--', afterDelimiter)) break;
    const lineEnd = text.indexOf('\n', afterDelimiter);
    if (lineEnd < 0) break;
    const start = lineEnd + 1;
    const nextDelimiter = text.indexOf(`\n${delimiter}`, start);
    let stop = nextDelimiter < 0 ? text.length : nextDelimiter;
    if (stop > start && text[stop - 1] === '\r') stop -= 1;
    parts.push(body.subarray(start, stop));
    if (nextDelimiter < 0) break;
    cursor = nextDelimiter + 1;
  }
  return parts;
}

// Undoes the Content-Transfer-Encoding of a part (base64 and quoted-printable; anything else is kept as it is).
function transferDecode(body: Buffer, encoding: string): Buffer {
  const text = body.toString('latin1');
  if (encoding === 'base64') return Buffer.from(text.replace(/[^A-Za-z0-9+/=]/g, ''), 'base64');
  if (encoding === 'quoted-printable') return decodeQuotedPrintable(text);
  return body;
}

// Walks the MIME tree and keeps every leaf part, in message order.
function collectLeaves(entity: MimeEntity, depth: number, out: MimeLeaf[]): void {
  const contentType = parseHeaderValue(entity.headers.get('content-type'));
  const type = contentType.value === '' ? 'text/plain' : contentType.value;
  if (type.startsWith('multipart/')) {
    const boundary = contentType.params.get('boundary');
    if (!boundary || depth >= MAX_MIME_DEPTH) return;
    for (const part of splitMultipart(entity.body, boundary)) {
      collectLeaves(splitEntity(part), depth + 1, out);
    }
    return;
  }
  const disposition = parseHeaderValue(entity.headers.get('content-disposition'));
  const filename = disposition.params.get('filename') ?? contentType.params.get('name') ?? '';
  const isText = type === 'text/plain' || type === 'text/html';
  const encoding = (entity.headers.get('content-transfer-encoding') ?? '').trim().toLowerCase();
  out.push({
    type,
    charset: contentType.params.get('charset') ?? 'utf-8',
    filename,
    isAttachment: disposition.value === 'attachment' || filename !== '' || !isText,
    bytes: transferDecode(entity.body, encoding),
  });
}

// Splits an address header into addresses; a comma inside quotes or angle brackets does not split.
function splitAddresses(value: string): string[] {
  return (value.match(/(?:"[^"]*"|<[^>]*>|[^,])+/g) ?? []).map((a) => a.trim()).filter((a) => a !== '');
}

// AB#PAM-10, criterion 1: parses the bytes of one .eml file. Attachments are returned base64-encoded, as the JSON messages are.
export function parseEml(bytes: Buffer): MpaIntakeMessage {
  const root = splitEntity(bytes);
  const leaves: MimeLeaf[] = [];
  collectLeaves(root, 0, leaves);
  const bodyOf = (type: string): string =>
    leaves
      .filter((l) => !l.isAttachment && l.type === type)
      .map((l) => decodeText(l.bytes, l.charset))
      .join('\n');
  const attachments = leaves
    .filter((l) => l.isAttachment)
    .map((l, i) => ({
      filename: l.filename !== '' ? l.filename : `attachment-${i + 1}`,
      contentType: l.type,
      contentBase64: l.bytes.toString('base64'),
    }));
  const header = (name: string): string => decodeHeaderValue(root.headers.get(name) ?? '');
  return {
    from: header('from'),
    to: splitAddresses(header('to')),
    cc: splitAddresses(header('cc')),
    subject: header('subject'),
    textBody: bodyOf('text/plain'),
    htmlBody: bodyOf('text/html'),
    attachments,
  };
}
