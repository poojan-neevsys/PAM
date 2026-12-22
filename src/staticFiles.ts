import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { PAM_CSS } from './layout';

// The files every page loads without a sign-in: the shared stylesheet and the Open Sans font files (Appian's font). The fonts
// come from the installed npm package @fontsource/open-sans, so no page asks an outside server for them.
const FONT_DIR = path.dirname(require.resolve('@fontsource/open-sans/400.css'));
const FONT_FACES = ['400', '600', '700', '400-italic', '600-italic', '700-italic'];
const fontCss = FONT_FACES.map((face) => fs.readFileSync(path.join(FONT_DIR, `${face}.css`), 'utf8'))
  .join('\n')
  .replace(/\.\/files\//g, '/fonts/');
const STYLESHEET = `${fontCss}\n${PAM_CSS}`;
const FONT_FILES = new Set(fs.readdirSync(path.join(FONT_DIR, 'files')));

// Answers a request for one of those files; false when the request is for something else.
export function sendStaticFile(req: http.IncomingMessage, res: http.ServerResponse, pathname: string): boolean {
  if (req.method !== 'GET') return false;
  if (pathname === '/pam.css') {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
    res.end(STYLESHEET);
    return true;
  }
  const font = pathname.startsWith('/fonts/') ? pathname.slice('/fonts/'.length) : '';
  if (!FONT_FILES.has(font)) return false;
  res.writeHead(200, { 'Content-Type': font.endsWith('.woff2') ? 'font/woff2' : 'font/woff', 'Cache-Control': 'public, max-age=86400' });
  res.end(fs.readFileSync(path.join(FONT_DIR, 'files', font)));
  return true;
}
