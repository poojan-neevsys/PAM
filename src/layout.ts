// Shared page shell (top bar + sidebar) and the one stylesheet used by every page.

const NAV: { href: string; label: string }[] = [
  { href: '/', label: 'Contacts' },
  { href: '/grants', label: 'By Grant' },
  { href: '/recipients', label: 'By Recipient' },
  { href: '/contacts-by-contact', label: 'By Contact' },
];

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// `current` is the sidebar path to highlight; the title is escaped.
export function htmlPage(title: string, body: string, current: string, extraBody = ''): string {
  const links = NAV.map(
    (n) =>
      `<a href="${n.href}"${n.href === current ? ' aria-current="page" class="active"' : ''}>${n.label}</a>`
  ).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><link rel="stylesheet" href="/pam.css"></head><body><header class="topbar"><a class="brand" href="/">PAM</a></header><div class="shell"><nav class="sidebar" aria-label="Main">${links}</nav><div class="content">${body}</div></div>${extraBody}</body></html>`;
}

// Home dashboard shell: top navigation bar only (no sidebar).
const HOME_NAV: { href: string; label: string }[] = [
  { href: '/home', label: 'Home' },
  { href: '/grants', label: 'Grants' },
  { href: '/recipients', label: 'Recipients' },
  { href: '/', label: 'Contacts' },
  { href: '/home', label: 'Reports' },
];

export function homeShell(title: string, body: string, extraBody = ''): string {
  const links = HOME_NAV.map(
    (n) => `<a href="${n.href}"${n.href === '/home' ? ' aria-current="page" class="active"' : ''}>${n.label}</a>`
  ).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><link rel="stylesheet" href="/pam.css"></head><body><header class="topbar"><a class="brand" href="/">PAM</a><nav class="topnav" aria-label="Main">${links}</nav></header><div class="content">${body}</div>${extraBody}</body></html>`;
}

// Contacts shell (matches 12_Contacts_By_Recipient.png): dark top navigation bar, no sidebar.
const CONTACTS_NAV: { href: string; label: string }[] = [
  { href: '/home', label: 'Home' },
  { href: '/grants', label: 'Grants' },
  { href: '/recipients', label: 'Recipients' },
  { href: '/', label: 'Contacts' },
  { href: '/home', label: 'Reports' },
];

export function contactsShell(title: string, body: string, extraBody = ''): string {
  const links = CONTACTS_NAV.map(
    (n) => `<a href="${n.href}"${n.label === 'Contacts' ? ' aria-current="page" class="active"' : ''}>${n.label}</a>`
  ).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><link rel="stylesheet" href="/pam.css"></head><body class="contacts-shell"><header class="topbar"><a class="brand" href="/">PAM</a><nav class="topnav" aria-label="Main">${links}</nav><span class="avatar" aria-hidden="true">AG</span></header><div class="content">${body}</div>${extraBody}</body></html>`;
}

export const PAM_CSS = `
.topnav{display:flex;gap:var(--s2);margin-left:var(--s3)}
.topnav a{color:#fff;text-decoration:none;padding:var(--s1)}
.topnav a.active{font-weight:700;border-bottom:2px solid #fff}
.home-cols{display:flex;gap:var(--s3);align-items:flex-start}
.home-left{flex:3;min-width:0}
.home-right{flex:1;min-width:220px}
.card{border:1px solid var(--border);border-radius:8px;padding:var(--s2);margin-bottom:var(--s2)}
.badge{display:inline-block;background:var(--danger);color:#fff;border-radius:8px;padding:0 var(--s1);margin-right:4px;font-size:12px}
.home-left section{background:#fff;border:1px solid var(--border);border-radius:8px;padding:var(--s2);margin-bottom:var(--s2)}
.home-left section h2{font-size:18px;color:var(--primary)}
.home-right .card{background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.home-right .card h2{font-size:16px;color:var(--primary);border-bottom:1px solid var(--border);padding-bottom:var(--s1)}
.home-right .card ul{list-style:none;padding-left:0;margin:0}
.home-right .card li{padding:4px 0}
.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
thead th a{color:inherit}
:root{--primary:#005FAA;--success:#82C272;--muted:#9D9D9D;--bg:#F5F7FA;--s1:8px;--s2:16px;--s3:24px;--s4:32px;--danger:#C62828;--text:#1F2933;--border:#DDE3EA}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.5}
a{color:var(--primary)}
.topbar{position:sticky;top:0;z-index:5;height:56px;display:flex;align-items:center;padding:0 var(--s3);background:var(--primary);color:#fff}
.topbar .brand{color:#fff;font-weight:700;font-size:20px;text-decoration:none;letter-spacing:1px}
.shell{display:flex;min-height:calc(100vh - 56px)}
.sidebar{width:208px;flex:none;background:#fff;border-right:1px solid var(--border);padding:var(--s2) var(--s1);display:flex;flex-direction:column;gap:var(--s1)}
.sidebar a{display:block;padding:var(--s1) var(--s2);border-radius:8px;color:var(--text);text-decoration:none}
.sidebar a:hover{background:var(--bg)}
.sidebar a.active{background:var(--primary);color:#fff;font-weight:600}
.content{flex:1;min-width:0;padding:var(--s3)}
main{background:#fff;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.12);padding:var(--s3);margin-bottom:var(--s3)}
h1{margin:0 0 var(--s2);font-size:24px}
h2{font-size:20px;margin:0 0 var(--s2)}
h3{font-size:16px;margin:var(--s2) 0 var(--s1)}
table{width:100%;border-collapse:collapse;margin:var(--s2) 0}
caption{text-align:left;color:var(--muted);padding-bottom:var(--s1)}
th,td{padding:var(--s1) var(--s2);text-align:left;border-bottom:1px solid var(--border)}
thead th{background:var(--primary);color:#fff;font-weight:600}
thead th.sortable{padding:0}
thead th.sortable:hover{background:#004a85}
thead th.sortable button.sort-button{width:100%;text-align:left;border:0;border-radius:0;background:transparent;color:inherit;cursor:pointer;padding:var(--s1) var(--s2)}
thead th.sortable button.sort-button:hover{filter:none;background:#004a85}
tbody tr:nth-child(even){background:#F5F7FA}
tbody tr:hover{background:#E3EEF8}
tbody tr[aria-selected="true"]{outline:2px solid var(--primary);outline-offset:-2px}
tbody th[scope=row]{font-weight:600}
.table-scroll{overflow-x:auto;max-width:100%}
.contacts-table td:first-child input[type=radio]{margin:0}
input,select,textarea{font:inherit;padding:var(--s1);border:1px solid var(--muted);border-radius:8px;background:#fff;color:var(--text)}
input:focus,select:focus,textarea:focus,button:focus-visible,a:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
input[type=radio],input[type=checkbox]{padding:0;accent-color:var(--primary)}
label{font-weight:600}
form[aria-label=Filters]{display:flex;flex-flow:row wrap;align-items:flex-end;gap:var(--s2);margin-bottom:var(--s2)}
form[aria-label=Filters] p{margin:0;display:flex;flex-direction:column;gap:var(--s1)}
form[aria-label=Filters] input,form[aria-label=Filters] select{min-width:140px}
form:not([aria-label=Filters]) p{display:flex;flex-direction:column;gap:var(--s1);margin:0 0 var(--s2)}
form:not([aria-label=Filters]) p input,form:not([aria-label=Filters]) p select,form:not([aria-label=Filters]) p textarea{width:100%}
button,.btn,aside[role=dialog]>a:last-child{display:inline-block;font:inherit;font-weight:600;padding:var(--s1) var(--s2);border-radius:8px;border:2px solid var(--primary);background:var(--primary);color:#fff;cursor:pointer;text-decoration:none}
button:hover,.btn:hover{filter:brightness(1.1)}
button:disabled{background:var(--muted);border-color:var(--muted);cursor:not-allowed}
.btn-secondary{background:#fff;color:var(--primary)}
button.btn-secondary,aside[role=dialog]>a:last-child{background:#fff;color:var(--primary)}
button.btn-secondary:hover,.btn-secondary:hover,aside[role=dialog]>a:last-child:hover{background:#E3EEF8;filter:none}
[role=alert],.error{color:var(--danger);font-size:14px;margin:var(--s1) 0}
[role=status],.success{color:var(--success)}
ul{padding-left:var(--s3)}
div[role=group]{display:flex;gap:var(--s1);margin:var(--s2) 0}
aside[role=dialog]{position:fixed;top:0;right:0;bottom:0;width:min(720px,100%);z-index:20;background:#fff;padding:var(--s3);overflow:auto;display:flex;flex-direction:column;align-items:flex-start;box-shadow:0 0 0 100vmax rgba(0,0,0,.45),-4px 0 16px rgba(0,0,0,.2)}
aside[role=dialog]>a:last-child{order:-1;align-self:flex-end}
aside[role=dialog] table,aside[role=dialog] section{width:100%}
body:has(main.recipients-page){background:#F0F0F0}
body:has(main.recipients-page) .topbar{background:#264A67}
main.recipients-page{background:#fff;border-radius:0;box-shadow:none;padding:var(--s2) var(--s3);font-size:12px;color:#222}
main.recipients-page h1{font-size:20px;font-weight:700;margin:0 0 var(--s2)}
main.recipients-page .list-title{font-size:18px;font-weight:700;border-bottom:1px solid var(--border);padding-bottom:var(--s1)}
.view-tabs{display:flex;gap:var(--s1);margin-bottom:var(--s2)}
.view-tabs a{padding:6px 8px;font-size:11px;font-weight:600;text-transform:uppercase;color:#264A67;text-decoration:none;border-radius:3px}
.view-tabs a.active{background:#264A67;color:#fff}
main.recipients-page form[aria-label=Filters] label{font-size:10px;font-weight:700;text-transform:uppercase}
main.recipients-page form[aria-label=Filters] input{border-radius:2px;border-color:#ccc;padding:4px 6px;font-size:12px}
main.recipients-page button,main.recipients-page form button{background:#fff;color:#264A67;border:1px solid #264A67;border-radius:3px;font-size:11px;font-weight:600;text-transform:uppercase;padding:4px 8px}
main.recipients-page caption{display:none}
main.recipients-page thead th{background:#fff;color:#222;font-weight:700;font-size:12px;border-bottom:1px solid #ccc}
main.recipients-page th,main.recipients-page td{padding:8px 8px;font-size:12px;border-bottom:1px solid #e5e5e5}
main.recipients-page tbody tr:nth-child(even){background:#fff}
main.recipients-page tbody th[scope=row]{font-weight:400}
main.recipients-page tbody th[scope=row] a{color:#1F5C99;text-decoration:none}
main.recipients-page thead th{border-top:1px solid #e5e5e5}
body.contacts-shell .topbar{height:47px;background:#264A67;padding:0 var(--s1)}
body.contacts-shell .topnav{margin-left:var(--s2);gap:var(--s1)}
body.contacts-shell .topnav a{font-size:12px;text-transform:uppercase;padding:4px 8px}
body.contacts-shell .topnav a.active{border-bottom:2px solid #fff}
body.contacts-shell .avatar{margin-left:auto;width:28px;height:28px;border-radius:50%;background:#ddd;color:#264A67;font-size:11px;display:flex;align-items:center;justify-content:center}
body.contacts-shell .content{padding:0}
body.contacts-shell main.recipients-page{margin:0;padding:var(--s2) 4px;background:#F0F0F0}
body.contacts-shell main.recipients-page h1{margin:0 0 var(--s3)}
body.contacts-shell main.recipients-page .list-title,body.contacts-shell main.recipients-page form[aria-label=Filters],body.contacts-shell main.recipients-page table{background:#fff}
body.contacts-shell main.recipients-page .list-title{margin:0;padding:var(--s2) var(--s2) var(--s1)}
body.contacts-shell main.recipients-page form[aria-label=Filters]{flex-wrap:nowrap;align-items:center;margin:0;padding:var(--s1) var(--s2);gap:var(--s1)}
body.contacts-shell main.recipients-page form[aria-label=Filters] p{flex-direction:row;align-items:center;gap:6px;border:1px solid #ccc;border-radius:2px;padding:0 6px;flex:1}
body.contacts-shell main.recipients-page form[aria-label=Filters] p input{border:0;flex:1;min-width:0}
body.contacts-shell main.recipients-page table{margin:0}
.tracker{display:flex;flex-wrap:wrap;gap:var(--s1);list-style:none;padding:0;margin:0 0 var(--s2)}
.tracker-step{flex:1;min-width:160px;padding:var(--s1) var(--s2);border-radius:8px;color:#fff;font-weight:600;background:var(--muted)}
.tracker-completed{background:var(--success);color:var(--text)}
.tracker-current{background:var(--primary);font-weight:700}
dl{display:grid;grid-template-columns:max-content 1fr;gap:var(--s1) var(--s2);margin:0 0 var(--s2)}
dt{font-weight:600}
dd{margin:0}
`;
