import type { Assignment, GrantRow } from './contactStore';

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
