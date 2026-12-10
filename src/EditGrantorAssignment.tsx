import type { Assignment, GrantRow } from './contactStore';

export interface EditGrantorAssignmentProps {
  grant: GrantRow;
  assignments: (Assignment & { id: number })[];
  errors?: Record<string, string>;
  saved?: boolean;
  // Submitted values by assignment id, redisplayed after a validation error.
  values?: Record<string, { name: string; phone: string; email: string; startDate: string; endDate: string }>;
}

// ST-011 AC2: edit form for grantor assignments; the server validates again on save.
export function EditGrantorAssignment({ grant, assignments, errors = {}, saved = false, values = {} }: EditGrantorAssignmentProps) {
  return (
    <main>
      <h1>Edit Grantor Assignment - {grant.fain}</h1>
      {saved && <p role="status">Grantor assignment saved.</p>}
      {errors.form && <p role="alert">{errors.form}</p>}
      {Object.keys(errors).some((k) => k !== 'form') && <p role="alert">Fix the highlighted fields and save again.</p>}
      <form method="post" action={`/grants/${grant.id}/edit-assignment`}>
        {assignments.map((a) => {
          const err = errors[String(a.id)];
          const v = values[String(a.id)] ?? a;
          const f = (k: string) => `a${a.id}-${k}`;
          // Field-specific messages arrive as "<id>.<field>"; a row-level message has no field.
          const fe = (k: string) => errors[`${a.id}.${k}`];
          const fieldErr = (k: string) => fe(k) ? <p id={`e-${f(k)}`} role="alert">{fe(k)}</p> : null;
          const aria = (k: string) => ({ 'aria-invalid': fe(k) ? true : undefined, 'aria-describedby': fe(k) ? `e-${f(k)}` : undefined });
          const rowOnly = err && !['name', 'phone', 'email', 'start', 'end'].some((k) => fe(k));
          return (
            <fieldset key={a.id} aria-describedby={rowOnly ? `e-${a.id}` : undefined}>
              <legend>{a.role}</legend>
              <input type="hidden" name="id" value={a.id} />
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
      <a href={`/grants?grant=${grant.id}`}>Back to assignments</a>
    </main>
  );
}
