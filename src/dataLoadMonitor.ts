// AB#ST-016 (FR-ADM-04): Data load monitor. Administrators see each nightly job's last run (start, success flag, records written and
// run time, from UPV2_LOG_DATASYNC) and re-run a job. The re-run itself is in nightlyChain.ts (rerunNightlyJob); the route is in server.ts.
// AB#ST-054 (TR-JOB-07): the same page turns each job on or off (nightlyChain.ts, setJobSwitch).

import { htmlPage } from './layout';
import { EMPTY_VALUE } from './emptyValue';
import { isJobSwitchedOn, nightlyJobStates, readLastJobRuns } from './nightlyChain';
import type { JobLastRun, NightlyJobStatus } from './nightlyChain';

export const DATA_LOAD_MONITOR_PATH = '/admin/data-load';
export const DATA_LOAD_RERUN_PATH = '/admin/data-load/rerun';
// AB#ST-054, criterion 1: the on/off form of a job (POST job=<code>, state=on|off).
export const DATA_LOAD_SWITCH_PATH = '/admin/data-load/switch';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Date-times show as yyyy-mm-dd HH:mm (UTC), as on the data freshness line. Empty when the value is not a valid date-time.
function formatInstant(raw: string): string {
  const d = new Date(raw);
  if (isNaN(d.getTime())) return EMPTY_VALUE;
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} (UTC)`;
}

// The run time of a job: the seconds between its start and end, one decimal place. Empty when the times are not valid.
function runTimeOf(run: JobLastRun): string {
  const start = Date.parse(run.startedAt);
  const end = Date.parse(run.endedAt);
  if (isNaN(start) || isNaN(end) || end < start) return EMPTY_VALUE;
  return `${((end - start) / 1000).toFixed(1)} s`;
}

// AB#ST-016, criterion 1: the records written by a job only (not other counters). Empty when the job logged none.
function recordsOf(run: JobLastRun): string {
  return run.recordsWritten === null ? EMPTY_VALUE : String(run.recordsWritten);
}

export interface DataLoadMonitorView {
  // 'ok', 'failed' or 'off' after a re-run; job is the code of the job that was re-run.
  rerun?: string;
  // AB#ST-054, criterion 1: 'on' or 'off' after a job was switched; job is the code of that job.
  switched?: string;
  job?: string;
}

// AB#ST-016, criteria 1-2 and AB#ST-054, criterion 1: the Data load monitor page. Every value is escaped. Each job has its own Re-run
// button and its own Turn on / Turn off button (POST forms), whatever the configuration (PAM_JOB_DISABLED) says.
export function dataLoadMonitorPage(dbPath: string, view: DataLoadMonitorView = {}): string {
  const jobs: NightlyJobStatus[] = readLastJobRuns(dbPath);
  const states = nightlyJobStates(dbPath);
  const chosen = jobs.find((j) => j.code === view.job);
  const jobLabel = chosen ? chosen.name : 'The job';
  let notice = '';
  if (view.rerun === 'ok') notice = `<p role="status">${esc(jobLabel)} ran again and finished successfully.</p>`;
  else if (view.rerun === 'failed') notice = `<p role="alert">${esc(jobLabel)} ran again and failed. The run is recorded in the data sync log.</p>`;
  else if (view.rerun === 'off') notice = `<p role="alert">${esc(jobLabel)} is switched off. Turn it on before it is run again.</p>`;
  if (view.switched === 'on') notice = `<p role="status">${esc(jobLabel)} is switched on.</p>`;
  else if (view.switched === 'off') notice = `<p role="status">${esc(jobLabel)} is switched off.</p>`;

  const rows = jobs
    .map((job) => {
      const run = job.lastRun;
      const success = run === undefined ? EMPTY_VALUE : run.success ? 'Yes' : 'No';
      // AB#PAM-14, U-14.5 G-ADM-02 (FR-JOB-07, FR-ADM-04; AC4): every listed job has an on/off switch and a re-run. A job with no
      // stored choice shows its configured state (isJobSwitchedOn). Assumption: the mailbox poll is listed with the same actions.
      const on = states.get(job.code) ?? isJobSwitchedOn(job.code);
      const stateText = on ? 'On' : 'Off';
      const switchForm =
        `<form method="post" action="${DATA_LOAD_SWITCH_PATH}" aria-label="${on ? 'Turn off' : 'Turn on'} ${esc(job.name)}">` +
        `<input type="hidden" name="job" value="${esc(job.code)}">` +
        `<input type="hidden" name="state" value="${on ? 'off' : 'on'}">` +
        `<button type="submit">${on ? 'Turn off' : 'Turn on'}<span class="visually-hidden"> ${esc(job.name)}</span></button></form>`;
      const actions =
        `${switchForm}<form method="post" action="${DATA_LOAD_RERUN_PATH}" aria-label="Re-run ${esc(job.name)}">` +
        `<input type="hidden" name="job" value="${esc(job.code)}">` +
        `<button type="submit">Re-run<span class="visually-hidden"> ${esc(job.name)}</span></button></form>`;
      return (
        `<tr><th scope="row">${esc(job.name)}</th>` +
        `<td>${esc(job.scheduledAt)}</td>` +
        `<td>${esc(stateText)}</td>` +
        `<td>${esc(run === undefined ? EMPTY_VALUE : formatInstant(run.startedAt))}</td>` +
        `<td>${esc(success)}</td>` +
        `<td>${esc(run === undefined ? EMPTY_VALUE : recordsOf(run))}</td>` +
        `<td>${esc(run === undefined ? EMPTY_VALUE : runTimeOf(run))}</td>` +
        `<td>${actions}</td></tr>`
      );
    })
    .join('');

  const body = `<main><h1>Data load monitor</h1>${notice}
<p>Each nightly job's latest run is read from the data sync log. Re-run starts the job again now. A job that is switched off does not run at its scheduled time and cannot be re-run.</p>
<table><caption>Nightly jobs and their last run</caption><thead><tr><th scope="col">Job</th><th scope="col">Scheduled (Eastern)</th><th scope="col">State</th><th scope="col">Last run</th><th scope="col">Success</th><th scope="col">Records written</th><th scope="col">Run time</th><th scope="col">Action</th></tr></thead><tbody>${rows}</tbody></table>
</main>`;
  return htmlPage('Data load monitor', body, DATA_LOAD_MONITOR_PATH);
}
