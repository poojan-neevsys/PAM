import type { CSSProperties, ReactElement, ReactNode } from 'react';

// AB#ST-026, criterion 1 (NFR-USE-04): the filter select and the metric tile shared by every page that has a filter or a tile.
// Home, the Payment Requests Queue, the Recipients grid and the Grants metric tiles all draw them from here, so they look and
// behave the same. The grid badges are the shared AlertBadges (PaymentRequestsQueue.tsx).

export interface GridFilterOption {
  value: string;
  label: string;
}

type GridFilterSelectProps = {
  // The id of the select (its label points at it).
  id: string;
  name: string;
  label: string;
  options: GridFilterOption[];
  // AB#PAM-11, criterion 6 (AC6): a search box above the list that narrows the options as the user types (people filters).
  // AB#PAM-14, AC5: only a filter flagged search has the search box (short lists have none).
  search?: boolean;
  // AB#PAM-15, G-MGT-28 (AC1): a single select with no "All" choice (the User Logins Status choices are the statuses only).
  noAll?: boolean;
} & (
  // Multi-select: a checklist of selected values, no "All" choice (nothing selected means the filter is not applied).
  | { multiple: true; selected: string[] }
  // Single select: the selected value; the first choice is "All" (value '').
  | { multiple?: false; selected: string }
);

// AB#ST-006, criterion 1 and FR-UI-02 (00-shared.md, Filter bar): the look of one filter box. A 1px #D4D4D4 border, 28px high,
// the label in 9px bold UPPERCASE #222222, a " | " divider, the value, "Any" in italic #9B9C9B when nothing is selected,
// and a caret at the right edge. Styles are classes because the select's markup is fixed by the filter tests.
// AB#PAM-12, criterion 2: a multi-select is one line too; its checklist opens below it (a native details element, no listbox).
// AB#PAM-14, criteria 3-5 and 8: the option rows (28px, 12px text, faint check, hover box, navy picked row), the search field
// with a magnifier, the keyword placeholder in italic grey, the SEARCH button outside the keyword box, and the Saved filters menu.
const FILTER_BAR_CSS = `.pam-filter-box{display:flex;align-items:center;position:relative;flex:1 1 180px;min-width:0;height:28px;box-sizing:border-box;border:1px solid #D4D4D4;background:#FFFFFF;padding:0 6px 0 8px;font-family:inherit;font-size:9px;font-weight:700;text-transform:uppercase;color:#222222;}
.pam-filter-box>label,.pam-filter-box .pam-filter-label{flex:none;white-space:nowrap;line-height:26px;}
.pam-filter-box .pam-filter-divider{flex:none;white-space:pre;font-size:11px;font-weight:400;text-transform:none;line-height:26px;color:#222222;}
.pam-filter-box .pam-filter-value{position:relative;flex:1 1 auto;min-width:0;height:100%;display:flex;align-items:center;overflow:hidden;}
.pam-filter-box select{width:100%;min-width:0;height:100%;border:0;background:transparent;font-family:inherit;font-size:11px;font-weight:700;text-transform:none;color:#222222;padding:0;appearance:none;-webkit-appearance:none;text-overflow:ellipsis;}
.pam-filter-box[data-empty="true"] select{color:transparent;}
.pam-filter-box select option{color:#222222;}
.pam-filter-box[data-empty="true"] .pam-filter-text{display:none;}
.pam-filter-box[data-empty="true"] .pam-filter-clear{display:none;}
.pam-filter-box[data-empty="false"] .pam-filter-any{display:none;}
.pam-filter-box .pam-filter-any{position:absolute;left:0;top:50%;transform:translateY(-50%);font-size:11px;font-style:italic;font-weight:400;text-transform:none;color:#9B9C9B;pointer-events:none;white-space:nowrap;}
.pam-filter-box .pam-filter-clear{flex:none;width:14px;height:14px;margin-left:4px;padding:0;border:0;border-radius:50%;background:#6B6B6B;color:#FFFFFF;font-size:9px;line-height:14px;text-align:center;cursor:pointer;}
.pam-filter-caret{flex:none;width:0;height:0;margin-left:4px;border:4px solid transparent;border-top:5px solid #222222;border-bottom:0;pointer-events:none;}
.pam-filter-box[data-multiple="true"]{padding:0;}
.pam-filter-details{position:static;flex:1 1 auto;min-width:0;height:100%;}
.pam-filter-summary{display:flex;align-items:center;height:100%;padding:0 6px 0 8px;cursor:pointer;list-style:none;min-width:0;}
.pam-filter-summary::-webkit-details-marker{display:none;}
.pam-filter-summary .pam-filter-value{flex:1 1 auto;}
.pam-filter-summary .pam-filter-text{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;font-weight:700;text-transform:none;color:#222222;}
.pam-filter-panel{position:absolute;top:100%;left:-1px;min-width:calc(100% + 2px);width:max-content;max-width:600px;z-index:20;box-sizing:border-box;padding:6px;background:#FFFFFF;border:1px solid #D4D4D4;box-shadow:0 2px 6px rgba(0,0,0,0.15);font-size:11px;font-weight:400;text-transform:none;}
.pam-filter-search{position:relative;margin:0 0 4px;}
.pam-filter-search svg{position:absolute;left:7px;top:50%;transform:translateY(-50%);color:#264A64;pointer-events:none;}
.pam-filter-search input[type="search"]{width:100%;box-sizing:border-box;height:24px;margin:0;padding:0 6px 0 24px;border:1px solid #D4D4D4;background:#FFFFFF;font-family:inherit;font-size:11px;color:#222222;}
.pam-filter-search input:focus{outline:none;border-color:#264A64;}
.pam-filter-search input::placeholder{font-style:italic;color:#9B9C9B;opacity:1;}
.pam-filter-search input::placeholder,.pam-keyword-input::placeholder{font-style:italic;color:#9B9C9B;opacity:1;}
.pam-filter-list{max-height:308px;overflow-y:auto;scrollbar-width:thin;}
.pam-filter-option{position:relative;display:flex;align-items:center;gap:6px;box-sizing:border-box;height:28px;padding:0 6px;border:1px solid transparent;font-size:12px;line-height:26px;color:#222222;white-space:nowrap;cursor:pointer;}
.pam-filter-option:hover{background:#F2F2F2;border-color:#D4D4D4;}
.pam-filter-option:focus-within{outline:1px dotted #264A64;outline-offset:-2px;}
.pam-filter-option input[type="checkbox"]{position:absolute;width:1px;height:1px;margin:0;opacity:0;pointer-events:none;}
.pam-filter-option .pam-filter-check{flex:none;width:12px;font-size:12px;color:#BFBFBF;text-align:center;}
.pam-filter-option:has(input:checked){background:#264A64;border-color:#264A64;color:#FFFFFF;}
.pam-filter-option:has(input:checked) .pam-filter-check{color:#FFFFFF;}
.pam-filter-option[hidden]{display:none;}
form[aria-label] input.pam-keyword-input.pam-keyword-input{flex:1 1 auto;width:auto;min-width:130px;padding:0;border:0;outline:none;background:transparent;font-family:inherit;font-size:11px;color:#222222;}
form[aria-label=Filters]:has(>.pam-filter-row){row-gap:0;}
form[aria-label=Filters]>.pam-filter-row{flex:0 0 100%;}
.pam-filter-row[style*="--boxes"]{grid-template-columns:minmax(234px,1fr) repeat(var(--boxes),minmax(0,1fr)) minmax(108px,max-content)!important;}
@media (max-width:1700px){
.report-main .pam-filter-row:is([style*="--boxes:4"],[style*="--boxes:5"]){--boxes:3!important;}
.report-main .pam-filter-row:is([style*="--boxes:4"],[style*="--boxes:5"])>div{grid-area:auto!important;}
.report-main .pam-filter-row:is([style*="--boxes:4"],[style*="--boxes:5"])>div:last-child{grid-area:1/5/span 3!important;align-self:start;}
}
.pam-filter-menu>summary{list-style:none;}
.pam-filter-menu>summary::-webkit-details-marker{display:none;}
.pam-date-panel{display:flex;gap:8px;padding:8px;background:#F0F0F0;}
form .pam-date-cal{display:block;margin:0;width:270px;box-sizing:border-box;padding:8px;border:1px solid #D4D4D4;background:#FFFFFF;}
.pam-date-input{display:flex;align-items:center;height:28px;box-sizing:border-box;padding:0 8px;border:1px solid #D4D4D4;font-size:9px;font-weight:700;text-transform:uppercase;}
.pam-date-input:focus-within{border-color:#264A64;}
form .pam-date-cal .pam-date-input input{flex:1 1 auto;min-width:0;height:100%;padding:0;border:0;outline:none;background:transparent;font-family:inherit;font-size:11px;font-weight:400;text-transform:none;}
.pam-date-input input::placeholder{font-style:italic;color:#9B9C9B;opacity:1;}
.pam-date-head{display:flex;align-items:center;gap:6px;margin:8px 0;}
form .pam-date-cal .pam-date-head select{flex:1 1 0;min-width:0;height:26px;padding:0 4px;border:1px solid #D4D4D4;appearance:auto;font-weight:400;color:#222222;}
.pam-date-cal button{padding:0;border:0;border-radius:0;background:transparent;font-family:inherit;font-size:11px;font-weight:400;color:#222222;cursor:pointer;}
.pam-date-cal .pam-date-head button{flex:none;width:24px;height:26px;font-size:16px;color:#264A64;}
.pam-date-grid{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;}
.pam-date-grid span{font-size:9px;font-weight:700;line-height:24px;}
.pam-date-grid button{height:26px;}
.pam-date-grid button:hover{background:#F2F2F2;}
.pam-date-grid button.pam-date-other{color:#9B9C9B;}
.pam-date-grid button.pam-date-today{background:#E9E9E9;font-weight:700;}
.pam-date-grid button[aria-pressed="true"]{background:#264A64;color:#FFFFFF;}
.pam-date-footer{display:flex;justify-content:space-between;margin-top:6px;}
.pam-date-cal .pam-date-footer button{font-size:10px;font-weight:700;color:#264A64;}`;

// AB#PAM-14, AC5 / G-HOME-21 / G-PRQ-12: the portfolio label "ACRONYM - FULL NAME" (lov/portfolios.csv full_name), keyed by the stored name.
export const PORTFOLIO_LABELS: Record<string, string> = {
  'COMMUNITY STRENGTHENING': 'CSG - COMMUNITY STRENGTHENING',
  'ECONOMIC INDEPENDENCE': 'EIG - ECONOMIC INDEPENDENCE',
  'FAMILY PROTECTION & RESILIENCE': 'FPR - FAMILY PROTECTION & RESILIENCE',
  'HEALTH PROMOTION': 'HPG - HEALTH PROMOTION',
  'SCHOOL READINESS': 'SR - SCHOOL READINESS',
};

// The label of a portfolio value (the value itself when it is not in the list).
export function portfolioLabel(value: string): string {
  return Object.prototype.hasOwnProperty.call(PORTFOLIO_LABELS, value) ? PORTFOLIO_LABELS[value] : value;
}

// AB#PAM-14, AC6 / G-HOME-22 / G-PRQ-13: Region 1, Region 2, ... Region 10 (numeric order, not text order).
const NATURAL_ORDER = new Intl.Collator(undefined, { numeric: true });
export function naturalCompare(a: string, b: string): number {
  return NATURAL_ORDER.compare(a, b);
}

// AB#PAM-14, G-HOME-23 / G-HOME-28: the Program Office values in Appian order (value = stored name, label = lov/program-offices.csv
// full_name).
export const PROGRAM_OFFICE_OPTIONS: GridFilterOption[] = [
  { value: 'NATIVE AMERICANS', label: 'ANA - NATIVE AMERICANS' },
  { value: "CHILDREN'S BUREAU", label: "CB - CHILDREN'S BUREAU" },
  { value: 'EARLY CHILDHOOD DEVELOPMENT', label: 'ECD - EARLY CHILDHOOD DEVELOPMENT' },
  { value: 'FAMILY AND YOUTH SERVICES', label: 'FYSB - FAMILY AND YOUTH SERVICES' },
  { value: 'CHILD CARE', label: 'OCC - CHILD CARE' },
  { value: 'COMMUNITY SERVICES', label: 'OCS - COMMUNITY SERVICES' },
  { value: 'CHILD SUPPORT SERVICES', label: 'OCSS - CHILD SUPPORT SERVICES' },
  { value: 'OFFICE OF FAMILY ASSISTANCE', label: 'OFA - OFFICE OF FAMILY ASSISTANCE' },
  { value: 'FAMILY VIOLENCE PREVENTION AND SERVICES', label: 'OFVPS - FAMILY VIOLENCE PREVENTION AND SERVICES' },
  { value: 'HEAD START', label: 'OHS - HEAD START' },
  { value: 'OFFICE OF HUMAN SERVICES EMERGENCY PREPAREDNESS AND RESPONSE', label: 'OHSEPR - OFFICE OF HUMAN SERVICES EMERGENCY PREPAREDNESS AND RESPONSE' },
  { value: 'OFFICE ON TRAFFICKING IN PERSONS', label: 'OTIP - OFFICE ON TRAFFICKING IN PERSONS' },
  { value: 'PLANNING, RESEARCH, EVALUATION AND ADMIN', label: 'OPRE - PLANNING, RESEARCH, EVALUATION AND ADMIN' },
  { value: 'REFUGEE RESETTLEMENT', label: 'ORR - REFUGEE RESETTLEMENT' },
];

// The label of a program office, "OHS - HEAD START" (the value itself when it is not in the list).
export function programOfficeLabel(value: string): string {
  return PROGRAM_OFFICE_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

// AB#PAM-14, AC7 / G-HOME-28: the Home ALERT values in Appian display order. Values not in this list follow, alphabetically.
export const ALERT_DISPLAY_ORDER: string[] = [
  'Carryover Available',
  'Closeout Past Due',
  'Closeout Ready',
  'Closeout Period',
  'Full Drawdown 120 Days',
  'Full Draw 120 Days',
  'No Drawdown 180+ Days',
  'No Draw 180+ Days',
  'No Drawdown 120 Days',
  'No Draw 120 Days',
  'No Drawdown 90 Days',
  'No Draw 90 Days',
  'NCC Past End Date',
  'NCC 30 Days Until Close',
  'NCC 90 Days Until Close',
];

// The sort rank of an alert value in a display order (values not in the order rank after it).
export function rankIn(order: string[], value: string): number {
  const i = order.indexOf(value);
  return i === -1 ? order.length : i;
}

// AB#PAM-14, G-HOME-29: the two calendars of a date range filter. Each .pam-date-cal keeps its date (yyyy-mm-dd) in a hidden input;
// its days are drawn when the panel opens. Picking a day, typing m/d/yyyy, TODAY or CLEAR sets the date and submits the form.
// Installed once per page, like the scripts below.
const FILTER_DATE_SCRIPT = `(function(){if(window.pamFilterDate)return;window.pamFilterDate=true;
function iso(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
function valueOf(c){return c.querySelector('[data-date-value]');}
function set(c,v){valueOf(c).value=v;c.closest('form').requestSubmit();}
function draw(c,y,m){var first=new Date(y,m,1);y=first.getFullYear();m=first.getMonth();
var ys=c.querySelector('[data-date-year]');ys.textContent='';for(var n=y-10;n<=y+10;n++)ys.add(new Option(n,n,false,n===y));
c.querySelector('[data-date-month]').value=m;
var g=c.querySelector('[data-date-days]');g.textContent='';
for(var i=0;i<42;i++){var d=new Date(y,m,1-first.getDay()+i),b=document.createElement('button');b.type='button';b.textContent=d.getDate();
b.setAttribute('data-date-day',iso(d));b.setAttribute('aria-label',d.toDateString());b.setAttribute('aria-pressed',iso(d)===valueOf(c).value);
b.className=(d.getMonth()!==m?'pam-date-other ':'')+(iso(d)===iso(new Date())?'pam-date-today':'');g.appendChild(b);}}
function shown(c,step){draw(c,+c.querySelector('[data-date-year]').value,+c.querySelector('[data-date-month]').value+step);}
document.addEventListener('toggle',function(e){if(!e.target.open)return;e.target.querySelectorAll('.pam-date-cal').forEach(function(c){
var v=valueOf(c).value,d=v?new Date(v+'T00:00'):new Date();draw(c,d.getFullYear(),d.getMonth());});},true);
document.addEventListener('click',function(e){var b=e.target.closest?e.target.closest('.pam-date-cal button'):null;if(!b)return;var c=b.closest('.pam-date-cal');
if(b.hasAttribute('data-date-step'))shown(c,+b.getAttribute('data-date-step'));
else set(c,b.hasAttribute('data-date-today')?iso(new Date()):b.getAttribute('data-date-day')||'');});
document.addEventListener('change',function(e){var t=e.target,c=t.closest?t.closest('.pam-date-cal'):null;if(!c)return;
if(t.tagName==='SELECT'){shown(c,0);return;}
var p=/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/.exec(t.value.trim()),d=p&&new Date(+p[3],p[1]-1,+p[2]);
if(t.value.trim()===''){set(c,'');return;}
var ok=d&&d.getMonth()===p[1]-1;t.setCustomValidity(ok?'':'Enter a date as mm/dd/yyyy.');if(ok)set(c,iso(d));else t.reportValidity();});
})();`;

// AB#ST-006, criterion 2: the clear icon on a selected value. It empties the filter and submits the form it belongs to (the
// queue's own submit handler keeps the page in step). Installed once per page: the guard stops a second copy from adding a
// second listener. A multi-select is a details element: its checkboxes are cleared (AB#PAM-12, criterion 2).
const FILTER_CLEAR_SCRIPT = `(function(){if(window.pamFilterClear)return;window.pamFilterClear=true;document.addEventListener('click',function(e){var t=e.target;var b=t&&t.closest?t.closest('[data-filter-clear]'):null;if(!b)return;e.preventDefault();var s=document.getElementById(b.getAttribute('data-filter-clear'));if(!s)return;if(s.tagName==='DETAILS'){var cb=s.querySelectorAll('input[type=checkbox]');for(var i=0;i<cb.length;i++)cb[i].checked=false;var di=s.querySelectorAll('[data-date-value]');for(var k=0;k<di.length;k++)di[k].value='';}else if(s.multiple){for(var j=0;j<s.options.length;j++)s.options[j].selected=false;}else{s.value='';}var f=s.form||(s.closest?s.closest('form'):null);if(f){if(f.requestSubmit)f.requestSubmit();else f.submit();}});})();`;

// AB#ST-026, criterion 1: the one filter select of the pages. Single-valued filters (Home) show an "All" choice first;
// multi-valued filters (the queue and the Recipients grid) list their values in a checklist.
// AB#ST-006, criteria 1-2: the select is drawn as a bordered filter box with its label, an "Any" placeholder and a clear icon.
// AB#PAM-11, criterion 6 (AC6): narrows the options of a filter list with a search box (hides the options that do not contain the text).
// AB#PAM-12, criterion 2: the same search narrows a checklist's options (elements marked data-filter-option).
// Installed once per page, like FILTER_CLEAR_SCRIPT. The search box has no name, so it is not sent with the form.
const FILTER_SEARCH_SCRIPT = `(function(){if(window.pamFilterSearch)return;window.pamFilterSearch=true;document.addEventListener('input',function(e){var t=e.target;var sid=t&&t.getAttribute?t.getAttribute('data-filter-search'):null;if(!sid)return;var s=document.getElementById(sid);if(!s)return;var q=(t.value||'').trim().toLowerCase();var items=s.options?s.options:s.querySelectorAll('[data-filter-option]');for(var i=0;i<items.length;i++){var o=items[i];var txt=(o.text||o.textContent||'').toLowerCase();o.hidden=q!==''&&txt.indexOf(q)<0;}});})();`;

// AB#PAM-12, criterion 1 and 2: when a checkbox changes, the box shows the checked values (cut with an ellipsis), or "Any"
// when none is checked, and the clear icon follows.
// AB#PAM-14, criterion 9 (AC9) and G-PRQ-07 / G-GRT-12 / G-REC-10: picking or unpicking a value submits the filter form at once
// (no Apply button). A single select (the "All" choice) applies at once too.
// Installed once per page, like the scripts above.
const FILTER_UPDATE_SCRIPT = `(function(){if(window.pamFilterUpdate)return;window.pamFilterUpdate=true;function sub(f){if(!f)return;if(f.requestSubmit)f.requestSubmit();else f.submit();}document.addEventListener('change',function(e){var t=e.target;if(!t||!t.closest)return;if(t.tagName==='SELECT'){var sb=t.closest('.pam-filter-box');if(sb&&sb.getAttribute('data-multiple')!=='true')sub(t.form);return;}if(t.type==='radio'&&t.closest('[data-filter-radios]')){sub(t.form);return;}if(t.type!=='checkbox')return;var d=t.closest('details.pam-filter-details');if(!d||!d.parentNode)return;var box=d.parentNode;var cbs=d.querySelectorAll('input[type=checkbox]');var names=[];for(var i=0;i<cbs.length;i++){if(cbs[i].checked)names.push(cbs[i].getAttribute('data-filter-label')||cbs[i].value);}box.setAttribute('data-empty',names.length?'false':'true');var txt=d.querySelector('.pam-filter-text');if(txt)txt.textContent=names.join(', ');sub(t.form);});})();`;

// AB#PAM-14, criterion 6 (AC6) / G-PRQ-09 and G-HOME-10: the magnifier icon (an SVG, not a text glyph).
// Of a longer checklist only the checked options are drawn with the page (thousands of boxes per page take seconds to load). The
// script draws them all the first time the list opens, from the values in the page (a text, or [value, label] when they differ).
const LONG_LIST = 100;
const FILTER_LAZY_SCRIPT = `(function(){if(window.pamFilterLazy)return;window.pamFilterLazy=true;document.addEventListener('toggle',function(e){if(!e.target.open)return;var data=e.target.querySelector('[data-filter-values]');if(!data)return;
var list=data.parentNode,model=list.querySelector('template').content.firstElementChild,picked={};list.querySelectorAll('input:checked').forEach(function(c){picked[c.value]=true;});
var all=document.createDocumentFragment();JSON.parse(data.textContent).forEach(function(x){var v=Array.isArray(x)?x[0]:x,l=Array.isArray(x)?x[1]:x,o=model.cloneNode(true),c=o.querySelector('input');c.value=v;c.setAttribute('data-filter-label',l);c.checked=picked[v]===true;o.lastElementChild.textContent=l;all.appendChild(o);});
list.textContent='';list.appendChild(all);},true);})();`;

function FilterOption({ name, option, checked }: { name: string; option: GridFilterOption; checked: boolean }) {
  return (
    <label className="pam-filter-option" data-filter-option>
      <input type="checkbox" name={name} value={option.value} data-filter-label={option.label} defaultChecked={checked} />
      <span className="pam-filter-check" aria-hidden="true">&#x2713;</span>
      <span>{option.label}</span>
    </label>
  );
}

function MagnifierIcon({ size = 12 }: { size?: number }) {
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" style={{ flex: 'none' }}>
      <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M15.5 15.5L21 21" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

// AB#PAM-14, G-HOME-11: the Export icon, a download arrow onto a tray.
function DownloadIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24">
      <path d="M12 3v12M6.5 10L12 15.5 17.5 10M3 16v5h18v-5" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}

// AB#PAM-14, criteria 5-6 (G-PRQ-11, G-GRT-20, G-REC-20): the search box of a long list, a magnifier and the placeholder "Search".
function FilterSearchField({ filterId, label }: { filterId: string; label: string }) {
  return (
    <div className="pam-filter-search">
      <MagnifierIcon />
      <input
        type="search"
        data-filter-search={filterId}
        aria-label={`Search ${label}`}
        placeholder="Search"
      />
    </div>
  );
}

export function GridFilterSelect(props: GridFilterSelectProps) {
  const { id, name, label } = props;
  // G-HOME-21, G-HOME-23: every Portfolio and Program Office list shows "ACRONYM - FULL NAME"; the value sent is the stored name.
  const labelOf = { portfolio: portfolioLabel, 'program office': programOfficeLabel }[label.toLowerCase()];
  const options = labelOf ? props.options.map((o) => ({ ...o, label: labelOf(o.value) })) : props.options;
  const empty = props.multiple ? props.selected.length === 0 : props.selected === '';

  if (props.multiple) {
    // AB#PAM-12, criterion 2: one line (label, selected values cut with an ellipsis or "Any", clear icon, caret); the
    // checklist opens below it (with its search box only when the filter is flagged search). Checked boxes submit the same
    // name/value pairs a multi-select did.
    const chosen = props.selected;
    const long = options.length > LONG_LIST;
    const chosenText = options.filter((o) => chosen.includes(o.value)).map((o) => o.label).join(', ');
    return (
      <div className="pam-filter-box" data-empty={empty ? 'true' : 'false'} data-multiple="true">
        <style dangerouslySetInnerHTML={{ __html: FILTER_BAR_CSS }} />
        <details id={id} className="pam-filter-details">
          <summary className="pam-filter-summary">
            <span className="pam-filter-label">{label}</span>
            <span className="pam-filter-divider" aria-hidden="true">{' | '}</span>
            <span className="pam-filter-value">
              <span className="pam-filter-any" aria-hidden="true">Any</span>
              <span className="pam-filter-text">{chosenText}</span>
            </span>
            <button type="button" className="pam-filter-clear" data-filter-clear={id} aria-label={`Clear ${label}`}>
              &#x2715;
            </button>
            <span className="pam-filter-caret" aria-hidden="true" />
          </summary>
          <div className="pam-filter-panel">
            {props.search && <FilterSearchField filterId={id} label={label} />}
            <div className="pam-filter-list">
              {options
                .filter((o) => !long || chosen.includes(o.value))
                .map((o) => <FilterOption key={o.value} name={name} option={o} checked={chosen.includes(o.value)} />)}
              {long && (
                <>
                  <template><FilterOption name={name} option={{ value: '', label: '' }} checked={false} /></template>
                  <script
                    type="application/json"
                    data-filter-values
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(options.map((o) => (o.label === o.value ? o.value : [o.value, o.label]))).replace(/</g, '\\u003c') }}
                  />
                </>
              )}
            </div>
          </div>
        </details>
        <script dangerouslySetInnerHTML={{ __html: FILTER_CLEAR_SCRIPT }} />
        {props.search && <script dangerouslySetInnerHTML={{ __html: FILTER_SEARCH_SCRIPT }} />}
        {long && <script dangerouslySetInnerHTML={{ __html: FILTER_LAZY_SCRIPT }} />}
        <script dangerouslySetInnerHTML={{ __html: FILTER_UPDATE_SCRIPT }} />
      </div>
    );
  }

  const select = (
    <select id={id} name={name} defaultValue={props.selected}>
      {!props.noAll && <option value="">All</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
  return (
    <div className="pam-filter-box" data-empty={empty ? 'true' : 'false'} data-multiple="false">
      <style dangerouslySetInnerHTML={{ __html: FILTER_BAR_CSS }} />
      <label htmlFor={id}>{label}</label>
      <span className="pam-filter-divider" aria-hidden="true">{' | '}</span>
      <span className="pam-filter-value">
        {empty && <span className="pam-filter-any" aria-hidden="true">Any</span>}
        {select}
      </span>
      {!empty && (
        <button type="button" className="pam-filter-clear" data-filter-clear={id} aria-label={`Clear ${label}`}>
          &#x2715;
        </button>
      )}
      <span className="pam-filter-caret" aria-hidden="true" />
      <script dangerouslySetInnerHTML={{ __html: FILTER_CLEAR_SCRIPT }} />
      <script dangerouslySetInnerHTML={{ __html: FILTER_UPDATE_SCRIPT }} />
    </div>
  );
}

// AB#PAM-14, AC2 (U-03, G-RPT-03): one grid per filter block, so the boxes of every row share its columns. The last column holds the
// icon buttons (row one). FILTER_BAR_CSS keeps the first column wide enough for the search box (--boxes: the columns after it).
export function filterRowStyle(columns: number): CSSProperties {
  return {
    display: 'grid',
    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr)) minmax(128px, max-content)`,
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
    ...(columns > 1 ? { '--boxes': columns - 1 } : {}),
  } as CSSProperties;
}

// The rows of a filter form: the cells in order (the search box first), `columns` per row, then the icon buttons.
export function FilterRows({ columns, cells, icons }: { columns: number; cells: ReactNode[]; icons: ReactElement }) {
  return (
    <div className="pam-filter-row" style={filterRowStyle(columns)}>
      {cells.map((cell, i) => (
        <div key={i} style={{ gridRow: Math.floor(i / columns) + 1, gridColumn: (i % columns) + 1, minWidth: 0 }}>{cell}</div>
      ))}
      {icons}
    </div>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// A yyyy-mm-dd date as M/D/YYYY ('' when blank).
function usDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return d ? `${m}/${d}/${y}` : '';
}

// AB#PAM-14, U-07 G-PRQ-27 (AC9), G-HOME-29: a date range filter in one filter box, "LABEL | Any - Any" when empty. It opens a panel
// with a FROM and a TO calendar (FILTER_DATE_SCRIPT). The two dates are inclusive and each keeps its own name for the query string.
export function FilterDateRange({
  label, fromId, fromName, from, toId, toName, to,
}: {
  label: string;
  fromId: string;
  fromName: string;
  from: string;
  toId: string;
  toName: string;
  to: string;
}) {
  const empty = from === '' && to === '';
  const id = `${fromId}-range`;
  return (
    <div className="pam-filter-box" data-empty={empty ? 'true' : 'false'} data-multiple="true">
      <style dangerouslySetInnerHTML={{ __html: FILTER_BAR_CSS }} />
      <details id={id} className="pam-filter-details">
        <summary className="pam-filter-summary">
          <span className="pam-filter-label">{label}</span>
          <span className="pam-filter-divider" aria-hidden="true">{' | '}</span>
          <span className="pam-filter-value">
            <span className="pam-filter-any" aria-hidden="true">Any - Any</span>
            <span className="pam-filter-text">{`${usDate(from) || 'Any'} - ${usDate(to) || 'Any'}`}</span>
          </span>
          <button type="button" className="pam-filter-clear" data-filter-clear={id} aria-label={`Clear ${label}`}>&#x2715;</button>
          <span className="pam-filter-caret" aria-hidden="true" />
        </summary>
        <div className="pam-filter-panel pam-date-panel">
          {[
            { side: 'From', inputId: fromId, name: fromName, value: from },
            { side: 'To', inputId: toId, name: toName, value: to },
          ].map((c) => (
            <div key={c.side} className="pam-date-cal" role="group" aria-label={`${label} ${c.side.toLowerCase()}`}>
              <input type="hidden" name={c.name} defaultValue={c.value} data-date-value />
              <label className="pam-date-input">
                {c.side}
                <span className="pam-filter-divider" aria-hidden="true">{' | '}</span>
                <input id={c.inputId} type="text" placeholder="mm/dd/yyyy" defaultValue={usDate(c.value)} />
              </label>
              <div className="pam-date-head">
                <button type="button" data-date-step="-1" aria-label="Previous month">&#x2039;</button>
                <select data-date-month aria-label="Month">
                  {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
                </select>
                <select data-date-year aria-label="Year" />
                <button type="button" data-date-step="1" aria-label="Next month">&#x203A;</button>
              </div>
              <div className="pam-date-grid" aria-hidden="true">
                {WEEKDAYS.map((d) => <span key={d}>{d.toUpperCase()}</span>)}
              </div>
              <div className="pam-date-grid" data-date-days />
              <div className="pam-date-footer">
                <button type="button" data-date-today>TODAY</button>
                <button type="button">CLEAR</button>
              </div>
            </div>
          ))}
        </div>
      </details>
      <script dangerouslySetInnerHTML={{ __html: FILTER_CLEAR_SCRIPT }} />
      <script dangerouslySetInnerHTML={{ __html: FILTER_DATE_SCRIPT }} />
    </div>
  );
}

// AB#ST-006, criteria 1-2 (00-shared.md, Filter bar) / AB#PAM-14, criteria 7-8 (G-HOME-10, G-PRQ-09): the keyword box is a
// bordered input with a magnifier and the italic grey placeholder "Search using keywords...". The SEARCH button sits outside
// the box (white, navy border and text). The keyword travels as the "keyword" query parameter unless the page names it otherwise (name).
export function FilterSearchBox({ id, value, name = 'keyword', style }: { id: string; value: string; name?: string; style?: CSSProperties }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 240px', ...style }}>
      <style>{FILTER_BAR_CSS}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 auto', height: 28, boxSizing: 'border-box', border: '1px solid #D4D4D4', background: '#FFFFFF', padding: '0 6px', color: '#264A64' }}>
        <MagnifierIcon />
        <input
          id={id}
          type="search"
          name={name}
          defaultValue={value}
          placeholder="Search using keywords..."
          aria-label="Search using keywords"
          className="pam-keyword-input"
        />
      </div>
      <button
        type="submit"
        style={{ flex: 'none', height: 28, padding: '0 10px', boxSizing: 'border-box', border: '1px solid #264A64', background: '#FFFFFF', color: '#264A64', fontFamily: 'inherit', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', cursor: 'pointer' }}
      >
        SEARCH
      </button>
    </div>
  );
}

// AB#ST-006, criteria 1-3 (00-shared.md, Filter bar): the square 28px icon buttons at the end of the first filter row.
// Export, Saved filters and Refresh are links with ids `${idPrefix}-export`, `${idPrefix}-saved-filters` and
// `${idPrefix}-refresh`. A button is left out when its href is not given (a page with no export omits Export).
// AB#PAM-12, criterion 2 (U-01b, AC2): the group takes the last column of the filter grid, first row (see filterRowStyle).
const FILTER_ICON_GROUP_STYLE: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', flex: 'none', gridColumn: '-2 / -1', gridRow: 1,
};
const FILTER_ICON_BUTTON_STYLE: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative', flex: 'none',
  width: 28, height: 28, boxSizing: 'border-box', border: '1px solid #D4D4D4', background: '#FFFFFF', color: '#264A64',
  fontSize: 13, textDecoration: 'none',
};
const SR_ONLY_STYLE: CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };
// AB#PAM-14, criterion 13-14 (G-PRQ-15, G-GRT-21, G-REC-21, G-CON-13): the Saved filters menu items.
const MENU_ITEM_STYLE: CSSProperties = {
  display: 'block', padding: '5px 10px', fontSize: 11, color: '#222222', textDecoration: 'none', whiteSpace: 'nowrap',
  fontFamily: 'inherit',
};

export function FilterIconButtons({
  idPrefix, exportHref, exportLabel = 'Export to Excel', savedFiltersHref, savedFilterItems = [], clearHref, saveAsHref, refreshHref, style,
}: {
  idPrefix: string;
  // AB#PAM-14, U-07 G-PRQ-04: a page with fewer boxes in row one (the queue) places the group in the next free column.
  style?: CSSProperties;
  exportHref?: string;
  // The label of the Export link (its accessible name), for example "Export payment requests to Excel".
  exportLabel?: string;
  // AB#PAM-14, criterion 13-14: the Manage My Filters link (shown in the Saved filters menu when given).
  savedFiltersHref?: string;
  // AB#PAM-14, criterion 14: the user's saved filters, listed at the top of the Saved filters menu (each applies its filter).
  savedFilterItems?: { id: number; name: string; href: string; isDefault: boolean }[];
  // AB#PAM-14, criterion 14: the Clear Filters and Save Filters As… items of the Saved filters menu (shown when given).
  clearHref?: string;
  saveAsHref?: string;
  refreshHref?: string;
}) {
  const showMenu = savedFiltersHref !== undefined || clearHref !== undefined || saveAsHref !== undefined || savedFilterItems.length > 0;
  return (
    <div style={{ ...FILTER_ICON_GROUP_STYLE, ...style }}>
      <style>{FILTER_BAR_CSS}</style>
      {exportHref !== undefined && (
        <a id={`${idPrefix}-export`} href={exportHref} aria-label={exportLabel} title="Export to Excel" style={FILTER_ICON_BUTTON_STYLE}>
          <DownloadIcon />
          <span style={SR_ONLY_STYLE}>Export</span>
        </a>
      )}
      {showMenu && (
        // AB#PAM-14, criteria 13-14 (02-payment-requests.md, "Saved filters (funnel with caret)"): a 28px square funnel with a
        // small caret; clicking it opens the menu (Clear Filters, Save Filters As…, Manage My Filters).
        <details className="pam-filter-menu" style={{ position: 'relative', flex: 'none' }}>
          <summary
            id={`${idPrefix}-saved-filters`}
            aria-label="Saved filters"
            title="Saved filters"
            style={{ ...FILTER_ICON_BUTTON_STYLE, gap: 2, cursor: 'pointer' }}
          >
            <svg aria-hidden="true" focusable="false" width="13" height="13" viewBox="0 0 24 24">
              <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" fill="currentColor" />
            </svg>
            <span className="pam-filter-caret" aria-hidden="true" style={{ marginLeft: 0 }} />
          </summary>
          <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 20, marginTop: 2, minWidth: 180, padding: '4px 0', background: '#FFFFFF', border: '1px solid #D4D4D4', boxShadow: '0 2px 6px rgba(0,0,0,0.15)' }}>
            {savedFilterItems.map((f) => (
              <a key={f.id} href={f.href} className="saved-filter" style={MENU_ITEM_STYLE}>
                {f.name}
                {f.isDefault ? ' (default)' : ''}
              </a>
            ))}
            {clearHref !== undefined && (
              <a id={`${idPrefix}-clear-filters`} href={clearHref} style={MENU_ITEM_STYLE}>Clear Filters</a>
            )}
            {saveAsHref !== undefined && (
              <a id={`${idPrefix}-save-as`} href={saveAsHref} style={MENU_ITEM_STYLE}>Save Filters As…</a>
            )}
            {savedFiltersHref !== undefined && (
              <a id={`${idPrefix}-manage-filters`} href={savedFiltersHref} style={MENU_ITEM_STYLE}>Manage My Filters</a>
            )}
          </div>
        </details>
      )}
      {refreshHref !== undefined && (
        <a id={`${idPrefix}-refresh`} href={refreshHref} aria-label="Refresh" title="Refresh" style={FILTER_ICON_BUTTON_STYLE}>
          <span aria-hidden="true">&#x27F3;</span>
          <span style={SR_ONLY_STYLE}>Refresh</span>
        </a>
      )}
    </div>
  );
}

// AB#ST-026, criterion 1 (FR-GEN-05): one metric tile (a card in a list). `children` holds any extra lines of the tile
// (for example its level or its trend).
// AB#ST-009, criterion 1 (00-shared.md, Metric tile): white box, 1px #D4D4D4 border, no radius, 10px padding, 84px minimum height,
// label 11px #6B6B6B, value 20px bold #264A64.
const METRIC_TILE_STYLE: CSSProperties = {
  background: '#FFFFFF', border: '1px solid #D4D4D4', borderRadius: 0, boxShadow: 'none', padding: 10, minHeight: 84,
  boxSizing: 'border-box', listStyle: 'none', fontFamily: 'inherit',
};
export function MetricTile({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return (
    <li className="card" style={METRIC_TILE_STYLE}>
      <p style={{ margin: 0, fontSize: 11, color: '#6B6B6B' }}>{label}</p>
      <p style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#264A64' }}><strong>{value}</strong></p>
      {children}
    </li>
  );
}
