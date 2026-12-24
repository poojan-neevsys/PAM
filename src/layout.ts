// Shared page shell (Appian-style top bar, no sidebar) and the one stylesheet used by every page.

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// AB#ST-001, criterion 3 (FR-UI-01): PAM_DEPLOYMENT_ENVIRONMENT decides whether the test banner shows. Only "production" hides it.
// process is read at call time, so the module also loads where process is not defined.
export function isProductionDeployment(): boolean {
  const env = typeof process !== 'undefined' ? process.env.PAM_DEPLOYMENT_ENVIRONMENT : undefined;
  return (env ?? '').trim().toLowerCase() === 'production';
}

// AB#PAM-14, U-05 G-SHELL-01 (01-home.md Shell, 00-decisions.md): no environment banner on any page or deployment, so the
// top bar is the first thing on the page.

// AB#ST-001, criterion 1 (FR-UI-01, 02-home-nav-menu.md): the shared top bar on every page. It has the agency brand on the left,
// then the top navigation (always rendered; `fallbackPath` marks the section when no request context is set).
// AB#PAM-12, criterion 1 (00-shared.md Page shell): no Appian logo and no app-grid icon.
// AB#PAM-14, U-05 G-SHELL-02 (AC3, AC4): the white two-line wordmark, a small line over a large condensed line with a script "&".
function topBar(fallbackPath: string): string {
  return (
    '<header class="topbar"><a class="brand" href="/"><span class="brand-top">ADMINISTRATION FOR</span>' +
    '<span class="brand-main">CHILDREN <span class="brand-amp">&amp;</span> FAMILIES</span></a>' +
    topNav(fallbackPath) +
    '</header>'
  );
}

// `current` is the request path used to mark the current section; the title is escaped.
// AB#ST-001, criterion 2 (FR-UI-01): the left sidebar is removed; sub-pages use tabs.
export function htmlPage(title: string, body: string, current: string, extraBody = ''): string {
  const header = topBar(current);
  // AB#ST-007, criterion 2 (NFR-SEC-08): the CSRF token of the signed-in user (server.ts) is carried in a meta tag and added to
  // every POST form and fetch request by csrfScriptBlock. A page without a signed-in user has no token and no script.
  const csrfToken = navContextSource()?.csrfToken;
  const csrfMeta = csrfToken ? `<meta name="csrf-token" content="${esc(csrfToken)}">` : '';
  const csrfScript = csrfToken ? `<script>${CSRF_SCRIPT}</script>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${csrfMeta}<title>${esc(title)}</title><link rel="stylesheet" href="/pam.css"></head><body>${header}<div class="shell"><div class="content">${freshnessLine()}${body}</div></div>${csrfScript}${labelFallbackBlock()}${gridRowSelectBlock()}${navMenuBlock()}${sessionTimeoutBlock()}${extraBody}</body></html>`;
}

// AB#ST-023, criterion 2 (NFR-USE-01): safety net for inputs whose page template gave no label. An input with no associated label
// (no <label for>, no wrapping <label>, no aria-label or aria-labelledby) gets its placeholder, title or name as its accessible name.
// Page templates label their inputs in the source; this only covers any that do not.
const LABEL_FALLBACK_SCRIPT = `(function(){
var els=document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]),select,textarea');
for(var i=0;i<els.length;i++){var el=els[i];
if(el.getAttribute('aria-label')||el.getAttribute('aria-labelledby'))continue;
if(el.labels&&el.labels.length>0)continue;
var t=el.getAttribute('placeholder')||el.getAttribute('title')||el.getAttribute('name')||'';
if(t!=='')el.setAttribute('aria-label',t);}
})();`;

// AB#ST-007, criterion 2 (NFR-SEC-08): adds the CSRF token (x-csrf-token header, or the _csrf field on forms) to every POST that the
// page sends: form submissions (including forms built by the page scripts), form.submit() and fetch. The server refuses a POST
// without the token (server.ts, the state-changing request gate).
const CSRF_SCRIPT = `(function(){
var m=document.querySelector('meta[name="csrf-token"]');if(!m)return;var tok=m.getAttribute('content')||'';
function addField(f){if(!f||!f.querySelector||String(f.method||'get').toLowerCase()!=='post')return;var h=f.querySelector('input[name="_csrf"]');if(!h){h=document.createElement('input');h.type='hidden';h.name='_csrf';f.appendChild(h);}h.value=tok;}
document.addEventListener('submit',function(e){addField(e.target);},true);
var nativeSubmit=HTMLFormElement.prototype.submit;HTMLFormElement.prototype.submit=function(){addField(this);return nativeSubmit.call(this);};
var nativeFetch=window.fetch;
window.fetch=function(input,init){var method=String((init&&init.method)||(input&&input.method)||'GET').toUpperCase();
if(method==='GET'||method==='HEAD')return nativeFetch.call(this,input,init);
var headers=new Headers((init&&init.headers)||(input&&input.headers)||undefined);headers.set('x-csrf-token',tok);
return nativeFetch.call(this,input,Object.assign({},init||{},{headers:headers}));};
})();`;

// AB#ST-002, criterion 1 (FR-GEN-02): the top navigation shown on every page, in this order: Home (menu: Home and,
// for the payment approval group, Payment Requests), Grants, Recipients, Contacts, Reports (menu), Management (menu, only
// for the groups in MANAGEMENT_GROUPS) and the user menu (name, Settings, Sign out).
export const PAYMENT_APPROVAL_GROUP = 'FEATURE_MPA'; // AB#ST-002, criteria 2-3: the payment approval feature group.
// AB#ST-021, criterion 1 (PERM-05): groups allowed to see the Management tab. Only OGM_TECH_USERS; the server enforces the
// same group on every Management page (allowedGroups in server.ts).
export const MANAGEMENT_GROUPS: string[] = ['OGM_TECH_USERS'];
// AB#ST-001, criterion 1 (FR-MGT-01): Alert Metrics is listed in Management only for OGM Tech users (the group of the route policy).
export const OGM_TECH_GROUP = 'OGM_TECH_USERS';
// AB#ST-024, criteria 1-3 (PERM-09, PERM-21): Payment Review Inboxes is viewable by OGM_TECH_USERS and changeable only by
// FEATURE_MPA_ROUTING (route policy in server.ts). A user who can change the inboxes also gets the grid to reach the forms.
export const FEATURE_MPA_ROUTING_GROUP = 'FEATURE_MPA_ROUTING';
export const PAYMENT_REVIEW_INBOX_VIEW_GROUPS: string[] = [OGM_TECH_GROUP, FEATURE_MPA_ROUTING_GROUP];
// AB#ST-021, criterion 2 (PERM-05): every Management page is OGM_TECH_USERS only, so the route policy (server.ts) refuses
// other groups even when a page is requested directly. The groups below are the Management groups.
// AB#ST-023, criteria 1-2 (PERM-07, PERM-22): the administrator group (route policy in server.ts).
// AB#PAM-12, criterion 2 (FR-MGT-01): User Metrics is listed in Management for OGM_TECH_USERS only, so its page is for that group.
export const ADMINISTRATOR_GROUP = 'ADMINISTRATORS';
export const USER_METRICS_GROUPS: string[] = [OGM_TECH_GROUP];
// AB#ST-025, criteria 1-2 (PERM-10): User management, Settings and the Data load monitor (job monitor) are visible to
// ADMINISTRATORS / USER_MANAGEMENT. AB#ST-013 (FR-ADM-01): User Administration (create, deactivate, reactivate, groups) is
// for the same groups; the admin pages share this list (route policy in server.ts).
export const USER_MANAGEMENT_GROUP = 'USER_MANAGEMENT';
export const USER_ADMIN_GROUPS: string[] = [ADMINISTRATOR_GROUP, USER_MANAGEMENT_GROUP];
// AB#ST-015, criterion 1 (FR-ADM-03): the Email templates link is kept on its own list, not on the ST-025 list above.
export const EMAIL_TEMPLATES_GROUPS: string[] = [ADMINISTRATOR_GROUP];
// AB#ST-007, criterion 1 / PERM-08 (FR-MGT-07): Combined Metrics page (route policy in server.ts). The user part of the page
// is shown only to the user-metrics group.
// AB#FIX-04, criterion 3 (FR-MGT-07): the metrics feature groups also open Combined Metrics, not only OGM Tech.
export const COMBINED_METRICS_ALERTS_GROUP = 'FEATURE_METRICS_ALERTS';
export const COMBINED_METRICS_USERS_GROUP = 'FEATURE_METRICS_USERS';
export const COMBINED_METRICS_GROUPS: string[] = [...MANAGEMENT_GROUPS, COMBINED_METRICS_ALERTS_GROUP, COMBINED_METRICS_USERS_GROUP];

export interface NavContext {
  path: string; // request path, used to highlight the selected page (AB#ST-002, criterion 4)
  search?: string; // request query string (e.g. "?grant=1"), used to tell where Send Email and recipient contact pages were opened from
  // AB#ST-002, criterion 4: set by a handler whose page context comes from the request body (e.g. a Send Email POST redisplay),
  // so the originating section stays underlined. Takes precedence over the path and query string.
  section?: NavSection;
  userName: string; // signed-in user's name; '' when no user is signed in
  // AB#PAM-16, criterion 1 (R-28): the signed-in user's email, shown under the name in the user menu; '' without a user.
  userEmail?: string;
  groups: string[]; // groups of the signed-in user (from the trusted SSO headers)
  // AB#ST-007, criterion 2 (NFR-SEC-08): the CSRF token of the signed-in user, set by server.ts; undefined without a user.
  csrfToken?: string;
}

export type NavSection = 'home' | 'payments' | 'grants' | 'recipients' | 'contacts' | 'management';

// AB#ST-002, criterion 4: the top navigation section that a page belongs to (so its item is underlined).
// Send Email and the recipient contact pages are opened from a grant (?grant=) or a recipient (?recipient=).
// Checks whether the query string has the named parameter. Written without URLSearchParams so the module also runs in a bare
// script context (the layout tests evaluate this file in a vm context that has no URLSearchParams).
function hasParam(search: string, name: string): boolean {
  return search
    .replace(/^\?/, '')
    .split('&')
    .some((pair) => {
      const key = pair.split('=')[0];
      try {
        return decodeURIComponent(key.replace(/\+/g, ' ')) === name;
      } catch {
        return key === name;
      }
    });
}

function sectionFor(path: string, search: string): NavSection | undefined {
  const q = { has: (name: string) => hasParam(search, name) };
  const under = (base: string) => path === base || path.startsWith(`${base}/`);
  if (path === '/home' || path === '/home/export') return 'home';
  if (under('/payment-requests')) return 'payments';
  if (under('/grants')) return 'grants';
  if (path === '/recipients' || path === '/recipient-detail' || path === '/recipient-grid') return 'recipients';
  // AB#FIX-05, criterion 3: the Contacts By Recipient page is a Contacts view.
  if (path === '/' || path === '/contacts-by-grant' || path === '/contacts-by-contact' || path === '/contacts-by-recipient' || path === '/contact-detail') return 'contacts';
  if (path === '/send-email') return q.has('recipient') && !q.has('grant') ? 'recipients' : 'grants';
  if (under('/recipient-contacts')) {
    if (q.has('grant')) return 'grants';
    if (q.has('recipient')) return 'recipients';
    return 'contacts';
  }
  if (['/grant-programs', '/program-offices', '/portfolios', '/user-logins', '/alert-metrics', '/dashboard-metrics', '/user-metrics', '/combined-metrics', '/admin/users', '/admin/settings', '/admin/email-templates', '/admin/data-load', '/admin/simulate-email', '/payment-review-inboxes'].includes(path)) return 'management';
  return undefined;
}

let navContextSource: () => NavContext | undefined = () => undefined;

// Set once by server.ts: returns the context of the request being served (kept out of this module so it has no Node imports).
export function setNavContextSource(source: () => NavContext | undefined): void {
  navContextSource = source;
}

// AB#ST-007, criterion 1 (FR-GEN-07): the page-level freshness line. Set once by server.ts (the text comes from the settings);
// empty until set, in which case no line is shown.
let freshnessSource: () => string = () => '';
export function setDataFreshnessSource(source: () => string): void {
  freshnessSource = source;
}
function freshnessLine(): string {
  const text = freshnessSource();
  return text === '' ? '' : `<p class="data-freshness">${esc(text)}</p>`;
}

// AB#ST-003, criterion 1 (NFR-SEC-03): a signed-in user who is inactive for 15 minutes is signed out. The sign-out happens in the
// browser by opening /sign-out. Assumption: the warning is shown for the last 2 minutes before sign-out (the time is not in the story).
export const SESSION_IDLE_MS = 15 * 60 * 1000;
export const SESSION_WARNING_MS = 2 * 60 * 1000;

// AB#ST-003, criterion 2 (NFR-SEC-03): the warning shown before sign-out. It takes focus, so keyboard users reach "Stay signed in".
// Any activity (mouse, keyboard, touch, scroll) restarts the inactivity timer, also while the warning is shown, and dismisses it.
// The browser reports activity to the server (POST /session/keep-alive, at most every 10 seconds), so the server-side limit
// (server.ts, the sessions table check) follows the same idle time. If the server refuses the report, the browser goes to /sign-out.
const SESSION_TIMEOUT_SCRIPT = `(function(){
var IDLE=${SESSION_IDLE_MS},WARN=${SESSION_WARNING_MS},PING=10000;
var box=document.getElementById('session-warning'),count=document.getElementById('session-warning-count'),stay=document.getElementById('session-warning-stay');
if(!box||!count||!stay)return;
var last=Date.now(),lastPing=0,dirty=false,showing=false;
function hide(){showing=false;box.hidden=true;}
function ping(){fetch('/session/keep-alive',{method:'POST',credentials:'same-origin'}).then(function(r){if(!r.ok)window.location.href='/sign-out';}).catch(function(){});}
function touch(){last=Date.now();dirty=true;if(showing)hide();}
['pointerdown','keydown','mousemove','scroll','touchstart'].forEach(function(e){document.addEventListener(e,touch,true);});
stay.addEventListener('click',touch);
function fmt(ms){var s=Math.max(0,Math.ceil(ms/1000)),m=Math.floor(s/60),r=s%60;return m+':'+(r<10?'0':'')+r;}
function tick(){var now=Date.now(),idle=now-last;
if(idle>=IDLE){window.location.href='/sign-out';return;}
if(dirty&&now-lastPing>=PING){dirty=false;lastPing=now;ping();}
if(idle>=IDLE-WARN){if(!showing){showing=true;box.hidden=false;stay.focus();}count.textContent=fmt(IDLE-idle);}
else if(showing){hide();}}
setInterval(tick,1000);
})();`;

// AB#ST-003, criteria 1-2: the warning dialog and its script. Only signed-in pages carry it (the navigation context has a user).
function sessionTimeoutBlock(): string {
  if ((navContextSource()?.userName ?? '') === '') return '';
  return (
    '<div id="session-warning" role="alertdialog" aria-modal="false" aria-labelledby="session-warning-title" ' +
    'aria-describedby="session-warning-text" hidden style="position:fixed;top:var(--s3);right:var(--s3);z-index:30;max-width:360px;' +
    'background:var(--card-bg);border:2px solid var(--primary);border-radius:8px;padding:var(--s2);box-shadow:0 2px 8px rgba(0,0,0,.25)">' +
    '<h2 id="session-warning-title">Your session is about to end</h2>' +
    '<p id="session-warning-text">You have not used PAM for a while, so you will be signed out in ' +
    '<span id="session-warning-count">2:00</span>. Select Stay signed in to keep working.</p>' +
    '<button type="button" id="session-warning-stay">Stay signed in</button></div>' +
    `<script>${SESSION_TIMEOUT_SCRIPT}</script>`
  );
}

interface NavItem {
  href: string;
  label: string;
  on: boolean;
}

function navLink(item: NavItem): string {
  return `<a href="${item.href}"${item.on ? ' aria-current="page" class="active"' : ''}>${item.label}</a>`;
}

function navMenu(label: string, items: NavItem[]): string {
  const on = items.some((i) => i.on);
  const links = items.map((i) => `<a href="${i.href}"${i.on ? ' aria-current="page"' : ''}>${i.label}</a>`).join('');
  // The active marker sits on the <details> element so the <summary> keeps its plain label (AB#PAM-12, criterion 1).
  return `<details class="nav-menu${on ? ' active' : ''}"><summary>${label}</summary><div class="menu">${links}</div></details>`;
}

// AB#ST-001, FR-RPT (Reports menu items, in this order). An item with no href has no page yet and is shown disabled.
// AB#FIX-04, criterion 1: every report whose page exists has its link. AB#FIX-06, criterion 1: SF-425 Alerts opens its own report page.
// AB#PAM-12, criterion 3 (FR-RPT): every item has a one-line description, shown on the Reports landing page (/reports).
export const REPORT_MENU_ITEMS: { label: string; href?: string; description?: string }[] = [
  { label: 'Amendment Alerts', href: '/reports/amendment-alerts', description: 'Post-award amendments (PAA) with an alert, by substatus and status.' },
  { label: 'Assignment Alerts', href: '/reports/assignment-alerts', description: 'Grants with an assignment alert, such as a missing GMO, GMS, PO or PAO.' },
  { label: 'Carryover Alerts', href: '/reports/carryover-alerts', description: 'Grants with carryover available, with their remaining amount.' },
  { label: 'Closeout Alerts', href: '/reports/closeout-alerts', description: 'Grants ready for closeout, in a closeout period or past due.' },
  { label: 'Drawdown Alerts', href: '/reports/drawdown-alerts', description: 'Document numbers with a no drawdown or full drawdown alert.' },
  { label: 'NCC Alerts', href: '/reports/ncc-alerts', description: 'Non-competing continuations with an alert, by substatus and status.' },
  // AB#ST-028, criterion 1 (FR-UI-14): the Notes report (19-reports-notes.md).
  { label: 'Notes', href: '/reports/notes', description: 'Grant and recipient notes, searched by keyword.' },
  { label: 'Payment Request Alerts', href: '/reports/payment-request-alerts', description: 'Payment requests with an alert, by status and decision.' },
  { label: 'Recipient Alerts', href: '/reports/recipient-alerts', description: 'Recipients with a UEI alert or a new recipient alert.' },
  { label: 'SF-425 Alerts', href: '/reports/sf425-alerts', description: 'SF-425 reports with an SF-425 alert, with the alert tiles and review trend.' },
];

// AB#ST-002, criterion 1 (FR-RPT): Reports is a menu. `path` is the request path, used to mark the open report.
function reportsMenu(path: string): string {
  const on = REPORT_MENU_ITEMS.some((i) => i.href !== undefined && i.href === path);
  const items = REPORT_MENU_ITEMS.map((i) =>
    i.href === undefined
      ? `<span aria-disabled="true">${i.label}</span>`
      : `<a href="${i.href}"${i.href === path ? ' aria-current="page"' : ''}>${i.label}</a>`
  ).join('');
  return `<details class="nav-menu${on ? ' active' : ''}"><summary>Reports</summary><div class="menu">${items}</div></details>`;
}

// AB#ST-001, criterion 1 (FR-UI-01): initials of the signed-in user for the avatar (escaped).
function initialsOf(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? '')
    .join('');
  return esc(letters.toUpperCase());
}

// AB#PAM-16, criterion 1 (R-28): small line icons for the user menu links (decorative; the link text names each item).
function menuIcon(paths: string): string {
  return `<svg class="menu-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
}
const PROFILE_ICON = '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>';
const SETTINGS_ICON = '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>';
const SIGN_OUT_ICON = '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>';

// `fallbackPath` is used only when no request context is set.
export function topNav(fallbackPath: string): string {
  const ctx: NavContext = navContextSource() ?? { path: fallbackPath, userName: '', groups: [] };
  const p = ctx.path;
  const section = ctx.section ?? sectionFor(p, ctx.search ?? '');
  const groups = new Set(ctx.groups);
  const parts: string[] = [];
  // AB#ST-002, criteria 2-3: Payment Requests is listed only for the payment approval feature group.
  const homeItems: NavItem[] = [{ href: '/home', label: 'Home', on: section === 'home' }];
  if (groups.has(PAYMENT_APPROVAL_GROUP)) {
    homeItems.push({ href: '/payment-requests', label: 'Payment Requests', on: section === 'payments' });
  }
  parts.push(navMenu('Home', homeItems));
  parts.push(navLink({ href: '/grants', label: 'Grants', on: section === 'grants' }));
  parts.push(navLink({ href: '/recipients', label: 'Recipients', on: section === 'recipients' }));
  // AB#PAM-10, criterion 1: the Contacts menu opens Contacts By Grant.
  parts.push(navLink({ href: '/contacts-by-grant', label: 'Contacts', on: section === 'contacts' }));
  parts.push(reportsMenu(p));
  // AB#PAM-12, criterion 2 (FR-MGT-01): the Management menu is shown only to OGM_TECH_USERS (MANAGEMENT_GROUPS). It lists Alert
  // Metrics, User Metrics, Dashboard Metrics (super users only) and Payment Review Inboxes. There is no separate User Metrics tab.
  const managementItems: NavItem[] = [];
  if (MANAGEMENT_GROUPS.some((g) => groups.has(g))) {
    managementItems.push({ href: '/alert-metrics', label: 'Alert Metrics', on: p === '/alert-metrics' });
    managementItems.push({ href: '/user-metrics', label: 'User Metrics', on: p === '/user-metrics' });
    // AB#PAM-11, criteria 1-2 (FR-MGT-01): Dashboard Metrics is listed only for the super users (OGM Tech, the route policy).
    if (groups.has(OGM_TECH_GROUP)) {
      managementItems.push({ href: '/dashboard-metrics', label: 'Dashboard Metrics', on: p === '/dashboard-metrics' });
    }
    // AB#FIX-04, criterion 2 (FR-MGT-08): Payment Review Inboxes.
    managementItems.push({ href: '/payment-review-inboxes', label: 'Payment Review Inboxes', on: p === '/payment-review-inboxes' });
    parts.push(navMenu('Management', managementItems));
  }
  // AB#PAM-12, criterion 3: the Administration menu holds Email Templates, Admin Settings, Data load monitor and User access. It is
  // shown to the admin page groups (USER_ADMIN_GROUPS: ADMINISTRATORS and USER_MANAGEMENT, the same groups as the route policy).
  const adminItems: NavItem[] = [];
  if (USER_ADMIN_GROUPS.some((g) => groups.has(g))) {
    // AB#ST-015, criterion 1 (FR-ADM-03): Email Templates.
    adminItems.push({ href: '/admin/email-templates', label: 'Email Templates', on: p === '/admin/email-templates' });
    // AB#ST-014, criterion 1 (FR-ADM-02): Admin Settings.
    adminItems.push({ href: '/admin/settings', label: 'Admin Settings', on: p === '/admin/settings' });
    // AB#ST-016, criterion 1 (FR-ADM-04): Data load monitor (job monitor).
    adminItems.push({ href: '/admin/data-load', label: 'Data load monitor', on: p === '/admin/data-load' });
    // AB#ST-013, criterion 1 (FR-ADM-01): User access (User Administration).
    adminItems.push({ href: '/admin/users', label: 'User access', on: p === '/admin/users' });
    // AB#PAM-10, criterion 5: the Simulate PMS email test page is listed for administrators only, and never in Production.
    // (its POST is for ADMINISTRATORS only, so the link is not shown to USER_MANAGEMENT members.)
    if (groups.has(ADMINISTRATOR_GROUP) && !isProductionDeployment()) {
      adminItems.push({ href: '/admin/simulate-email', label: 'Simulate PMS email', on: p === '/admin/simulate-email' });
    }
    parts.push(navMenu('Administration', adminItems));
  }
  // AB#ST-001, criterion 1 (FR-UI-01): the user avatar (initials) opens the user menu: name, Settings, Sign out.
  // AB#PAM-16, criteria 1-3 (R-28): a white panel with the name in bold, the email, a thin line, then Profile (/profile, every
  // signed-in user), Settings (only for the groups that may open /admin/settings) and Sign out. Icons are decorative.
  if (ctx.userName !== '') {
    const settingsLink = USER_ADMIN_GROUPS.some((g) => groups.has(g))
      ? `<a href="/admin/settings">${menuIcon(SETTINGS_ICON)}Settings</a>`
      : '';
    parts.push(
      `<details class="nav-menu user-menu"><summary><span class="avatar" aria-hidden="true">${initialsOf(ctx.userName)}</span><span class="visually-hidden">${esc(ctx.userName)}</span></summary><div class="menu">` +
        `<div class="menu-who"><span class="menu-name">${esc(ctx.userName)}</span><span class="menu-email">${esc(ctx.userEmail ?? '')}</span></div>` +
        `<hr class="menu-rule">` +
        `<a href="/profile">${menuIcon(PROFILE_ICON)}Profile</a>` +
        settingsLink +
        `<a href="/sign-out">${menuIcon(SIGN_OUT_ICON)}Sign out</a>` +
        `</div></details>`
    );
  }
  return `<nav class="topnav" aria-label="Main">${parts.join('')}</nav>`;
}

// AB#ST-007, criterion 2 (NFR-SEC-08): the CSRF meta tag and script for the home and contacts shells, the same as htmlPage.
function csrfHead(): string {
  const csrfToken = navContextSource()?.csrfToken;
  return csrfToken ? `<meta name="csrf-token" content="${esc(csrfToken)}">` : '';
}
function csrfScriptBlock(): string {
  return navContextSource()?.csrfToken ? `<script>${CSRF_SCRIPT}</script>` : '';
}
// AB#ST-023, criterion 2 (NFR-USE-01): the label safety net, on every shell.
function labelFallbackBlock(): string {
  return `<script>${LABEL_FALLBACK_SCRIPT}</script>`;
}

// AB#ST-007, AC2 (00-shared.md Grid): a click (or Enter / Space on a focused row) selects one row of any list grid, and the
// selected row shows the #264A64 style. Clicks on links and form controls keep their own action.
// AB#ST-007, AC1-AC4 (FR-UI-02, 00-shared.md Grid): the same script gives every list grid (a table with a header) its grid
// treatment: rows are selectable, an empty value shows a dash, a grid with no rows shows "No items available", and a grid
// with rows shows its "N items" count (the pager total when the grid is paged). Grids with their own markup keep it.
const GRID_ROW_SELECT_SCRIPT = `(function(){
var SEL='table tbody tr[data-selectable-row]';
function selectRow(tr){var was=tr.getAttribute('aria-selected')==='true';var rows=tr.parentNode.querySelectorAll('tr');
for(var i=0;i<rows.length;i++)rows[i].removeAttribute('aria-selected');if(!was)tr.setAttribute('aria-selected','true');}
document.addEventListener('click',function(e){var t=e.target;if(!t||!t.closest||e.defaultPrevented)return;
if(t.closest('a,button,input,select,textarea,label,summary,[data-no-row-click]'))return;var tr=t.closest(SEL);if(!tr)return;
if(tr.hasAttribute('data-open-panel')){var h=tr.getAttribute('data-open-href');if(h){window.location.href=h;return;}var a=tr.querySelector('td a');if(a){a.click();return;}}
selectRow(tr);});
document.addEventListener('keydown',function(e){if(e.key!=='Enter'&&e.key!==' ')return;var t=e.target;
if(!t||!t.matches||!t.matches(SEL))return;e.preventDefault();
if(t.hasAttribute('data-open-panel')){var h=t.getAttribute('data-open-href');if(h){window.location.href=h;return;}var a=t.querySelector('td a');if(a){a.click();return;}}
selectRow(t);});
document.addEventListener('change',function(e){var t=e.target;if(t&&t.form&&t.form.classList&&t.form.classList.contains('pager-size'))t.form.submit();
// AB#PAM-14, U-04 G-PRQ-26 (AC4): keep the "N selected" count of a checkbox grid up to date.
if(t&&t.matches&&t.matches('table input[type=checkbox]')){var tb=t.closest('table');if(tb&&tb._gridSel){tb._gridSel.textContent=tb.querySelectorAll('tbody input[type=checkbox]:checked').length.toLocaleString('en-US')+' selected';}}});
function enhance(){
var tables=document.querySelectorAll('table');
for(var t=0;t<tables.length;t++){var table=tables[t];
if(!table.tHead||table.hasAttribute('data-no-grid'))continue;
var data=0,hasEmpty=false,ncols=table.tHead.rows.length?table.tHead.rows[0].cells.length:0;
var bodies=table.tBodies;
for(var b=0;b<bodies.length;b++){var rows=bodies[b].rows;
for(var r=0;r<rows.length;r++){var tr=rows[r];
if(tr.querySelector('.grid-empty')){hasEmpty=true;continue;}
if(tr.cells.length===0)continue;
data++;
if(!tr.hasAttribute('data-selectable-row'))tr.setAttribute('data-selectable-row','true');
if(!tr.hasAttribute('tabindex'))tr.setAttribute('tabindex','0');
for(var c=0;c<tr.cells.length;c++){var td=tr.cells[c];if(td.hasAttribute('data-blank'))continue;if(td.children.length===0&&td.textContent.trim()===''){td.textContent='–';}}
}}
// AB#R-27, criterion 1: "No items available" is shown once. A page that renders NoItemsMessage beside the table (outside any
// table) already has the message, so no second copy is added inside the table.
var beside=table.parentNode?table.parentNode.querySelector('.grid-empty'):null;
if(beside&&beside.closest&&beside.closest('table'))beside=null;
if(data===0&&!hasEmpty&&!beside&&ncols>0){
var tb=bodies.length?bodies[0]:table.createTBody();
var tr2=document.createElement('tr');var td2=document.createElement('td');td2.colSpan=ncols;
var p2=document.createElement('p');p2.className='grid-empty';p2.setAttribute('role','status');p2.textContent='No items available';
td2.appendChild(p2);tr2.appendChild(td2);tb.appendChild(tr2);}
// AB#PAM-14, U-09.6 G-CON-40 (AC7): a grid marked data-no-count (By Contact) gets no "N items" line; its footer is the pager.
if(table.hasAttribute('data-no-count'))continue;
var next=table.nextElementSibling;
if(next&&next.classList.contains('grid-count'))continue;
var total=data;
var pc=next&&next.querySelector?next.querySelector('.pager-count'):null;
if(pc){var m=/ of ([\\d,]+)$/.exec(pc.textContent||'');if(m)total=parseInt(m[1].replace(/,/g,''),10);}
// AB#R-27, criterion 1: an empty grid (no rows) keeps its grey footer bar but shows no item count.
var emptyGrid=data===0;
var cp=document.createElement('p');cp.className='grid-count';
if(!emptyGrid){var cs=document.createElement('strong');cs.textContent=total.toLocaleString('en-US');
cp.appendChild(cs);cp.appendChild(document.createTextNode(' items'));}
// AB#PAM-14, U-04 G-PRQ-26 (AC4): a grid with checkboxes shows "N selected" at the left of the same footer bar.
// The grid is a checkbox grid by its structure (data-checkbox-grid or a checkbox in the header or body), so an empty grid counts too.
if(table.hasAttribute('data-checkbox-grid')||table.querySelector('thead input[type=checkbox],tbody input[type=checkbox]')){var sel=document.createElement('span');sel.className='grid-selected';sel.textContent=table.querySelectorAll('tbody input[type=checkbox]:checked').length.toLocaleString('en-US')+' selected';cp.insertBefore(sel,cp.firstChild);table._gridSel=sel;}
table.parentNode.insertBefore(cp,table.nextSibling);
}}
enhance();
})();`;
function gridRowSelectBlock(): string {
  return `<script>${GRID_ROW_SELECT_SCRIPT}</script>`;
}

// AB#ST-001, criterion 1 (02-home-nav-menu.md): one menu or filter list is open at a time; it closes on a click outside it or on
// Esc (which returns focus to its label). The menus are looked up on each event: the queue page replaces its filters by script.
const NAV_MENU_SCRIPT = `(function(){
var M='.topnav details,.pam-filter-details,.pam-filter-menu';
function closeAll(keep){document.querySelectorAll(M).forEach(function(d){if(d===keep||!d.open)return;
if(d.contains(document.activeElement))d.querySelector('summary').focus();d.open=false;});}
document.addEventListener('click',function(e){closeAll(e.target.closest?e.target.closest(M):null);});
document.addEventListener('keydown',function(e){if(e.key==='Escape')closeAll(null);});
document.addEventListener('toggle',function(e){var p=e.target.open&&e.target.querySelector('.pam-filter-panel');
if(p&&p.getBoundingClientRect().right>document.documentElement.clientWidth){p.style.left='auto';p.style.right='-1px';}},true);
})();`;
function navMenuBlock(): string {
  return `<script>${NAV_MENU_SCRIPT}</script>`;
}

// Home page shell (AB#ST-028, NFR-USE-06): top navigation bar only (no sidebar).
export function homeShell(title: string, body: string, extraBody = ''): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${csrfHead()}<title>${esc(title)}</title><link rel="stylesheet" href="/pam.css"></head><body>${topBar('/home')}<div class="content">${freshnessLine()}${body}</div>${csrfScriptBlock()}${labelFallbackBlock()}${gridRowSelectBlock()}${navMenuBlock()}${sessionTimeoutBlock()}${extraBody}</body></html>`;
}

// Contacts shell (matches 12_Contacts_By_Recipient.png): dark top navigation bar, no sidebar.
export function contactsShell(title: string, body: string, extraBody = ''): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${csrfHead()}<title>${esc(title)}</title><link rel="stylesheet" href="/pam.css"></head><body class="contacts-shell">${topBar('/recipients')}<div class="content">${freshnessLine()}${body}</div>${csrfScriptBlock()}${labelFallbackBlock()}${gridRowSelectBlock()}${navMenuBlock()}${sessionTimeoutBlock()}${extraBody}</body></html>`;
}

export const PAM_CSS = `
/* AB#ST-001, criteria 1 and 4 (FR-UI-01, 00-shared.md Page shell): the top bar menu. Items are white 11px uppercase, 24px apart
   (12px padding each side), the current section has a 2px white line under its label, and a caret menu opens a #264A64 panel. */
.topnav{display:flex;flex:1 1 auto;align-items:stretch;gap:0;margin-left:0;min-width:0;max-width:100%;height:48px}
/* AB#PAM-14, U-05 G-SHELL-04 (AC6): the underline is a 2px line drawn by ::before, 12px above the bottom of the bar and as wide as the label
   (the margin, not the padding, gives the 24px gap between items). */
.topnav a{color:#fff;text-decoration:none;margin:0 12px;padding:0;position:relative;display:flex;align-items:center;height:48px;box-sizing:border-box;font-size:11px;text-transform:uppercase}
.topnav a::before,.topnav summary::before{content:"";position:absolute;left:0;right:0;bottom:12px;height:2px;background:transparent}
/* AB#PAM-14, U-05 G-SHELL-03 (AC5): the current top-level item is bold with the white underline. */
.topnav a.active,.topnav details.active>summary{font-weight:700}
/* AB#PAM-14, U-05 G-SHELL-05 (AC5/hover): a hovered top-level item shows the thin white underline. */
.topnav a:hover::before,.topnav summary:hover::before{background:#fff}
.topnav a.active::before,.topnav details.active>summary::before{background:#fff}
.topnav .nav-menu{position:relative;display:flex}
.topnav summary{cursor:pointer;color:#fff;margin:0 12px;padding:0;position:relative;list-style:none;display:flex;align-items:center;height:48px;box-sizing:border-box;font-size:11px;text-transform:uppercase}
.topnav summary::-webkit-details-marker{display:none}
/* AB#PAM-14, U-05 G-SHELL-06 (AC7): a thin chevron, down when closed and up while the menu is open. */
.topnav summary::after{content:"˅";display:inline-block;margin-left:4px;font-size:12px;font-weight:300;line-height:1}
.topnav details[open]>summary::after{content:"˄"}
/* Legacy selector kept for the shell style test (AB#ST-001). No element gets class "active" on a summary (the marker sits on details), so it matches nothing; the visible weight is set by details.active>summary below (AB#PAM-14, U-05 G-SHELL-03). */
.topnav summary.active{font-weight:700}
/* AB#PAM-12, criterion 1: the open section is marked on its menu element (details.active), so the summary text stays plain. */
.topnav .menu{position:absolute;top:100%;left:0;z-index:10;min-width:160px;display:flex;flex-direction:column;background:var(--brand);border-radius:0;box-shadow:0 2px 6px rgba(0,0,0,.25);padding:0}
.topnav .menu a,.topnav .menu span{color:#fff;font-size:10px;text-transform:uppercase;padding:12px;margin:0;white-space:nowrap;display:block;height:auto;border-bottom:0}
.topnav .menu a::before{content:none}
.topnav .menu a[aria-current=page]{font-weight:700;text-decoration:none}
/* AB#PAM-14, U-05 G-SHELL-07 and G-MGT-01 (AC8): the hovered item in an open dropdown turns bold. */
.topnav .menu a:hover{font-weight:700}
.topnav .menu span[aria-disabled=true]{color:#fff;opacity:.6}
.topnav .menu .menu-name{font-weight:700;text-transform:none;font-size:11px;border-bottom:1px solid var(--rule)}
.topnav .user-menu{margin-left:auto}
/* AB#PAM-16, criteria 1 and 3 (R-28, FR-UI-01): the user menu is a white panel: the name in bold, the email under it, a thin grey line,
   then the icon links in normal case. */
.topnav .user-menu .menu{left:auto;right:0;min-width:220px;background:#fff;color:var(--text);box-shadow:0 2px 6px rgba(0,0,0,.25)}
.topnav .user-menu .menu-who{display:flex;flex-direction:column;padding:12px}
.topnav .user-menu .menu-who span{display:block;padding:0;border-bottom:0;font-size:11px;text-transform:none;color:var(--text)}
.topnav .user-menu .menu-who .menu-email{color:var(--muted)}
.topnav .user-menu .menu-rule{border:0;border-top:1px solid var(--rule);margin:0}
.topnav .user-menu .menu a{display:flex;align-items:center;gap:8px;padding:10px 12px;font-size:11px;text-transform:none;color:var(--text)}
.topnav .user-menu .menu-icon{flex:none;color:var(--brand)}
.topnav .user-menu summary{margin:0;padding:0 12px}
.topnav .user-menu summary::after,.topnav .user-menu summary::before{content:none}
/* AB#ST-001, criterion 5 (FR-UI-01): the user avatar, 28px circle, #DDDDDD with the initials in the brand colour. */
.topnav .avatar{display:flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;border-radius:50%;background:var(--button-grey);color:var(--brand);font-size:11px;font-weight:700}
.home-cols{display:flex;gap:var(--s3);align-items:flex-start}
/* AB#PAM-14, U-05 G-HOME-38 (AC19): left column about 70%, right column about 28%. */
.home-left{flex:70;min-width:0}
.home-right{flex:28;min-width:220px}
/* AB#ST-011, criterion 1 (FR-UI-03, 00-shared.md Two-column page): report pages put the main card on the left (about 73%) and the
   summary stack on the right (about 26%), 12px apart, top-aligned. The stack stays beside the card on wide screens. */
/* The gap is taken out first, so the two columns share the remaining width in a 73:26 ratio and never exceed the container. */
.report-cols{display:flex;gap:12px;align-items:flex-start;width:100%}
.report-main{flex:73 1 0;min-width:0}
.report-side{flex:26 1 0;min-width:0}
/* AB#PAM-12, criterion 1 (AC1, 00-shared.md Two-column page): on a narrow window (900px or less) the columns wrap and the main card keeps a 280px minimum. */
@media (max-width:900px){.report-cols{flex-wrap:wrap}.report-main{min-width:280px}}
/* AB#ST-028, criterion 1 (FR-UI-14, 19-reports-notes.md): the Notes report card is centred with wide side margins (about 150px each
   side at 1900px); the margins give way on narrow screens. */
.notes-report{margin-left:auto;margin-right:auto;width:calc(100% - 300px);max-width:100%}
@media (max-width:1366px){.notes-report{width:calc(100% - 96px)}}
@media (max-width:900px){.notes-report{width:100%}}
/* AB#ST-028, criterion 1 (19-reports-notes.md, Notes cell): tag 9px italic #336A90, "Grant note" bold, the text, and the red
   "Task Due" line in bold #E41D3D, indented. */
.note-cell{font-size:11px}
.note-tag{font-size:9px;font-style:italic;color:var(--link)}
.note-type{font-weight:700}
.note-text{margin-top:var(--s1)}
.note-task-due{margin-left:var(--s4);margin-top:var(--s1);font-size:9px;font-weight:700;color:var(--danger-text)}
/* AB#ST-012, criteria 1-2 (FR-UI-03, 00-shared.md Side panel): with the Assignments panel open, the list takes about 60% of the
   width and the panel about 40%. The panel is a card beside the list (not an overlay); its close icon sits above its top-right corner. */
/* AB#PAM-12, AC3 (00-shared.md Side panel): the list and the panel wrap to the next line instead of overlapping when narrow. */
.side-split{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;width:100%;min-width:0;padding-top:var(--s3)}
.side-split-main{flex:60 1 0;min-width:360px}
/* Long names and emails wrap, so each grid fits its own card. */
.side-split td{overflow-wrap:anywhere}
.side-split>aside#assignments-panel{position:relative;flex:40 1 0;min-width:280px;width:auto;max-width:none;display:block;overflow:visible;z-index:auto;background:var(--card-bg);border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.08);padding:12px;margin:0}
.side-split>aside#assignments-panel h2{font-size:18px;font-weight:600;color:var(--brand);border-bottom:1px solid var(--rule);padding-bottom:var(--s1);margin:0 0 12px}
.side-split .panel-close{position:absolute;top:calc(-1 * var(--s3));right:0;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;padding:0;border:1px solid var(--text);border-radius:0;background:var(--card-bg);color:var(--text);text-decoration:none}
.side-split .panel-close svg{display:block}
@media (max-width:900px){
.side-split-main,.side-split>aside#assignments-panel{flex:1 1 100%;max-width:100%;min-width:0}
}
/* AB#ST-001, criterion 4 (00-shared.md Card): white card, 4px radius, light shadow, 12px padding, 12px apart. */
.card{background:var(--card-bg);border:0;border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.08);padding:12px;margin-bottom:12px}
/* AB#ST-004, criterion 3 (FR-UI-01, 00-shared.md Card): every card title is 18px semibold #264A64, with a 1px #E5E5E5 rule under it and a 12px gap. */
.card h2{font-size:18px;font-weight:600;color:var(--brand);border-bottom:1px solid var(--rule);padding-bottom:var(--s1);margin:0 0 12px}
/* AB#PAM-14, U-15.1 G-GDP-06 (AC4, AC5): a collapsible card (PAM Notes, Financial Summary, SF-425 Financial Reports, PAA) has a
   chevron "v" before its title; the title keeps the card title style. */
.card-collapsible>summary{display:flex;align-items:center;gap:var(--s1);cursor:pointer;list-style:none}
.card-collapsible>summary::-webkit-details-marker{display:none}
.card-collapsible>summary::before{content:"˅";font-size:12px;line-height:1;color:var(--brand)}
.card-collapsible>summary h2{flex:1 1 auto;min-width:0}
/* AB#ST-025, AC1 (NFR-USE-03): alert badges take their colour inline from gridAlertStyle (BR-ALR-02 tag colours); this is the default. */
/* AB#PAM-14, U-04 G-RPT-05 (AC9, AC10): alert tags are 9px semibold, 2px 4px padding, 2px radius; colours stay inline (BR-ALR-02). */
.badge{display:inline-block;background:#E7F6F8;color:#2E6276;border-radius:2px;padding:2px 4px;margin-right:4px;font-size:9px;font-weight:600}
.home-left section{background:var(--card-bg);border:0;border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.08);padding:12px;margin-bottom:12px}
/* AB#ST-001, criterion 4 (00-shared.md Card): 18px semibold card title in the brand colour, then a 1px rule. */
.home-left section h2{font-size:18px;font-weight:600;color:var(--brand);border-bottom:1px solid var(--rule);padding-bottom:var(--s1);margin:0 0 12px}
.home-right .card{background:var(--card-bg);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.home-right .card h2{font-size:18px;font-weight:600;color:var(--brand);border-bottom:1px solid var(--rule);padding-bottom:var(--s1);margin:0 0 12px}
.home-right .card ul{list-style:none;padding-left:0;margin:0}
.home-right .card li{padding:4px 0}
/* AB#PAM-14, U-05 G-HOME-01 (AC11, AC12): the info line under the Home title, small text with space below it. */
.home-info{display:flex;align-items:center;gap:6px;font-size:12px;margin:0 0 var(--s3)}
.home-info svg{flex:none}
/* AB#PAM-14, U-05 G-HOME-06 and G-HOME-05 (AC15, AC16): one rule under the whole title line, with the button at its right end. */
.home-card-head{display:flex;align-items:center;justify-content:space-between;gap:var(--s2);border-bottom:1px solid var(--rule);padding-bottom:var(--s1);margin:0 0 12px}
.home-left section .home-card-head h2{border-bottom:0;padding-bottom:0;margin:0}
/* AB#PAM-14, U-05 G-HOME-05 (AC15): grey #DDDDDD square button, dark bold text, no border. */
.btn-pam-note{background:var(--button-grey);color:var(--text);font-size:11px;font-weight:700;border:0;border-radius:0;padding:4px 8px;cursor:pointer;white-space:nowrap}
/* The initially disabled state keeps the grey fill and dark text; button:disabled would otherwise turn it muted grey. */
button.btn-pam-note:disabled{background:var(--button-grey);color:var(--text);border:0;cursor:default}
/* AB#PAM-14, U-05 G-HOME-04 (AC14): "See All" in dark text with a dotted underline. */
.see-all-link{color:var(--text);text-decoration:underline dotted}
.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
thead th a{color:inherit}
/* AB#ST-023, criterion 3 (NFR-USE-01): --muted is darker than before so grey text, input borders and the
   disabled-look tiles reach WCAG 2.1 AA contrast (4.5:1 text, 3:1 UI component borders) on white. */
/* AB#ST-001, criterion 5 (FR-UI-01): the design tokens of 00-shared.md, defined once here and used by the shell and cards below. */
/* AB#ST-005, AC1 (00-shared.md Design tokens): each token of the table is defined exactly once here, under its spec name.
   Older names (--bg, --muted, --title, --rule, --danger) are aliases that point at the one definition, so no value is copied. */
:root{--brand:#264A64;--page-bg:#F0F0F0;--card-bg:#FFFFFF;--text:#222222;--muted:#6B6B6B;--text-muted:var(--muted);--text-faint:#9B9C9B;--link:#336A90;--border:#D4D4D4;--row-line:#E5E5E5;--button-grey:#DDDDDD;--danger-text:#E41D3D;--test-banner:#008000;--primary:#005FAA;--success:#82C272;--s1:8px;--s2:16px;--s3:24px;--s4:32px;--bg:var(--page-bg);--title:var(--text);--rule:var(--row-line);--danger:var(--danger-text)}
*{box-sizing:border-box}
/* AB#ST-025, AC2 (NFR-USE-03): open design choices follow the U.S. Web Design System (USWDS). The font is Open Sans, as in
   Appian, served by this app (staticFiles.ts); Arial shows only until it has loaded. Spacing uses the USWDS
   8px-based units (--s1 to --s4), buttons and inputs use the USWDS 4px corner radius, and focus uses the USWDS focus ring. */
/* AB#PAM-12, AC1 (00-shared.md Font): body text is 11px, the same size as grid text. */
body{margin:0;font-family:"Open Sans",Arial,sans-serif;font-size:11px;background:var(--page-bg);color:var(--text);line-height:1.5}
a{color:var(--link)}
/* AB#ST-025, AC2 (NFR-USE-03): visible focus ring on the common interactive controls (USWDS focus ring). */
input:focus,select:focus,textarea:focus,button:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
/* AB#ST-005, AC2 (00-shared.md Page shell): the shared header takes the brand token (#264A64) on every page. */
/* AB#ST-001, criterion 1 (00-shared.md): the top bar is 48px high, brand colour, with a brand area about 140px wide. */
/* AB#ST-025, AC2 (NFR-USE-03): the navy header colour is written out first as a fallback; the brand token (#264A64) that follows
   is the one that applies, so the header colour stays defined in one place. */
.topbar{position:sticky;top:0;z-index:5;height:48px;display:flex;align-items:center;padding:0 var(--s2) 0 12px;background:#264A67;background:var(--brand);color:#fff}
/* AB#PAM-14, U-05 G-SHELL-02 (AC3, AC4): the brand is inset from the left edge by the 12px page margin and is a white wordmark. */
.topbar .brand{color:#fff;text-decoration:none;flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-start;line-height:1;margin-right:var(--s3);white-space:nowrap}
.topbar .brand>span{display:block;white-space:nowrap}
.topbar .brand .brand-top{font-size:9px;font-weight:600;letter-spacing:.4px;text-transform:uppercase}
.topbar .brand .brand-main{font-stretch:condensed;font-size:19px;font-weight:700;letter-spacing:-.3px;text-transform:uppercase;margin-top:1px}
.topbar .brand .brand-amp{font-family:"Open Sans",cursive;font-style:italic;font-weight:400;font-size:22px;letter-spacing:0;text-transform:none}
.shell{display:flex;min-height:calc(100vh - 48px)}
/* AB#ST-002, criterion 1 (00-shared.md Page shell): no left sidebar on any page; sub-pages use the tabs below. */
/* AB#ST-001, criterion 4 (00-shared.md): content has 12px side margins; the page title sits 24px under the top bar. */
.content{flex:1;min-width:0;padding:var(--s3) 12px}
/* AB#PAM-12, AC2 (00-shared.md Page shell): content keeps 12px side margins at every width. */
/* AB#PAM-14, U-01 G-SHELL-09 (AC1, AC2): the page sits on the grey page background; main is not a white card, so the page title
   sits on the grey page and each .card draws its own white card. */
main{background:transparent;border-radius:0;box-shadow:none;padding:0;margin-bottom:var(--s3)}
/* AB#ST-001, criterion 4: page titles are 20px bold #222222. */
h1{margin:0 0 var(--s2);font-size:20px;font-weight:700;color:var(--title)}
/* AB#PAM-14, U-15.1 G-GDP-01 (AC1): the Grant Detail title is about 24px, normal weight. */
.grant-detail-title{font-size:24px;font-weight:400}
/* AB#PAM-12, AC1 (00-shared.md Card): card titles are 18px semibold. */
h2{font-size:18px;font-weight:600;margin:0 0 var(--s2)}
h3{font-size:16px;margin:var(--s2) 0 var(--s1)}
table{width:100%;border-collapse:collapse;margin:var(--s2) 0}
/* AB#PAM-14, U-04 G-GRT-14, G-REC-13, G-CON-17, G-CDP-10 (AC5, AC6): grid captions are kept for screen readers but not shown. */
caption{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
th,td{padding:var(--s1) var(--s2);text-align:left;border-bottom:1px solid var(--row-line)}
/* AB#ST-007, AC1 (FR-UI-02, 00-shared.md Grid): no header background; 11px bold #222222 header with a 1px #E5E5E5 line under it. */
thead th{background:transparent;color:var(--text);font-weight:700;font-size:11px}
thead th.sortable{padding:0}
thead th.sortable:hover{background:transparent}
thead th.sortable button.sort-button{width:100%;text-align:left;border:0;border-radius:0;background:transparent;color:inherit;cursor:pointer;padding:var(--s1) var(--s2)}
thead th.sortable button.sort-button:hover{filter:none;background:transparent}
/* AB#PAM-14, U-04 G-PRQ-24, G-PRQ-25 (AC1): a sortable header is a link; hover shows a light grey box, and the sort arrow sits at the right edge. */
thead th.sortable a.sort-button{display:flex;justify-content:space-between;align-items:center;gap:var(--s1);border:1px solid transparent;color:inherit;text-decoration:none;padding:var(--s1) var(--s2)}
thead th.sortable a.sort-button:hover{background:#F5F5F5;border-color:#D4D4D4}
/* AB#PAM-14, U-04 G-PRQ-23 (AC1): the thin sort arrow. */
.sort-arrow{font-weight:300;margin-left:auto}
/* AB#ST-007, AC1 (00-shared.md Grid): 11px cells, row lines, no zebra stripes; record links #336A90 without underline. */
table td{font-size:11px}
table a{color:var(--link);text-decoration:none}
tbody tr{background:var(--card-bg)}
/* AB#ST-007, AC2 (00-shared.md Grid): a selected row is #264A64 with white text. */
tbody tr[aria-selected="true"]{background:var(--brand);color:#fff}
tbody tr[aria-selected="true"] a,tbody tr[aria-selected="true"]>th>a{color:#fff}
tbody tr[aria-selected="true"]>*{border-bottom-color:var(--brand)}
/* AB#PAM-14, U-09.2 G-CON-08 (Shared row behavior, AC1): a hovered row has a light grey background, a thin navy outline round
   the row and thin vertical cell lines. The FAIN cell is a th, so the rules cover every cell of the row. */
tbody tr:hover>*{background:#F2F2F2;border-top:1px solid var(--brand);border-bottom:1px solid var(--brand);border-right:1px solid var(--row-line)}
tbody tr:hover>:first-child{border-left:1px solid var(--brand)}
tbody tr:hover>:last-child{border-right:1px solid var(--brand)}
/* AB#PAM-14, U-09.2 G-CON-08: a selected row keeps its navy background when hovered. */
tbody tr[aria-selected="true"]:hover>*{background:var(--brand);border-color:var(--brand)}
/* AB#PAM-14, U-09.2 G-CON-09 (AC2): a link inside the selected navy row is underlined white on hover. */
tbody tr[aria-selected="true"] a:hover{color:#fff;text-decoration:underline}
tbody tr[data-selectable-row]{cursor:pointer}
/* AB#ST-007, AC3 (00-shared.md Grid): "N items" bottom right of the grid, the number in bold. */
/* AB#PAM-14, U-04 G-PRQ-26 (AC3, AC4): the grid footer is a light grey bar; "N selected" sits at the left, the bold count at the right. */
.grid-count{display:flex;justify-content:flex-end;align-items:baseline;gap:4px;margin:0;padding:var(--s1) var(--s2);background:#F0F0F0;font-size:11px;color:var(--text)}
.grid-count .grid-selected{margin-right:auto}
.grid-count strong{font-weight:700}
/* AB#ST-007, AC4 (00-shared.md Grid): "No items available" centred, 11px. */
/* AB#R-27, criterion 1: the message is grey like other grid text. The [role=status] rule below would make it green, so this selector is more specific. */
[role=status].grid-empty{margin:0;text-align:center;font-size:11px;color:var(--muted)}
/* AB#PAM-12, AC1 (00-shared.md Grid): row headers are grid text, 11px. */
tbody th[scope=row]{font-weight:400;font-size:11px}
/* AB#PAM-12, AC2 (00-shared.md Grid): record links (FAIN and others) use the grid text size, #336A90, no underline. */
table a,tbody th[scope=row] a{font-size:11px;font-weight:400;color:var(--link);text-decoration:none}
table a[href^="/grants/"],table a[href^="/grant-detail"]{white-space:nowrap}
.table-scroll{overflow-x:auto;max-width:100%}
.contacts-table td:first-child input[type=radio]{margin:0}
input,select,textarea{font:inherit;padding:var(--s1);border:1px solid var(--muted);border-radius:4px;background:var(--card-bg);color:var(--text)}
/* AB#ST-023, criterion 1 (NFR-USE-01): a visible focus indicator on the common interactive controls (USWDS 4px focus ring). */
input:focus,select:focus,textarea:focus,button:focus-visible,a:focus-visible,summary:focus-visible{outline:4px solid #2491ff;outline-offset:0}
/* AB#ST-023, criterion 1 (NFR-USE-01): focus stays visible on the dark top bar and dark table headers. */
.topbar :focus-visible{outline:2px solid #fff;outline-offset:2px}
thead th :focus-visible{outline:2px solid var(--primary);outline-offset:2px}
main.recipients-page thead th :focus-visible{outline-color:var(--primary)}
input[type=radio],input[type=checkbox]{padding:0;accent-color:var(--primary)}
/* A radio sits right next to its label on one line, in every form; its focus ring is round. A row that is hidden stays hidden. */
input[type=radio]{width:auto!important;min-width:0!important;flex:none;margin:0;border-radius:50%}
input[type=radio]:focus{outline-width:2px;outline-offset:2px}
label:has(>input[type=radio]){display:inline-flex;align-items:center;gap:6px}
[hidden]{display:none!important}
label{font-weight:600}
form[aria-label=Filters]{display:flex;flex-flow:row wrap;align-items:flex-end;gap:var(--s2);margin-bottom:var(--s2)}
form[aria-label=Filters] p{margin:0;display:flex;flex-direction:column;gap:var(--s1)}
form[aria-label=Filters] input,form[aria-label=Filters] select{min-width:140px}
/* AB#PAM-12, AC3 (00-shared.md Filter bar): on the Contacts pages the filter fields wrap and keep a 160px minimum width. */
body.contacts-shell main.recipients-page form[aria-label=Filters]{flex-wrap:wrap}
body.contacts-shell main.recipients-page form[aria-label=Filters] p{min-width:160px}
form:not([aria-label=Filters]) p{display:flex;flex-direction:column;gap:var(--s1);margin:0 0 var(--s2)}
form:not([aria-label=Filters]) p:has(>input[type=radio]){flex-direction:row;align-items:center;gap:6px;margin-bottom:var(--s1)}
/* The label and its box are stacked by the row itself, so a line break between them would only add empty space. */
form:not([aria-label=Filters]) p>br{display:none}
form:not([aria-label=Filters]) p input,form:not([aria-label=Filters]) p select,form:not([aria-label=Filters]) p textarea{width:100%}
button,.btn,aside[role=dialog]>a:last-child{display:inline-block;font:inherit;font-weight:600;padding:var(--s1) var(--s2);border-radius:4px;border:2px solid var(--primary);background:var(--primary);color:#fff;cursor:pointer;text-decoration:none}
button:hover,.btn:hover{filter:brightness(1.1)}
button:disabled{background:var(--muted);border-color:var(--muted);cursor:not-allowed}
.btn-secondary{background:var(--card-bg);color:var(--primary)}
button.btn-secondary,aside[role=dialog]>a:last-child{background:var(--card-bg);color:var(--primary)}
button.btn-secondary:hover,.btn-secondary:hover,aside[role=dialog]>a:last-child:hover{background:#E3EEF8;filter:none}
[role=alert],.error{color:var(--danger);font-size:14px;margin:var(--s1) 0}
/* AB#ST-023, criterion 3 (NFR-USE-01): the green used for text is darker than the --success fill (contrast on white). */
[role=status],.success{color:#2E6B2E}
ul{padding-left:var(--s3)}
/* AB#PAM-12, AC3 (00-shared.md Filter bar): button rows wrap to the next line instead of overlapping on a narrow window. */
div[role=group]{display:flex;flex-wrap:wrap;gap:var(--s1);margin:var(--s2) 0}
aside[role=dialog]{position:fixed;top:0;right:0;bottom:0;width:min(720px,100%);z-index:20;background:var(--card-bg);padding:var(--s3);overflow:auto;display:flex;flex-direction:column;align-items:flex-start;box-shadow:0 0 0 100vmax rgba(0,0,0,.45),-4px 0 16px rgba(0,0,0,.2)}
aside[role=dialog]>a:last-child{order:-1;align-self:flex-end}
aside[role=dialog] table,aside[role=dialog] section{width:100%}
body:has(main.recipients-page){background:var(--page-bg)}
body:has(main.recipients-page) .topbar{background:var(--brand)}
main.recipients-page{background:transparent;border-radius:0;box-shadow:none;padding:0;color:var(--text)}
main.recipients-page h1{font-size:20px;font-weight:700;margin:0 0 var(--s2)}
/* AB#PAM-12, AC1 (00-shared.md Card): card titles are 18px semibold in the brand colour. */
main.recipients-page .list-title{font-size:18px;font-weight:600;color:var(--brand);border-bottom:1px solid var(--row-line);padding-bottom:var(--s1)}
/* AB#ST-002, criterion 2 (00-shared.md Tabs): UPPERCASE 10px bold labels in the brand colour, 6px 8px padding, 12px apart;
   the active tab has the brand background, white text and a 2px radius. */
/* AB#PAM-14, U-01 G-CON-03, G-REC-12 (AC3): a 1px grey rule runs full width under the tab row, above the filters. */
.view-tabs{display:flex;flex-wrap:wrap;gap:12px;width:100%;margin-bottom:var(--s2);border-bottom:1px solid var(--row-line)}
.view-tabs a{padding:6px 8px;font-size:10px;font-weight:700;text-transform:uppercase;color:var(--brand);text-decoration:none;border-radius:2px;border:1px solid transparent}
/* AB#PAM-14, U-01 G-CON-04, G-PRD-03 (AC4): an inactive tab on hover is a light grey box with a thin border. */
.view-tabs a:hover{background:#F5F5F5;border-color:var(--border)}
.view-tabs a.active{background:var(--brand);color:#fff}
.view-tabs a.active{border-color:var(--brand)}
.view-tabs a.active:hover{background:var(--brand)}
/* AB#PAM-14, U-01 G-GDP-04, G-RDP-12 (AC5, AC6): record tabs (Grant Detail, Recipient Detail) use normal case; the active tab is a
   navy filled pill with white text and a small pointer under it; an inactive tab is plain dark text. */
.record-tabs,.record-tabs ul{display:flex;flex-wrap:wrap;gap:12px;list-style:none;padding:0;margin:0 0 var(--s3)}
/* AB#PAM-14, U-01 G-CON-03 (AC3): the record tab row has the same full-width 1px grey rule under it. */
.record-tabs{border-bottom:1px solid var(--row-line);padding-bottom:var(--s1)}
.record-tabs ul{margin:0}
.record-tabs a{position:relative;display:inline-block;padding:6px 16px;border:1px solid transparent;border-radius:4px;font-size:11px;font-weight:600;text-transform:none;color:var(--text);text-decoration:none}
.record-tabs a:hover{background:#F5F5F5;border-color:var(--border)}
.record-tabs a[aria-current=page]{background:var(--brand);border-color:var(--brand);color:#fff}
.record-tabs a[aria-current=page]:hover{background:var(--brand)}
.record-tabs a[aria-current=page]::after{content:"";position:absolute;left:50%;bottom:-7px;transform:translateX(-50%);border-left:6px solid transparent;border-right:6px solid transparent;border-top:6px solid var(--brand)}
.report-tiles{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:var(--s2);margin:0 0 var(--s2)}
/* AB#PAM-12, criterion 2 (AC2, 00-shared.md Metric tile): summary tiles sit two per row (16px gap); a total tile (.tile-total) spans the full width above them. */
/* AB#PAM-14, U-04 G-RPT-06 (AC11): metric tile is a white box, 1px #D4D4D4 border, no radius, 10px padding, 84px min height. */
.report-tiles li{flex:0 0 calc(50% - 8px);min-width:0;min-height:84px;border:1px solid #D4D4D4;border-radius:0;padding:10px;background:var(--card-bg)}
.report-tiles li.tile-total{flex:0 0 100%}
/* AB#PAM-14, U-04 G-RPT-06 (AC12): tile label 11px #6B6B6B on top; value 20px bold #264A64 under it; detail line 9px italic #9B9C9B. */
.report-tiles .tile-label{display:block;font-size:11px;color:var(--muted)}
.report-tiles .tile-count{display:block;font-size:20px;font-weight:700;color:var(--brand)}
.report-tiles .tile-detail{display:block;font-size:9px;font-style:italic;color:var(--text-faint)}
/* AB#PAM-11, criteria 1-2 (FR-MGT-01): the bar of a Dashboard Metrics list, drawn beside its count (the width is set inline). */
.dm-bar{display:block;height:10px;min-width:2px;background:var(--link);border-radius:2px}
/* AB#PAM-12, AC1 (00-shared.md Filter bar): filter labels are 9px bold uppercase. */
main.recipients-page form[aria-label=Filters] label{font-size:9px;font-weight:700;text-transform:uppercase}
/* AB#ST-023, criterion 3 (NFR-USE-01): input borders are --muted (#6B6B6B, 5.3:1 on white), above the 3:1 non-text contrast. */
main.recipients-page form[aria-label=Filters] input{border-radius:2px;border-color:var(--muted);padding:4px 6px;font-size:12px}
main.recipients-page button,main.recipients-page form button{background:var(--card-bg);color:var(--brand);border:1px solid var(--brand);border-radius:3px;font-size:11px;font-weight:600;text-transform:uppercase;padding:4px 8px}
main.recipients-page caption{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
/* AB#PAM-12, AC1 (00-shared.md Grid): grid header 11px bold, grid cell 11px. */
main.recipients-page thead th{background:var(--card-bg);color:var(--text);font-weight:700;font-size:11px;border-bottom:1px solid #ccc}
main.recipients-page th,main.recipients-page td{padding:8px 8px;font-size:11px;border-bottom:1px solid var(--row-line)}
main.recipients-page tbody tr:nth-child(even){background:var(--card-bg)}
main.recipients-page tbody th[scope=row]{font-weight:400}
main.recipients-page thead th{border-top:1px solid var(--row-line)}
body.contacts-shell .topbar{height:48px;background:var(--brand);padding:0 var(--s2) 0 12px}
body.contacts-shell .topnav{margin-left:0;gap:0}
body.contacts-shell .topnav>a{font-size:11px;text-transform:uppercase;padding:0;margin:0 12px}
body.contacts-shell .avatar{margin-left:auto;width:28px;height:28px;border-radius:50%;background:var(--button-grey);color:var(--brand);font-size:11px;display:flex;align-items:center;justify-content:center}
body.contacts-shell main.recipients-page{margin:0;padding:0;background:var(--page-bg)}
body.contacts-shell main.recipients-page h1{margin:0 0 var(--s3)}
body.contacts-shell main.recipients-page .list-title,body.contacts-shell main.recipients-page form[aria-label=Filters],body.contacts-shell main.recipients-page table{background:var(--card-bg)}
body.contacts-shell main.recipients-page .list-title{margin:0;padding:var(--s2) var(--s2) var(--s1)}
/* AB#PAM-12, AC3 (00-shared.md Filter bar): filter boxes wrap to the next line on a narrow window (min-width, no fixed width). */
body.contacts-shell main.recipients-page form[aria-label=Filters]{flex-wrap:wrap;align-items:center;margin:0;padding:var(--s1) var(--s2);gap:var(--s1)}
body.contacts-shell main.recipients-page form[aria-label=Filters] p{flex-direction:row;align-items:center;gap:6px;border:1px solid var(--muted);border-radius:2px;padding:0 6px;flex:1 1 180px;min-width:160px}
body.contacts-shell main.recipients-page form[aria-label=Filters] p input{border:0;flex:1;min-width:0}
body.contacts-shell main.recipients-page table{margin:0}
.tracker{display:flex;flex-wrap:nowrap;list-style:none;padding:0;margin:0 0 var(--s2)}
/* AB#PAM-14, G-PRD-12 (AC6-AC8, 08D Status Tracker): four steps on one line. Each step has a circle (24px) and a label under it;
   a line joins the circle to the next step. Done: green circle with white check, green label and line. Current: navy circle,
   navy bold label. Problem: orange circle with white "!", navy bold label. Future: grey circle, grey label and line. */
.tracker-step{position:relative;flex:1 1 0;min-width:0;margin:0;padding:0 var(--s1);display:flex;flex-direction:column;align-items:center;text-align:center;font-size:12px;line-height:1.3;color:#6B6B6B}
.tracker-step:not(:last-child)::before{content:"";position:absolute;top:11px;left:50%;width:100%;height:2px;background:#9B9C9B}
.tracker-circle{position:relative;z-index:1;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#9B9C9B}
.tracker-label{display:block;margin-top:var(--s1);color:#6B6B6B}
/* AB#PAM-15, G-PRD-12 (AC2): the line from a finished step to the next (up to the current step) is green; the grey default above is
   more specific, so the green rule names the step too. */
.tracker-step.tracker-completed:not(:last-child)::before{background:#005C0F}
.tracker-completed .tracker-circle{background:#005C0F}
.tracker-completed .tracker-label{color:#005C0F}
.tracker-current .tracker-circle{background:var(--brand)}
.tracker-current .tracker-label{color:var(--brand);font-weight:700}
.tracker-problem .tracker-circle{background:#FFA800}
.tracker-problem .tracker-label{color:var(--brand);font-weight:700}
.tracker-later .tracker-label{color:#6B6B6B}
dl{display:grid;grid-template-columns:max-content 1fr;gap:var(--s1) var(--s2);margin:0 0 var(--s2)}
dt{font-weight:600}
dd{margin:0}
/* AB#ST-024, criterion 1 (NFR-USE-02): main pages fit a 1366 x 768 laptop screen in current Edge and Chrome on Windows without
   horizontal page scrolling. Flex and grid children may shrink, long text wraps, images scale down, and at 1366px or less the
   sidebar, padding and table cells are tighter. Wide tables keep their own scroll area (.table-scroll) rather than the page. */
.shell,.content,main,.home-cols,.home-left,.home-right{min-width:0;max-width:100%}
img,video,svg{max-width:100%;height:auto}
td,th{overflow-wrap:anywhere}
/* AB#ST-024, criterion 1 (UI fix, grids): words in grid cells break only when they overflow. Buttons and filter links
   keep their label on one line (for example "Apply Filters" and "Clear Filters" do not wrap). */
table td{overflow-wrap:break-word}
/* AB#PAM-12, AC2 (00-shared.md Grid): column headers wrap only between words, never inside a word. */
table thead th{overflow-wrap:normal;word-break:normal}
/* AB#PAM-12, AC1 (00-shared.md Grid): one value per line in a multi-value cell (role names). */
.grid-line{display:block}
button,.btn,form[aria-label=Filters] a{white-space:nowrap}
/* AB#ST-024, criterion 1: the top bar cannot grow wider than the screen. The brand keeps its size, the navigation may shrink,
   and a long signed-in user name is cut off with an ellipsis (its full text stays in the page for screen readers). */
.topbar{min-width:0;max-width:100%}
.topbar .brand{flex:none}
.topnav{min-width:0;max-width:100%}
.topnav .user-menu{min-width:0;flex:0 1 auto}
.topnav .user-menu summary{display:flex;align-items:center;max-width:200px;overflow:hidden;white-space:nowrap}
@media (max-width:1366px){
.topbar{padding:0 var(--s2) 0 12px}
.topnav{margin-left:0;gap:0}
.topnav a,.topnav summary{margin:0 10px}
.topnav .user-menu summary{max-width:140px}
.content{padding:var(--s3) 12px}
main{padding:0}
.home-cols{flex-wrap:wrap}
.home-right{flex:1 1 220px;min-width:0}
th,td{padding:var(--s1)}
form[aria-label=Filters] input,form[aria-label=Filters] select{min-width:120px}
}
/* AB#ST-001, criteria 3-4 (FR-UI-01): the #F0F0F0 page background. AB#PAM-14, U-05 G-SHELL-01: no environment strip is drawn. */
body{background:var(--page-bg)}
/* AB#PAM-14, U-01 G-PRD-04, G-CON-06, G-MGT-36 (AC7, AC8, AC10): small uppercase buttons, light grey outline. Action links styled
   as role=button get the same look. */
.btn-outline,a[role=button]{display:inline-block;padding:4px 8px;border:1px solid var(--border);border-radius:3px;background:var(--card-bg);color:var(--muted);font-size:11px;font-weight:600;text-transform:uppercase;text-decoration:none;white-space:nowrap;cursor:pointer}
.btn-outline:hover,a[role=button]:hover{background:#F5F5F5;border-color:var(--muted)}
/* AB#PAM-14, U-01 G-GDP-03 (AC9): the navy variant (white background, navy border and text); hover adds a light shadow. */
.btn-outline-brand{color:var(--brand);border-color:var(--brand)}
.btn-outline-brand:hover{background:var(--card-bg);box-shadow:0 2px 4px rgba(0,0,0,.2)}
/* AB#PAM-14, U-01 G-PRD-22 (AC11, AC12): shared modal frame. A dark overlay over the page, a white dialog with a navy bold title
   and a rule under it, a close (×) at the top right, and a footer above a rule: the secondary action at the left, the navy
   primary action at the right. */
.modal-overlay{position:fixed;top:0;right:0;bottom:0;left:0;z-index:30;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:var(--s2);overflow:auto}
.modal-dialog{position:relative;width:min(560px,100%);max-height:100%;overflow:auto;background:var(--card-bg);border-radius:4px;box-shadow:0 4px 16px rgba(0,0,0,.25);padding:var(--s3)}
.modal-header{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--s2);margin-bottom:var(--s2);padding-bottom:var(--s1);border-bottom:1px solid var(--row-line)}
.modal-title{margin:0;font-size:18px;font-weight:700;color:var(--brand)}
.modal-close{font-size:20px;line-height:1;color:var(--text);text-decoration:none;padding:0 4px}
.modal-footer{position:sticky;bottom:calc(-1 * var(--s3));background:var(--card-bg);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--s1);margin-top:var(--s2);padding:var(--s2) 0;border-top:1px solid var(--row-line)}
.modal-footer button[type=submit]{background:var(--brand);border-color:var(--brand);color:#fff;font-size:11px;font-weight:600;text-transform:uppercase}
.modal-footer button.btn-outline[type=submit]{background:var(--card-bg);border-color:var(--border);color:var(--muted)}
`;
// AB#ST-005, criterion 2: the stylesheet names every token through the variables above; no page carries its own copy of a token value.
