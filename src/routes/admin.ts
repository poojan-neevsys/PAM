import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UserAdminError, createUser, normalizeEmail, setUserGroups, setUserStatus, userAdminPage } from '../userAdmin';
import { SETTINGS, saveSettings, settingsPage } from '../settings';
import { emailTemplatesPage } from '../emailTemplateAdmin';
import { dataLoadMonitorPage } from '../dataLoadMonitor';
import { JOB_SWITCHED_OFF, auditJobRerun, isJobOn, isNightlyJobCode, rerunNightlyJob, setJobSwitch } from '../nightlyChain';
import { htmlPage, isProductionDeployment } from '../layout';
import { processMpaDecisionEmail } from '../mpaDecision';
import { processMpaIntakeMessage, readMpaIntakeSettings } from '../mpaIntake';
import type { MpaIntakeMessage } from '../mpaIntake';
import { ROUTING_SAVED_EMAIL_NOT_SENT_MESSAGE } from '../mpaIntake/reroute';
import { SIMULATE_FAILED_MESSAGE, SIMULATE_SCRIPT, SimulatePmsEmailPage, decisionResultText, intakeResultText, parseSimulatedEmail, savedEmailNotSentResult } from '../SimulatePmsEmail';
import type { SimulatePmsEmailPageProps, SimulationResult } from '../SimulatePmsEmail';
import { readSignInEvents } from '../signIn';
import { userLoginsPage } from '../signInPages';
import { REFERENCE_LIST, addReferenceRows, nextReferenceSortOrder, readReferenceList } from '../configTables';
import { currentUser, isSameSiteRequest } from './access';
import { NEXT, RouteContext, readBody } from './context';

// AB#PAM-11, criterion 5 (N-02, FR-ADM): the maximum length of a grant program name added on Administration.
const GRANT_PROGRAM_NAME_MAX = 200;

// AB#PAM-11, criterion 5 (N-02): the Grant Programs screen on Administration. It lists the count of grant programs in the reference
// list and adds one; a name added here is in every grant program filter (the reference list grant-program is read by those filters).
function grantProgramAdminPage(dbPath: string, options: { notice?: 'added'; error?: string; value?: string } = {}): string {
  const count = readReferenceList(dbPath, REFERENCE_LIST.grantProgram).length;
  return htmlPage(
    'Grant Programs',
    renderToStaticMarkup(
      createElement(
        'main',
        null,
        createElement('h1', null, 'Grant Programs'),
        options.notice === 'added' && createElement('p', { role: 'status' }, 'The grant program was added.'),
        options.error !== undefined &&
          createElement('p', { role: 'alert', id: 'grant-program-error' }, options.error),
        createElement('p', null, `${count} grant programs are in the filter lists.`),
        createElement(
          'form',
          { method: 'post', action: '/admin/grant-programs', 'aria-label': 'Add grant program' },
          createElement(
            'p',
            null,
            createElement('label', { htmlFor: 'grant-program-name' }, 'Grant program name'),
            ' ',
            createElement('input', {
              id: 'grant-program-name',
              name: 'name',
              type: 'text',
              maxLength: GRANT_PROGRAM_NAME_MAX,
              required: true,
              defaultValue: options.value ?? '',
              'aria-invalid': options.error !== undefined ? 'true' : undefined,
              'aria-describedby': options.error !== undefined ? 'grant-program-error' : undefined,
            })
          ),
          createElement('button', { type: 'submit' }, 'Add grant program')
        )
      )
    ),
    '/admin/grant-programs'
  );
}

export async function adminRoutes({ req, url, send, store }: RouteContext): Promise<unknown> {
  // AB#PAM-11, criterion 5 (N-02, FR-ADM): the Grant Programs screen on Administration (read-only page here; the add is below).
  if (req.method === 'GET' && url.pathname === '/admin/grant-programs') {
    return send(200, grantProgramAdminPage(store.path, { notice: url.searchParams.get('notice') === 'added' ? 'added' : undefined }));
  }

  // AB#PAM-11, criterion 5 (N-02): adds a grant program to the reference list (parameterized; a name already in the list is refused).
  if (req.method === 'POST' && url.pathname === '/admin/grant-programs') {
    const actor = currentUser(req);
    if (!actor) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const form = await readBody(req, 2_000);
    const name = (form.get('name') ?? '').trim();
    if (name === '' || name.length > GRANT_PROGRAM_NAME_MAX) {
      return send(400, grantProgramAdminPage(store.path, { error: `Enter a grant program name of up to ${GRANT_PROGRAM_NAME_MAX} characters.`, value: name.slice(0, GRANT_PROGRAM_NAME_MAX) }));
    }
    if (readReferenceList(store.path, REFERENCE_LIST.grantProgram).includes(name)) {
      return send(400, grantProgramAdminPage(store.path, { error: 'This grant program is already in the list.', value: name }));
    }
    addReferenceRows(store.path, REFERENCE_LIST.grantProgram, [
      { key: name, value: name, sortOrder: nextReferenceSortOrder(store.path, REFERENCE_LIST.grantProgram) },
    ]);
    return send(303, '', { Location: '/admin/grant-programs?notice=added' });
  }

  // AB#ST-013 (FR-ADM-01): User Administration (ADMINISTRATORS, see allowedGroups and ACTION_POLICY). Every change is recorded
  // in pam_user_management_event by userAdmin.ts (criterion 5). Each POST checks the same-site rule (CSRF) first.
  if (req.method === 'GET' && url.pathname === '/admin/users') {
    return send(
      200,
      userAdminPage(store.path, {
        selected: url.searchParams.get('user') ?? undefined,
        notice: url.searchParams.get('notice') ?? undefined,
      })
    );
  }

  // AB#ST-013, criterion 1: creates a user (lowercase email as username, names in proper case, Basic or Administrator).
  if (req.method === 'POST' && url.pathname === '/admin/users') {
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const form = await readBody(req);
    const values = {
      email: form.get('email') ?? '',
      firstName: form.get('firstName') ?? '',
      lastName: form.get('lastName') ?? '',
      userType: form.get('userType') ?? '',
    };
    try {
      const username = createUser(store.path, values, new Date());
      return send(303, '', { Location: `/admin/users?user=${encodeURIComponent(username)}&notice=created` });
    } catch (e) {
      if (!(e instanceof UserAdminError)) throw e;
      return send(e.httpStatus, userAdminPage(store.path, { error: e.message, errorField: e.field, values }));
    }
  }

  // AB#ST-013, criteria 2 and 5: deactivates or reactivates the user.
  if (req.method === 'POST' && url.pathname === '/admin/users/status') {
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const form = await readBody(req);
    const action = form.get('action');
    if (action !== 'deactivate' && action !== 'reactivate') return send(400, 'Bad request');
    const username = normalizeEmail(form.get('email') ?? '');
    try {
      setUserStatus(store.path, username, action === 'deactivate' ? 'inactive' : 'active', new Date());
    } catch (e) {
      if (!(e instanceof UserAdminError)) throw e;
      return send(e.httpStatus, userAdminPage(store.path, { selected: username, error: e.message, errorField: e.field }));
    }
    const notice = action === 'deactivate' ? 'deactivated' : 'reactivated';
    return send(303, '', { Location: `/admin/users?user=${encodeURIComponent(username)}&notice=${notice}` });
  }

  // AB#ST-013, criteria 3-5: saves the user's role group, portfolio group and feature groups.
  if (req.method === 'POST' && url.pathname === '/admin/users/groups') {
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const form = await readBody(req);
    const username = normalizeEmail(form.get('email') ?? '');
    try {
      setUserGroups(
        store.path,
        username,
        { role: form.get('role') ?? '', portfolio: form.get('portfolio') ?? '', features: form.getAll('feature') },
        new Date()
      );
    } catch (e) {
      if (!(e instanceof UserAdminError)) throw e;
      return send(e.httpStatus, userAdminPage(store.path, { selected: username, error: e.message, errorField: e.field }));
    }
    return send(303, '', { Location: `/admin/users?user=${encodeURIComponent(username)}&notice=groups` });
  }

  // AB#ST-014, criterion 1 (FR-ADM-02): the Settings screen (switches, mailbox addresses, test lists, thresholds).
  if (req.method === 'GET' && url.pathname === '/admin/settings') {
    return send(200, settingsPage({ notice: url.searchParams.get('notice') === 'saved' ? 'saved' : undefined }));
  }

  // AB#ST-014, criteria 2 and FR-ADM-02 (changes are audited): saves every setting. A refused value keeps the page with its
  // message and nothing is stored; the change is audited by saveSettings with the signed-in user.
  if (req.method === 'POST' && url.pathname === '/admin/settings') {
    const actor = currentUser(req);
    if (!actor) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const form = await readBody(req, 20_000);
    const submitted: Record<string, string> = Object.fromEntries(
      SETTINGS.map((def) => [def.key, (form.get(def.key) ?? '').slice(0, 2000)])
    );
    const errors = saveSettings(store.path, submitted, actor.email, new Date());
    if (Object.keys(errors).length > 0) return send(400, settingsPage({ values: submitted, errors }));
    return send(303, '', { Location: '/admin/settings?notice=saved' });
  }

  // AB#PAM-10, criteria 2-5 (FR-MPA-01, FR-MPA-13, PF-01, PF-03): the Simulate PMS email test page. ADMINISTRATORS only (allowedGroups
  // and ACTION_POLICY) and refused in Production. A submitted email runs through the normal intake or decision handling, and the
  // page shows the request created (with its status), or why the email was refused.
  if (url.pathname === '/admin/simulate-email' && (req.method === 'GET' || req.method === 'POST')) {
    if (isProductionDeployment()) return send(404, 'Not found');
    const showSimulate = (props: SimulatePmsEmailPageProps, status = 200) =>
      send(
        status,
        htmlPage(
          'Simulate PMS email',
          renderToStaticMarkup(createElement(SimulatePmsEmailPage, props)),
          '/admin/simulate-email',
          `<script>${SIMULATE_SCRIPT}</script>`
        )
      );
    if (req.method === 'GET') {
      return showSimulate({ kind: 'intake', values: { from: '', subject: '', body: '' }, errors: {} });
    }
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const parsed = parseSimulatedEmail(await readBody(req, 20_000));
    const { input } = parsed;
    if (!input) return showSimulate({ kind: parsed.kind, values: parsed.values, errors: parsed.errors }, 400);
    // The To of the simulated email is this environment's MPA intake address, as the mail transport would deliver it.
    const message: MpaIntakeMessage = {
      from: input.from,
      to: [readMpaIntakeSettings(process.env).intakeAddress],
      subject: input.subject,
      textBody: input.body,
      attachments: input.attachment ? [input.attachment] : [],
    };
    let result: SimulationResult;
    try {
      if (input.kind === 'intake') {
        const outcome = await processMpaIntakeMessage(store.path, message, process.env);
        const status =
          outcome.paymentRequestId === null ? '' : (store.getPaymentRequestWorkflow(outcome.paymentRequestId)?.status ?? '');
        result = intakeResultText(outcome, status);
      } else {
        result = decisionResultText(await processMpaDecisionEmail(store.path, message, process.env));
      }
    } catch (err) {
      // AB#R-62, criteria 2-3: the change was saved but its email failed. The yellow notice is shown (with a link to the new
      // request when the intake created one); the request is not created again. Any other failure keeps the red message.
      if (err instanceof Error && err.message === ROUTING_SAVED_EMAIL_NOT_SENT_MESSAGE) {
        const id = (err as { paymentRequestId?: unknown }).paymentRequestId;
        return showSimulate({
          kind: input.kind,
          values: { from: '', subject: '', body: '' },
          errors: {},
          result: savedEmailNotSentResult(typeof id === 'string' && id !== '' ? id : undefined),
        });
      }
      // The failure details are not shown to the user (and are not logged here: they may hold the email text).
      return showSimulate({ kind: input.kind, values: parsed.values, errors: { form: SIMULATE_FAILED_MESSAGE } }, 500);
    }
    return showSimulate({ kind: input.kind, values: { from: '', subject: '', body: '' }, errors: {}, result });
  }

  // ST-001 AC3 (FR-MGT-06): the User Logins grid, read from the recorded sign-in and sign-out events (ALL_USERS, see ALL_USERS_PAGES).
  if (req.method === 'GET' && url.pathname === '/user-logins') {
    return send(200, userLoginsPage(readSignInEvents(store.path)));
  }

  // AB#ST-015, criteria 1-2 (FR-ADM-03): the Email templates screen (administrators, see allowedGroups and ACTION_POLICY).
  // GET lists every template with its on/off state; POST turns one template on or off and returns to the list.
  if (url.pathname === '/admin/email-templates' && (req.method === 'GET' || req.method === 'POST')) {
    if (req.method === 'GET') {
      const notice = url.searchParams.get('saved') === '1' ? 'saved' : undefined;
      return send(200, emailTemplatesPage(store.listAllEmailTemplates(), { notice }));
    }
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    // CSRF: a POST must come from this site.
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const id = Number(body.get('id'));
    const value = (body.get('active') ?? '').trim();
    // Server-side check of the submitted values: a whole-number id and an On (true) or Off (false) choice.
    if (!Number.isInteger(id) || id <= 0 || (value !== 'true' && value !== 'false')) return send(400, 'Bad request');
    if (!store.setEmailTemplateActive(id, value === 'true')) return send(404, 'Not found');
    return send(303, '', { Location: '/admin/email-templates?saved=1' });
  }

  // AB#ST-016, criteria 1-2 (FR-ADM-04): the Data load monitor shows each nightly job's last run (UPV2_LOG_DATASYNC); POST
  // re-runs one job of the nightly chain and returns to the monitor with the result.
  if (url.pathname === '/admin/data-load' && req.method === 'GET') {
    const rerun = url.searchParams.get('rerun');
    const switched = url.searchParams.get('switched');
    const job = (url.searchParams.get('job') ?? '').slice(0, 100);
    return send(
      200,
      dataLoadMonitorPage(store.path, {
        rerun: rerun === 'ok' || rerun === 'failed' || rerun === 'off' ? rerun : undefined,
        switched: switched === 'on' || switched === 'off' ? switched : undefined,
        job: isNightlyJobCode(job) ? job : undefined,
      })
    );
  }

  if (url.pathname === '/admin/data-load/rerun' && req.method === 'POST') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    // CSRF: a POST must come from this site.
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const job = ((await readBody(req)).get('job') ?? '').slice(0, 100);
    // Server-side check: only a job code of the nightly chain can be re-run.
    if (!isNightlyJobCode(job)) return send(400, 'Bad request');
    // AB#ST-054, criterion 1: a switched-off job is not run again; the monitor says so.
    if (!isJobOn(store.path, job)) {
      return send(303, '', { Location: `/admin/data-load?${new URLSearchParams({ rerun: 'off', job }).toString()}` });
    }
    let ok: boolean;
    try {
      ok = await rerunNightlyJob(store.path, job);
    } catch (err) {
      // AB#ST-054, criterion 1: the job was switched off while the re-run waited for the job lock; nothing ran.
      if (err instanceof Error && err.message === JOB_SWITCHED_OFF) {
        return send(303, '', { Location: `/admin/data-load?${new URLSearchParams({ rerun: 'off', job }).toString()}` });
      }
      throw err;
    }
    // AB#ST-027, criterion 2 (PERM-24): the completed re-run is audited with the signed-in administrator.
    auditJobRerun(store.path, job, user.email, ok, new Date());
    const qs = new URLSearchParams({ rerun: ok ? 'ok' : 'failed', job });
    return send(303, '', { Location: `/admin/data-load?${qs.toString()}` });
  }

  // AB#ST-054, criterion 1 (TR-JOB-07): an administrator turns a nightly job on or off. Only a job code of the nightly chain and
  // the state 'on' or 'off' are accepted; the change applies to the next scheduled run and to any re-run.
  if (url.pathname === '/admin/data-load/switch' && req.method === 'POST') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    // CSRF: a POST must come from this site.
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const form = await readBody(req);
    const job = (form.get('job') ?? '').slice(0, 100);
    const state = form.get('state') ?? '';
    if (!isNightlyJobCode(job) || (state !== 'on' && state !== 'off')) return send(400, 'Bad request');
    setJobSwitch(store.path, job, state === 'on', user.email, new Date());
    return send(303, '', { Location: `/admin/data-load?${new URLSearchParams({ switched: state, job }).toString()}` });
  }

  return NEXT;
}
