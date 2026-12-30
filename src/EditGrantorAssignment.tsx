import type { Assignment, GrantRow } from './contactStore';
import { GRANTOR_ASSIGNMENT_ROLES } from './stores/assignmentModel';

// AB#PAM-11, criterion 2 (N-03, AC2): only grants of this GS module can be reassigned here; the others are managed elsewhere.
export const REASSIGNABLE_GS_MODULE = 'MGM';

export interface EditGrantorAssignmentProps {
  grant: GrantRow;
  assignments: (Assignment & { id: number })[];
  errors?: Record<string, string>;
  saved?: boolean;
  // Submitted values by assignment id, redisplayed after a validation error.
  values?: Record<string, { name: string; phone: string; email: string; startDate: string; endDate: string; action?: string }>;
}

export const ASSIGNMENT_ACTIONS = ['Change', 'Keep', 'Remove'] as const;

// ST-041 (POP-16), criterion 1: on save, list changed, removed and kept assignments for the grant
// in a Confirmation dialog. Back returns to the form; Save submits it (the server validates again).
// Built with text nodes only (no raw HTML).
export const CONFIRM_ASSIGNMENT_SCRIPT = `(function(){
var d=document.getElementById('confirm-assignment'),f=document.querySelector('form[action$="/edit-assignment"]');
if(!d||!f)return;
var modal=typeof d.showModal==='function';
if(!modal)d.style.display='none';
function openD(){if(modal)d.showModal();else{d.style.display='block';d.setAttribute('open','');}}
function closeD(){if(modal)d.close();else{d.style.display='none';d.removeAttribute('open');}}
var body=document.getElementById('confirm-assignment-body');
function groupList(title,items){var h=document.createElement('h3');h.textContent=title;body.appendChild(h);
if(!items.length){var p=document.createElement('p');p.textContent='None';body.appendChild(p);return;}
var ul=document.createElement('ul');items.forEach(function(t){var li=document.createElement('li');li.textContent=t;ul.appendChild(li);});body.appendChild(ul);}
f.addEventListener('submit',function(e){
body.textContent='';var miss=false;
var g=document.createElement('p');g.textContent='Grant '+d.getAttribute('data-grant');body.appendChild(g);
var c=[],r=[],k=[];
f.querySelectorAll('fieldset > legend').forEach(function(l){var fs=l.parentNode;if(!fs.querySelector('input[type=hidden][name=id]'))return;
var id=fs.querySelector('input[type=hidden][name=id]').value,sel=f.querySelector('input[name="action-'+id+'"]:checked'),
label=l.textContent;
function v(k){var i=f.querySelector('input[name="'+k+'-'+id+'"]');return i?i.value:'';}
var desc=label+' - Name: '+v('name')+'; Phone: '+v('phone')+'; Email: '+v('email')+'; Start Date: '+v('start')+'; End Date: '+v('end');
if(!sel){miss=true;return;}
if(sel.value==='Change')c.push(desc);
else if(sel.value==='Remove')r.push(label);
else k.push(desc);});
if(miss)return;e.preventDefault();
groupList('Changed',c);groupList('Removed',r);groupList('Kept',k);
openD();document.getElementById('confirm-assignment-save').focus();});
document.getElementById('confirm-assignment-back').addEventListener('click',function(){closeD();});
document.getElementById('confirm-assignment-save').addEventListener('click',function(){f.submit();});
})();`;

// AB#ST-018, FR-GRID-08 (criterion 1): row selection of the assignments grid. "Select all on page" checks every row
// checkbox; the "View # Selected" link shows how many rows are checked. Text is set with textContent only.
export const ASSIGNMENT_SELECTION_SCRIPT = `(function(){
var all=document.getElementById('select-all-page'),link=document.getElementById('view-selected'),
rows=document.querySelectorAll('input[data-select-row]');
if(!all||!link)return;
function sync(){var n=0,i;for(i=0;i<rows.length;i++){if(rows[i].checked)n++;}
link.textContent='View '+n+' Selected';all.checked=rows.length>0&&n===rows.length;all.indeterminate=n>0&&n<rows.length;}
all.addEventListener('change',function(){var i;for(i=0;i<rows.length;i++){rows[i].checked=all.checked;}sync();});
for(var j=0;j<rows.length;j++){rows[j].addEventListener('change',sync);}
sync();
})();`;

// AB#PAM-11, criteria 1-2 (N-03, AC1-AC2): the ticked grants of the Grants grid. The ticks are kept in sessionStorage under this key,
// so they survive paging (every page reloads). The "View N selected" link shows the count and opens the bulk edit with the ticked
// grants; it shows only while a grant is ticked. Built with DOM calls only, no raw HTML.
export const GRANT_SELECTION_STORAGE_KEY = 'pam.grantSelection';
export const GRANT_SELECTION_SCRIPT = `(function(){
var KEY='${GRANT_SELECTION_STORAGE_KEY}',all=document.getElementById('select-all-grants'),link=document.getElementById('view-selected-grants');
var boxes=document.querySelectorAll('input[data-grant-select]'),ids={},i,j;
try{var saved=JSON.parse(sessionStorage.getItem(KEY)||'[]');for(i=0;i<saved.length;i++)ids[String(saved[i])]=true;}catch(e){}
function picked(){var out=[],k;for(k in ids){if(ids.hasOwnProperty(k))out.push(k);}return out;}
function sync(){var list=picked(),on=0,b;
try{sessionStorage.setItem(KEY,JSON.stringify(list.map(Number)));}catch(e){}
for(b=0;b<boxes.length;b++){if(boxes[b].checked)on++;}
if(link){link.textContent='View '+list.length+' selected';link.parentNode.hidden=list.length===0;
link.setAttribute('href','/grants/edit-assignments?grants='+list.join(','));}
if(all){all.checked=on>0&&on===boxes.length;all.indeterminate=on>0&&on<boxes.length;}}
for(j=0;j<boxes.length;j++){var box=boxes[j];box.checked=!!ids[box.value];
box.addEventListener('change',(function(x){return function(){if(x.checked)ids[x.value]=true;else delete ids[x.value];sync();};})(box));}
if(all)all.addEventListener('change',function(){for(var k=0;k<boxes.length;k++){var b=boxes[k];b.checked=all.checked;if(all.checked)ids[b.value]=true;else delete ids[b.value];}sync();});
sync();
})();`;

// AB#PAM-11, criterion 3 (N-03, AC3): clears the saved ticks once the bulk edit has been saved.
export const CLEAR_GRANT_SELECTION_SCRIPT = `try{sessionStorage.removeItem('${GRANT_SELECTION_STORAGE_KEY}');}catch(e){}`;

// ST-038 (VAL-19, VAL-20, VAL-21): server-side checks; messages are keyed "<id>.<field>".
export function validateAssignmentChoices(
  edits: { id: number; name: string; endDate: string; action: string }[],
  today: string = new Date().toISOString().slice(0, 10)
): Record<string, string> {
  const e: Record<string, string> = {};
  for (const x of edits) {
    // VAL-19 / ST-038-AC1: an action is required for each role.
    if (!(ASSIGNMENT_ACTIONS as readonly string[]).includes(x.action)) e[`${x.id}.action`] = 'A value is required';
    // VAL-20 / ST-038-AC2: assignee required when Change.
    else if (x.action === 'Change' && x.name.trim() === '') e[`${x.id}.name`] = 'A value is required';
    // VAL-21 / ST-038-AC3, AC4: optional; when given it must be after today.
    const end = x.endDate.trim();
    if (end !== '') {
      const parsed = new Date(`${end}T00:00:00Z`);
      const real = /^\d{4}-\d{2}-\d{2}$/.test(end) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === end;
      if (!real || end <= today) e[`${x.id}.end`] = 'End date must be in the future';
    }
  }
  return e;
}

// ST-011 AC2: edit form for grantor assignments; the server validates again on save.
export function EditGrantorAssignment({ grant, assignments, errors = {}, saved = false, values = {} }: EditGrantorAssignmentProps) {
  return (
    <main>
      <h1>Edit Grantor Assignment - {grant.fain}</h1>
      {saved && <p role="status">Grantor assignment saved.</p>}
      {errors.form && <p role="alert">{errors.form}</p>}
      {Object.keys(errors).some((k) => k !== 'form') && <p role="alert">Fix the highlighted fields and save again.</p>}
      <form method="post" action={`/grants/${grant.id}/edit-assignment`} id="edit-assignment-grid">
        {/* AB#ST-018, FR-GRID-08, criterion 1: "select all on page" checkbox and the "View # Selected" link. The controls are
            not named, so they are not submitted with the form. */}
        <p>
          <label>
            <input type="checkbox" id="select-all-page" /> Select all on page
          </label>{' '}
          <a id="view-selected" href="#edit-assignment-grid">View 0 Selected</a>
        </p>
        {assignments.map((a) => {
          const err = errors[String(a.id)];
          const v = values[String(a.id)] ?? a;
          const f = (k: string) => `a${a.id}-${k}`;
          // Field-specific messages arrive as "<id>.<field>"; a row-level message has no field.
          const fe = (k: string) => errors[`${a.id}.${k}`];
          const fieldErr = (k: string) => fe(k) ? <p id={`e-${f(k)}`} role="alert">{fe(k)}</p> : null;
          const aria = (k: string) => ({ 'aria-invalid': fe(k) ? true : undefined, 'aria-describedby': fe(k) ? `e-${f(k)}` : undefined });
          const rowOnly = err && !['action', 'name', 'phone', 'email', 'start', 'end'].some((k) => fe(k));
          return (
            <fieldset key={a.id} aria-describedby={rowOnly ? `e-${a.id}` : undefined}>
              <legend>{a.role}</legend>
              {/* AB#ST-018, FR-GRID-08, criterion 1: row checkbox of this assignment. */}
              <input type="checkbox" data-select-row aria-label={`Select ${a.role}`} />{' '}
              <input type="hidden" name="id" value={a.id} />
              <fieldset {...aria('action')}>
                <legend>Action</legend>
                {ASSIGNMENT_ACTIONS.map((act) => (
                  <span key={act}>
                    <input type="radio" id={f(`action-${act}`)} name={`action-${a.id}`} value={act} defaultChecked={v && 'action' in v && v.action === act} />{' '}
                    <label htmlFor={f(`action-${act}`)}>{act}</label>{' '}
                  </span>
                ))}
              </fieldset>
              {fieldErr('action')}
              <p><label htmlFor={f('name')}>Name</label>{' '}
                <input id={f('name')} name={`name-${a.id}`} maxLength={200} defaultValue={v.name} {...aria('name')} /></p>
              {fieldErr('name')}
              <p><label htmlFor={f('phone')}>Phone</label>{' '}
                <input id={f('phone')} name={`phone-${a.id}`} type="tel" maxLength={30} defaultValue={v.phone} {...aria('phone')} /></p>
              {fieldErr('phone')}
              <p><label htmlFor={f('email')}>Email</label>{' '}
                <input id={f('email')} name={`email-${a.id}`} maxLength={254} defaultValue={v.email} {...aria('email')} /></p>
              {fieldErr('email')}
              <p><label htmlFor={f('start')}>Start Date (yyyy-mm-dd)</label>{' '}
                <input id={f('start')} name={`start-${a.id}`} maxLength={10} defaultValue={v.startDate} {...aria('start')} /></p>
              {fieldErr('start')}
              <p><label htmlFor={f('end')}>End Date (yyyy-mm-dd)</label>{' '}
                <input id={f('end')} name={`end-${a.id}`} maxLength={10} defaultValue={v.endDate} {...aria('end')} /></p>
              {fieldErr('end')}
              {rowOnly && <p id={`e-${a.id}`} role="alert">{err}</p>}
            </fieldset>
          );
        })}
        <button type="submit">Save</button>
      </form>
      {/* ST-041 (POP-16), criterion 1: Confirmation pop-up shown by CONFIRM_ASSIGNMENT_SCRIPT on save. */}
      <dialog id="confirm-assignment" aria-labelledby="confirm-assignment-title" data-grant={grant.fain}>
        <h2 id="confirm-assignment-title">Confirmation</h2>
        <div id="confirm-assignment-body"></div>
        <button type="button" id="confirm-assignment-back">Back</button>{' '}
        <button type="button" id="confirm-assignment-save">Save</button>
      </dialog>
      <a href={`/grants?grant=${grant.id}`}>Back to assignments</a>
    </main>
  );
}

// AB#PAM-11, criteria 1-3 (N-03, AC1-AC3): the values of one grant's new assignment, by grant id (redisplayed after a validation error).
export interface BulkGrantorAssignmentValues {
  role: string;
  name: string;
  phone: string;
  email: string;
  startDate: string;
}

export interface BulkEditGrantorAssignmentProps {
  grants: GrantRow[];
  // How many of the ticked grants are left out because they are not MGM grants.
  skipped?: number;
  errors?: Record<string, string>;
  saved?: boolean;
  values?: Record<string, BulkGrantorAssignmentValues>;
  // AB#R-74, criterion 5: the Assignment report's link (with its filters) that Cancel and Save return to.
  returnTo?: string;
}

// AB#PAM-11, criteria 1-3 (N-03, AC3): one new grantor assignment with a start date for each ticked grant. Errors are keyed
// "<grantId>.<field>" (role, name, phone, email, start); "form" holds a form-level message. The server validates again on save.
export function BulkEditGrantorAssignment({ grants, skipped = 0, errors = {}, saved = false, values = {}, returnTo }: BulkEditGrantorAssignmentProps) {
  const hasFieldErrors = Object.keys(errors).some((k) => k !== 'form');
  return (
    <main>
      <h1>Edit Grantor Assignment</h1>
      {saved && <p role="status">Grantor assignment saved.</p>}
      {errors.form && <p role="alert">{errors.form}</p>}
      {hasFieldErrors && <p role="alert">Fix the highlighted fields and save again.</p>}
      {skipped > 0 && (
        <p role="status">
          {skipped === 1
            ? '1 selected grant is not an MGM grant and will be skipped.'
            : `${skipped.toLocaleString('en-US')} selected grants are not MGM grants and will be skipped.`}
        </p>
      )}
      {grants.length === 0 && !saved && (
        <p>No MGM grants are selected. Tick MGM grants on the Assignments report, then select Edit Grantor Assignment.</p>
      )}
      {grants.length > 0 && (
        <form method="post" action="/grants/edit-assignments" id="edit-grantor-assignments">
          <p>{grants.length === 1 ? '1 grant selected' : `${grants.length} grants selected`}</p>
          {returnTo !== undefined && <input type="hidden" name="returnTo" value={returnTo} />}
          {grants.map((g) => {
            const v: BulkGrantorAssignmentValues = values[String(g.id)] ?? {
              role: 'GMS', name: '', phone: '', email: '', startDate: '',
            };
            const f = (k: string) => `g${g.id}-${k}`;
            const fe = (k: string) => errors[`${g.id}.${k}`];
            const fieldErr = (k: string) => (fe(k) ? <p id={`e-${f(k)}`} role="alert">{fe(k)}</p> : null);
            const aria = (k: string) => ({ 'aria-invalid': fe(k) ? true : undefined, 'aria-describedby': fe(k) ? `e-${f(k)}` : undefined });
            return (
              <fieldset key={g.id}>
                <legend>{`FAIN ${g.fain}`}</legend>
                <input type="hidden" name="grant" value={g.id} />
                <p><label htmlFor={f('role')}>Role</label>{' '}
                  <select id={f('role')} name={`role-${g.id}`} defaultValue={v.role} {...aria('role')}>
                    {GRANTOR_ASSIGNMENT_ROLES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select></p>
                {fieldErr('role')}
                <p><label htmlFor={f('name')}>Name</label>{' '}
                  <input id={f('name')} name={`name-${g.id}`} maxLength={200} defaultValue={v.name} {...aria('name')} /></p>
                {fieldErr('name')}
                <p><label htmlFor={f('phone')}>Phone</label>{' '}
                  <input id={f('phone')} name={`phone-${g.id}`} type="tel" maxLength={30} defaultValue={v.phone} {...aria('phone')} /></p>
                {fieldErr('phone')}
                <p><label htmlFor={f('email')}>Email</label>{' '}
                  <input id={f('email')} name={`email-${g.id}`} maxLength={254} defaultValue={v.email} {...aria('email')} /></p>
                {fieldErr('email')}
                <p><label htmlFor={f('start')}>Start Date (yyyy-mm-dd)</label>{' '}
                  <input id={f('start')} name={`start-${g.id}`} maxLength={10} defaultValue={v.startDate} {...aria('start')} /></p>
                {fieldErr('start')}
              </fieldset>
            );
          })}
          <button type="submit">Save</button>
        </form>
      )}
      {/* AB#R-74, criterion 5: Cancel returns to the Assignment report with its filters; without one, to the Grants page. */}
      <a href={returnTo ?? '/grants'}>{returnTo !== undefined ? 'Cancel' : 'Back to grants'}</a>
    </main>
  );
}
