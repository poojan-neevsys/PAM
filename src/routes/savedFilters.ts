import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SavedFiltersPage } from '../SavedFilters';
import { GRANTS_SAVED_FILTER_GRID } from '../contactStore';
import { homeShell } from '../layout';
import { REPORT_GRIDS, reportGridByKey, reportGridByPath, reportKeywordFrom, reportSavedFilterGridId, reportSavedValues } from '../reportGrid';
import { currentUser, isSameSiteRequest } from './access';
import { NEXT, RouteContext, readBody } from './context';
import { grantFiltersFrom } from './grantHelpers';

// AB#PAM-14, U-06.1 (AC7): the Home query parameters that are not grid filters (sort and Load More steps).
const HOME_VIEW_PARAMS = ['order', 'prLimit', 'grantLimit'];

// AB#ST-022, FR-FLT-04: the saved filter id of a form field or query parameter; undefined when it is not a whole number.
function savedFilterIdFrom(raw: string | null): number | undefined {
  return raw !== null && /^\d{1,10}$/.test(raw) ? Number(raw) : undefined;
}

export async function savedFilterRoutes({ req, url, send, store }: RouteContext): Promise<unknown> {
  // AB#ST-022, FR-FLT-04 (criteria 1, 4-5, POP-14): Manage My Filters. ?delete=<id> opens the Delete Filter pop-up.
  // AB#PAM-10, FR-FLT-04: ?grid=<report key> lists the saved filters of that report instead of the Grants filters.
  if (req.method === 'GET' && url.pathname === '/saved-filters') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const report = reportGridByKey(url.searchParams.get('grid'));
    const saved: { id: number; name: string; isDefault: boolean }[] = report === undefined
      ? store.listSavedFilters(user.email).map((f) => ({ id: f.id, name: f.name, isDefault: f.isDefault }))
      : store.listReportSavedFilters(user.email, reportSavedFilterGridId(report)).map((f) => ({ id: f.id, name: f.name, isDefault: f.isDefault }));
    const notice = url.searchParams.get('notice');
    const statusNotice = notice === 'default' ? 'Default saved filter updated.' : notice === 'deleted' ? 'Saved filter deleted.' : '';
    const deleteId = savedFilterIdFrom(url.searchParams.get('delete'));
    const deleting = deleteId === undefined ? undefined : saved.find((f) => f.id === deleteId);
    const page = renderToStaticMarkup(
      createElement(SavedFiltersPage, { filters: saved, notice: statusNotice, deleting, report })
    );
    return send(200, homeShell('Manage My Filters', page, ''));
  }

  // AB#ST-022, criteria 2-3: the star sets this filter as the only default of the user's filters, or unsets it.
  // AB#PAM-10, FR-FLT-04: the default is per grid, and the redirect keeps the report's list when the filter is a report's.
  if (req.method === 'POST' && url.pathname === '/saved-filters/default') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const id = savedFilterIdFrom(body.get('id'));
    if (id === undefined) return send(400, 'Bad request');
    if (!store.toggleSavedFilterDefault(user.email, id)) return send(404, 'Not found');
    const report = reportGridByKey(body.get('grid'));
    return send(303, '', { Location: `/saved-filters?notice=default${report === undefined ? '' : `&grid=${encodeURIComponent(report.key)}`}` });
  }

  // AB#ST-022, criteria 5-6: the Delete Filter pop-up's Delete removes the user's saved filter (Cancel changes nothing).
  if (req.method === 'POST' && url.pathname === '/saved-filters/delete') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const id = savedFilterIdFrom(body.get('id'));
    if (id === undefined) return send(400, 'Bad request');
    if (!store.deleteSavedFilter(user.email, id)) return send(404, 'Not found');
    const report = reportGridByKey(body.get('grid'));
    return send(303, '', { Location: `/saved-filters?notice=deleted${report === undefined ? '' : `&grid=${encodeURIComponent(report.key)}`}` });
  }

  // AB#ST-023, criteria 1-2 (FR-FLT-05): "Save filter" on Grant Detail saves the grid's current filters under a name.
  // returnTo is the Grant Detail page the form was on (/grants/:id with its filters); only that path is accepted, and the
  // filters are read from its query with the same rules as the grid. The redirect returns to that page with the result.
  // AB#PAM-10, FR-FLT-01 / FR-FLT-02: the same dialog saves a report's filters (returnTo is that report's page).
  if (req.method === 'POST' && url.pathname === '/saved-filters/save') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    let back: URL;
    try {
      back = new URL((body.get('returnTo') ?? '').slice(0, 2000), 'http://localhost');
    } catch {
      return send(400, 'Bad request');
    }
    const report = reportGridByPath(back.pathname);
    // AB#ST-019, FR-FLT-01: the Grants grid (By Grant, /grants, or Grant Detail) is the grid these filters belong to.
    if (report === undefined && !/^\/grants(\/\d+)?$/.test(back.pathname)) return send(400, 'Bad request');
    const params = new URLSearchParams(back.search);
    params.delete('saved');
    params.delete('saveError');
    params.delete('saveFilter');
    const name = (body.get('name') ?? '').trim();
    const gridId = report === undefined ? GRANTS_SAVED_FILTER_GRID : reportSavedFilterGridId(report);
    // AB#ST-019, VAL-22 (AC5, AC6): the name is required and at most 100 characters; the dialog stays open with the message.
    if (name === '' || name.length > 100) {
      params.set('saveError', '1');
      params.set('saveFilter', '1');
    } else if (store.savedFilterNameTaken(user.email, name, gridId)) {
      // AB#ST-019, AC4 (VAL-22): a name the user already has on this grid is refused with its message.
      params.set('saveError', 'duplicate');
      params.set('saveFilter', '1');
    } else {
      // AB#ST-024, AC1: a completed save stores the filter in PAM_USER_SAVED_FILTER (via addSavedFilter).
      // AB#ST-031, criterion 3: the optional "make default" box makes the saved filter the user's default.
      // AB#ST-019, AC1 / AC3: the filter values, the keyword and the selected tab are stored for this user and grid.
      const makeDefault = body.get('makeDefault') === '1';
      if (report !== undefined) {
        // AB#PAM-10, FR-FLT-02: a report's saved filter keeps its parameters (values and keyword) under the report's grid id.
        // AB#PAM-14, U-06.1 (AC7): a Home filter keeps the grid filters only, not its sort or Load More steps.
        const filterView = new URLSearchParams(back.searchParams);
        if (report === REPORT_GRIDS.home) for (const k of HOME_VIEW_PARAMS) filterView.delete(k);
        store.addReportSavedFilter(user.email, gridId, name, reportSavedValues(filterView), reportKeywordFrom(filterView), makeDefault);
      } else {
        const current = grantFiltersFrom(new URLSearchParams(back.search));
        store.addSavedFilter(user.email, name, current.filters, makeDefault, {
          gridId: GRANTS_SAVED_FILTER_GRID,
          keyword: current.keyword,
          tab: back.searchParams.get('tab') ?? '',
        });
      }
      params.set('saved', '1');
    }
    const qs = params.toString();
    return send(303, '', { Location: `${back.pathname}${qs ? `?${qs}` : ''}` });
  }

  return NEXT;
}
