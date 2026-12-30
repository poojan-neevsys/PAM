import { RECIPIENT_CONTACT_ROLES } from './contactStore';
import type { ExistingContact } from './contactStore';
import { ModalFrame } from './ModalFrame';

// AB#R-84, criterion 1: the notice at the top of the Add Contact pop-up.
export const ADD_CONTACT_NOTICE =
  'Adding recipient contact data in PAM is for non-key personnel only (e.g. a common point of contact in the Accounting department). For key personnel changes, users shall continue to follow formal processes and documentation through GrantSolutions.';

export const POP_11_MESSAGE =
  'Only contacts created in PAM can be associated to grants through PAM. To associate existing contacts to grants, users should adjust directly in source systems.';

export interface WizardState {
  start: string;
  q: string;
  existing: boolean;
  // AB#PAM-10, criterion 8: the first and last name are entered separately; name is the two joined (set by the server).
  firstName?: string;
  lastName?: string;
  name: string;
  organization: string;
  jobTitle: string;
  department: string;
  email: string;
  phone: string;
  roles: string[];
  portalAccess: boolean;
  comment: string;
  grants: number[];
}

// AB#ST-002, criterion 4: the page the wizard was opened from (a grant, a recipient or Contacts). It is posted with every
// step so that a redisplay keeps the originating top navigation item underlined.
export type WizardOrigin = 'grants' | 'recipients' | '';

export interface AddRecipientContactProps {
  // 'popup' is the one Add Contact pop-up (AB#R-84); 1-5 are the earlier wizard steps.
  step: 1 | 2 | 3 | 4 | 5 | 'popup';
  // AB#R-84, criterion 3: the grant checkboxes are shown once ADD GRANTS TO CONTACT is used (or a grant is already filled in).
  showGrants?: boolean;
  state: WizardState;
  origin?: WizardOrigin;
  errors?: Record<string, string>;
  results?: ExistingContact[];
  searched?: boolean;
  notice?: string;
  grantChoices?: { id: number; fain: string; recipient: string }[];
  savedCount?: number;
}

const ACTION = '/recipient-contacts/new';

function Hidden({ state, origin, skip = [] }: { state: WizardState; origin: WizardOrigin; skip?: string[] }) {
  const h = (n: string, v: string) => (skip.includes(n) ? null : <input key={n + v} type="hidden" name={n} value={v} />);
  return (
    <>
      {h('origin', origin)}
      {h('start', state.start)}
      {h('q', state.q)}
      {h('existing', state.existing ? '1' : '')}
      {h('firstName', state.firstName ?? '')}
      {h('lastName', state.lastName ?? '')}
      {h('name', state.name)}
      {h('organization', state.organization)}
      {h('jobTitle', state.jobTitle)}
      {h('department', state.department)}
      {h('email', state.email)}
      {h('phone', state.phone)}
      {state.roles.map((r) => h('roles', r))}
      {h('portalAccess', state.portalAccess ? '1' : '')}
      {h('comment', state.comment)}
      {skip.includes('grants') ? null : state.grants.map((g) => h('grants', String(g)))}
    </>
  );
}

function Field(props: {
  id: string;
  label: string;
  value: string;
  errors: Record<string, string>;
  required?: boolean;
  max: number;
  type?: string;
  autoFocus?: boolean;
}) {
  const err = props.errors[props.id];
  return (
    <p>
      <label htmlFor={`f-${props.id}`}>
        {props.label}
        {props.required ? ' *' : ''}
      </label>{' '}
      <input
        id={`f-${props.id}`}
        name={props.id}
        type={props.type ?? 'text'}
        maxLength={props.max}
        defaultValue={props.value}
        aria-required={props.required ? true : undefined}
        aria-invalid={err ? true : undefined}
        aria-describedby={err ? `e-${props.id}` : undefined}
        autoFocus={props.autoFocus}
      />
      {err && (
        <span id={`e-${props.id}`} role="alert">
          {' '}
          {err}
        </span>
      )}
    </p>
  );
}

// ST-007: Add Recipient Contact, steps 1-4 (search, details, grants, confirmation) and the saved screen.
export function AddRecipientContact({
  step,
  state,
  origin = '',
  errors = {},
  results = [],
  searched = false,
  notice,
  grantChoices = [],
  savedCount,
  showGrants = false,
}: AddRecipientContactProps) {
  const errorList = Object.entries(errors);
  // AB#R-84, criteria 1-5: the one Add Contact pop-up. Title and x come from ModalFrame; ADD GRANTS TO CONTACT and SAVE are posted
  // as the "action" field. Roles offered are RECIPIENT_CONTACT_ROLES (AO and PI/PD are not offered).
  if (step === 'popup') {
    return (
      <main>
        <ModalFrame titleId="ac-title" title="Add Contact" closeHref="/">
          <p>{ADD_CONTACT_NOTICE}</p>
          <form method="post" action={ACTION} aria-label="Add Contact">
            <input type="hidden" name="step" value="popup" />
            <input type="hidden" name="origin" value={origin} />
            <input type="hidden" name="start" value={state.start} />
            <input type="hidden" name="grantsShown" value={showGrants ? '1' : ''} />
            {errorList.length > 0 && <p role="alert">Fix the highlighted fields and continue.</p>}
            {/* AB#R-84, criterion 4: a Full Name is stored as first and last; the last word is the last name. */}
            <Field id="name" label="Full Name" value={state.name} errors={errors} required max={255} autoFocus />
            <Field id="organization" label="Recipient (type a name or UEI to search)" value={state.organization} errors={errors} required max={200} />
            <fieldset aria-describedby={errors.roles ? 'e-roles' : undefined}>
              <legend>Role *</legend>
              {RECIPIENT_CONTACT_ROLES.map((r, i) => (
                <p key={r}>
                  <input id={`r-${i}`} type="checkbox" name="roles" value={r} defaultChecked={state.roles.includes(r)} />{' '}
                  <label htmlFor={`r-${i}`}>{r}</label>
                </p>
              ))}
              {errors.roles && <span id="e-roles" role="alert">{errors.roles}</span>}
            </fieldset>
            <Field id="jobTitle" label="Job Title" value={state.jobTitle} errors={errors} max={255} />
            <Field id="email" label="Email" type="email" value={state.email} errors={errors} required max={255} />
            <Field id="phone" label="Phone (###-###-####)" type="tel" value={state.phone} errors={errors} max={30} />
            {showGrants && (
              <fieldset>
                <legend>Grants to add to this contact</legend>
                {grantChoices.map((g) => (
                  <p key={g.id}>
                    <input id={`g-${g.id}`} type="checkbox" name="grants" value={g.id} defaultChecked={state.grants.includes(g.id)} />{' '}
                    <label htmlFor={`g-${g.id}`}>{g.fain} ({g.recipient})</label>
                  </p>
                ))}
              </fieldset>
            )}
            <footer className="modal-footer">
              <a href="/" role="button">CANCEL</a>
              <button type="submit" name="action" value="grants">ADD GRANTS TO CONTACT</button>
              <button type="submit" name="action" value="save">SAVE</button>
            </footer>
          </form>
        </ModalFrame>
      </main>
    );
  }
  return (
    <main>
      <h1>Add Recipient Contact</h1>
      {step <= 4 && <p>Step {step} of 4</p>}
      {notice && <p role="alert">{notice}</p>}

      {step === 1 && (
        <>
          <form method="post" action={ACTION}>
            <input type="hidden" name="step" value="1" />
            <input type="hidden" name="origin" value={origin} />
            <input type="hidden" name="start" value={state.start} />
            <p>
              <label htmlFor="f-q">Search existing contacts by name or email</label>{' '}
              <input id="f-q" name="q" type="search" maxLength={100} defaultValue={state.q} list="contact-suggestions" autoFocus />
              <datalist id="contact-suggestions">
                {results.map((r) => (
                  <option key={`${r.name}|${r.email}`} value={r.name}>
                    {r.email}
                  </option>
                ))}
              </datalist>
            </p>
            <button type="submit" name="action" value="search">Search</button>{' '}
            <button type="submit" name="action" value="new">Create new contact</button>
          </form>
          {/* AC1: type-ahead (see TYPE_AHEAD_SCRIPT in server.ts) refills this live region as the user types. */}
          <div id="suggestions" aria-live="polite">
          {searched && results.length === 0 && <p>No matching contacts found.</p>}
          {results.length > 0 && (
            <ul aria-label="Matching contacts">
              {results.map((r) => (
                <li key={`${r.name}|${r.email}`}>
                  <form method="post" action={ACTION}>
                    <input type="hidden" name="step" value="1" />
                    <input type="hidden" name="action" value="choose" />
                    <input type="hidden" name="origin" value={origin} />
                    <input type="hidden" name="start" value={state.start} />
                    <input type="hidden" name="q" value={state.q} />
                    <input type="hidden" name="name" value={r.name} />
                    <input type="hidden" name="email" value={r.email} />
                    {r.name} ({r.email}) - Source: {r.source}{' '}
                    <button type="submit">Choose {r.name}</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          </div>
        </>
      )}

      {step === 2 && (
        <form method="post" action={ACTION} aria-label="New contact">
          <input type="hidden" name="step" value="2" />
          <Hidden state={state} origin={origin} skip={['firstName', 'lastName', 'name', 'organization', 'jobTitle', 'department', 'email', 'phone', 'roles', 'portalAccess', 'comment']} />
          {errorList.length > 0 && <p role="alert">Fix the highlighted fields and continue.</p>}
          {/* AB#PAM-10, criterion 8: separate First name and Last name fields. */}
          <Field id="firstName" label="First name" value={state.firstName ?? ''} errors={errors} required max={100} autoFocus />
          <Field id="lastName" label="Last name" value={state.lastName ?? ''} errors={errors} required max={100} />
          <Field id="organization" label="Organization (recipient name or UEI)" value={state.organization} errors={errors} required max={200} />
          <Field id="jobTitle" label="Job Title" value={state.jobTitle} errors={errors} max={200} />
          <Field id="department" label="Department" value={state.department} errors={errors} max={200} />
          <Field id="email" label="Email" type="email" value={state.email} errors={errors} required max={255} />
          <Field id="phone" label="Phone" type="tel" value={state.phone} errors={errors} max={30} />
          <p>
            <label htmlFor="f-roles">Role(s)</label>{' '}
            <select
              id="f-roles"
              name="roles"
              multiple
              defaultValue={state.roles}
              aria-invalid={errors.roles ? true : undefined}
              aria-describedby={errors.roles ? 'e-roles' : undefined}
            >
              {RECIPIENT_CONTACT_ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            {errors.roles && <span id="e-roles" role="alert"> {errors.roles}</span>}
          </p>
          <p>
            <input id="f-portalAccess" name="portalAccess" type="checkbox" value="1" defaultChecked={state.portalAccess} />{' '}
            <label htmlFor="f-portalAccess">Recipient Portal access</label>
          </p>
          <p>
            <label htmlFor="f-comment">Comment</label>{' '}
            <textarea id="f-comment" name="comment" maxLength={2000} defaultValue={state.comment} aria-invalid={errors.comment ? true : undefined} aria-describedby={errors.comment ? 'e-comment' : undefined} />
            {errors.comment && <span id="e-comment" role="alert"> {errors.comment}</span>}
          </p>
          <button type="submit">Continue</button>
        </form>
      )}

      {step === 3 && (
        <form method="post" action={ACTION} aria-label="Choose grants">
          <input type="hidden" name="step" value="3" />
          <Hidden state={state} origin={origin} skip={['grants']} />
          <fieldset aria-describedby={errors.grants ? 'e-grants' : undefined}>
            <legend>Grants to associate with {state.name}</legend>
            {grantChoices.map((g) => (
              <p key={g.id}>
                <input id={`g-${g.id}`} type="checkbox" name="grants" value={g.id} defaultChecked={state.grants.includes(g.id)} />{' '}
                <label htmlFor={`g-${g.id}`}>{g.fain} ({g.recipient})</label>
              </p>
            ))}
          </fieldset>
          {errors.grants && <p id="e-grants" role="alert">{errors.grants}</p>}
          <button type="submit">Continue</button>
        </form>
      )}

      {step === 4 && (
        <form method="post" action={ACTION} aria-label="Confirmation">
          <input type="hidden" name="step" value="4" />
          <Hidden state={state} origin={origin} />
          {errors.grants && <p role="alert">{errors.grants}</p>}
          <h2>Confirm</h2>
          <dl>
            <dt>Full Name</dt>
            <dd>{state.name}</dd>
            <dt>Email</dt>
            <dd>{state.email}</dd>
            {!state.existing && (
              <>
                <dt>Organization</dt>
                <dd>{state.organization}</dd>
                <dt>Role(s)</dt>
                <dd>{state.roles.join(', ')}</dd>
                <dt>Recipient Portal access</dt>
                <dd>{state.portalAccess ? 'Yes' : 'No'}</dd>
              </>
            )}
            <dt>Source</dt>
            <dd>PAM</dd>
            <dt>Grants</dt>
            <dd>
              {grantChoices.filter((g) => state.grants.includes(g.id)).map((g) => g.fain).join(', ')}
            </dd>
          </dl>
          <button type="submit">Save</button>
        </form>
      )}

      {step === 5 && (
        <p role="status">
          Contact {state.name} saved and associated with {savedCount} grant(s).
        </p>
      )}
      {step === 5 && (
        <>
          <h2>Contact created</h2>
          <dl>
            <dt>Contact name</dt>
            <dd>{state.name}</dd>
            <dt>Grants</dt>
            <dd>{grantChoices.filter((g) => state.grants.includes(g.id)).map((g) => g.fain).join(', ')}</dd>
          </dl>
          <a href="/" role="button">Confirm</a>{' '}
          <a href="/">Back to Contacts</a>
        </>
      )}
    </main>
  );
}
