import { RECIPIENT_CONTACT_ROLES } from './contactStore';
import type { EditableContact } from './contactStore';

// POP-12 (contact from another source) and POP-13 (contact created in PAM).
export const POP_12_MESSAGE =
  'Users are only able to edit the Comment field for Recipient Contacts that are pulled from other sources. To make any additional changes to the Recipient Contact data, refer to the source system.';
export const POP_13_MESSAGE = 'Users are able to edit all fields for Recipient Contacts that were originally created in PAM.';
export const EMAIL_INFO = 'Email is the Upstream key. Create a new contact to change it.';

export interface EditRecipientContactProps {
  contact: EditableContact;
  errors?: Record<string, string>;
  saved?: boolean;
}

function Field(props: { id: string; label: string; value: string; max: number; disabled: boolean; errors: Record<string, string>; type?: string }) {
  const err = props.errors[props.id];
  return (
    <p>
      <label htmlFor={`f-${props.id}`}>{props.label}</label>{' '}
      <input
        id={`f-${props.id}`}
        name={props.id}
        type={props.type ?? 'text'}
        maxLength={props.max}
        defaultValue={props.value}
        disabled={props.disabled}
        aria-invalid={err ? true : undefined}
        aria-describedby={err ? `e-${props.id}` : undefined}
      />
      {err && <span id={`e-${props.id}`} role="alert"> {err}</span>}
    </p>
  );
}

// ST-008 AC1/AC2: edit form; the server enforces the same limits on save.
export function EditRecipientContact({ contact, errors = {}, saved = false }: EditRecipientContactProps) {
  const pam = contact.pamCreated;
  const locked = !pam;
  return (
    <main>
      <h1>Edit Recipient Contact</h1>
      {saved && <p role="status">Contact saved.</p>}
      <p role="note">{pam ? POP_13_MESSAGE : POP_12_MESSAGE}</p>
      <form method="post" action="/recipient-contacts/edit">
        <input type="hidden" name="origName" value={contact.name} />
        <input type="hidden" name="origEmail" value={contact.email} />
        {Object.keys(errors).length > 0 && <p role="alert">Fix the highlighted fields and save again.</p>}
        <Field id="name" label="Full Name" value={contact.name} max={200} disabled={locked} errors={errors} />
        <Field id="organization" label="Organization (recipient name or UEI)" value={contact.organization} max={200} disabled={locked} errors={errors} />
        <Field id="jobTitle" label="Job Title" value={contact.jobTitle} max={200} disabled={locked} errors={errors} />
        <Field id="department" label="Department" value={contact.department} max={200} disabled={locked} errors={errors} />
        <p>
          <label htmlFor="f-email">Email</label>{' '}
          <input id="f-email" type="email" value={contact.email} readOnly aria-describedby="email-info" />{' '}
          {pam && (
            <span id="email-info" title={EMAIL_INFO}>
              <span aria-hidden="true">ⓘ </span>
              {EMAIL_INFO}
            </span>
          )}
          {!pam && <span id="email-info" hidden>{EMAIL_INFO}</span>}
        </p>
        <Field id="phone" label="Phone" type="tel" value={contact.phone} max={30} disabled={locked} errors={errors} />
        <fieldset disabled={locked}>
          <legend>Roles</legend>
          {RECIPIENT_CONTACT_ROLES.map((r) => (
            <span key={r}>
              <input id={`f-role-${r}`} name="roles" type="checkbox" value={r} defaultChecked={contact.roles.includes(r)} />{' '}
              <label htmlFor={`f-role-${r}`}>{r}</label>{' '}
            </span>
          ))}
          {errors.roles && <span role="alert"> {errors.roles}</span>}
        </fieldset>
        {/* Disabled controls are not submitted; send the stored values so the server can verify they are unchanged. */}
        {locked && contact.roles.map((r) => <input key={r} type="hidden" name="roles" value={r} />)}
        {locked && contact.portalAccess && <input type="hidden" name="portalAccess" value="1" />}
        <p>
          <input id="f-portalAccess" name="portalAccess" type="checkbox" value="1" defaultChecked={contact.portalAccess} disabled={locked} />{' '}
          <label htmlFor="f-portalAccess">Recipient Portal access</label>
        </p>
        <p>
          <label htmlFor="f-comment">Comment</label>{' '}
          <textarea
            id="f-comment"
            name="comment"
            maxLength={2000}
            defaultValue={contact.comment}
            aria-invalid={errors.comment ? true : undefined}
            aria-describedby={errors.comment ? 'e-comment' : undefined}
            autoFocus
          />
          {errors.comment && <span id="e-comment" role="alert"> {errors.comment}</span>}
        </p>
        <button type="submit">Save</button>
      </form>
      {/* Separate form so Cancel sends no contact data. */}
      <form method="get" action="/contacts-by-contact">
        <button type="submit">Cancel</button>
      </form>
    </main>
  );
}
