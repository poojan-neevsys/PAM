import type { CSSProperties, ReactNode } from 'react';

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
  // A multi-select always has the search box (AB#PAM-12, AC2).
  search?: boolean;
} & (
  // Multi-select: a checklist of selected values, no "All" choice (nothing selected means the filter is not applied).
  | { multiple: true; selected: string[] }
  // Single select: the selected value; the first choice is "All" (value '').
  | { multiple?: false; selected: string }
);

// AB#ST-006, criterion 1 and FR-UI-02 (00-shared.md, Filter bar): the look of one filter box. A 1px #D4D4D4 border, 28px high,
// the label in 9px bold UPPERCASE #222222 with a thin divider, the value, "Any" in italic #9B9C9B when nothing is selected,
// and a caret at the right edge. Styles are classes because the select's markup is fixed by the filter tests.
// AB#PAM-12, criterion 2: a multi-select is one line too; its checklist opens below it (a native details element, no listbox).
const FILTER_BAR_CSS = `.pam-filter-box{display:flex;align-items:center;position:relative;flex:1 1 180px;min-width:0;height:28px;box-sizing:border-box;border:1px solid #D4D4D4;background:#FFFFFF;padding:0 6px 0 8px;font-family:"Open Sans","Segoe UI",Arial,sans-serif;font-size:9px;font-weight:700;text-transform:uppercase;color:#222222;}
.pam-filter-box>label,.pam-filter-box .pam-filter-label{flex:none;white-space:nowrap;line-height:26px;padding-right:6px;margin-right:6px;border-right:1px solid #D4D4D4;}
.pam-filter-box .pam-filter-value{position:relative;flex:1 1 auto;min-width:0;height:100%;display:flex;align-items:center;overflow:hidden;}
.pam-filter-box select{width:100%;min-width:0;height:100%;border:0;background:transparent;font-family:inherit;font-size:11px;font-weight:700;text-transform:none;color:#222222;padding:0;appearance:none;-webkit-appearance:none;text-overflow:ellipsis;}
.pam-filter-box[data-empty="true"] select{color:transparent;}
.pam-filter-box[data-empty="true"] .pam-filter-text,.pam-filter-box[data-empty="true"] .pam-filter-clear{display:none;}
.pam-filter-box[data-empty="false"] .pam-filter-any{display:none;}
.pam-filter-box .pam-filter-any{position:absolute;left:0;top:50%;transform:translateY(-50%);font-size:11px;font-style:italic;font-weight:400;text-transform:none;color:#9B9C9B;pointer-events:none;white-space:nowrap;}
.pam-filter-box .pam-filter-clear{flex:none;width:14px;height:14px;margin-left:4px;padding:0;border:0;border-radius:50%;background:#6B6B6B;color:#FFFFFF;font-size:9px;line-height:14px;text-align:center;cursor:pointer;}
.pam-filter-box .pam-filter-caret{flex:none;margin-left:4px;font-size:9px;color:#222222;pointer-events:none;}
.pam-filter-box[data-multiple="true"]{padding:0;}
.pam-filter-details{position:relative;flex:1 1 auto;min-width:0;height:100%;}
.pam-filter-summary{display:flex;align-items:center;height:100%;padding:0 6px 0 8px;cursor:pointer;list-style:none;min-width:0;}
.pam-filter-summary::-webkit-details-marker{display:none;}
.pam-filter-summary .pam-filter-text{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;font-weight:700;text-transform:none;color:#222222;}
.pam-filter-panel{position:absolute;top:100%;left:-1px;right:-1px;z-index:20;box-sizing:border-box;padding:6px;background:#FFFFFF;border:1px solid #D4D4D4;box-shadow:0 2px 6px rgba(0,0,0,0.15);font-size:11px;font-weight:400;text-transform:none;}
.pam-filter-panel input[type="search"]{width:100%;box-sizing:border-box;margin:0 0 4px;font-family:inherit;font-size:11px;}
.pam-filter-list{max-height:200px;overflow-y:auto;}
.pam-filter-option{display:flex;align-items:center;gap:6px;line-height:18px;color:#222222;white-space:nowrap;cursor:pointer;}
.pam-filter-option[hidden]{display:none;}`;

// AB#ST-006, criterion 2: the clear icon on a selected value. It empties the filter and submits the form it belongs to (the
// queue's own submit handler keeps the page in step). Installed once per page: the guard stops a second copy from adding a
// second listener. A multi-select is a details element: its checkboxes are cleared (AB#PAM-12, criterion 2).
const FILTER_CLEAR_SCRIPT = `(function(){if(window.pamFilterClear)return;window.pamFilterClear=true;document.addEventListener('click',function(e){var t=e.target;var b=t&&t.closest?t.closest('[data-filter-clear]'):null;if(!b)return;e.preventDefault();var s=document.getElementById(b.getAttribute('data-filter-clear'));if(!s)return;if(s.tagName==='DETAILS'){var cb=s.querySelectorAll('input[type=checkbox]');for(var i=0;i<cb.length;i++)cb[i].checked=false;}else if(s.multiple){for(var j=0;j<s.options.length;j++)s.options[j].selected=false;}else{s.value='';}var f=s.form||(s.closest?s.closest('form'):null);if(f){if(f.requestSubmit)f.requestSubmit();else f.submit();}});})();`;

// AB#ST-026, criterion 1: the one filter select of the pages. Single-valued filters (Home) show an "All" choice first;
// multi-valued filters (the queue and the Recipients grid) list their values in a checklist.
// AB#ST-006, criteria 1-2: the select is drawn as a bordered filter box with its label, an "Any" placeholder and a clear icon.
// AB#PAM-11, criterion 6 (AC6): narrows the options of a filter list with a search box (hides the options that do not contain the text).
// AB#PAM-12, criterion 2: the same search narrows a checklist's options (elements marked data-filter-option).
// Installed once per page, like FILTER_CLEAR_SCRIPT. The search box has no name, so it is not sent with the form.
const FILTER_SEARCH_SCRIPT = `(function(){if(window.pamFilterSearch)return;window.pamFilterSearch=true;document.addEventListener('input',function(e){var t=e.target;var sid=t&&t.getAttribute?t.getAttribute('data-filter-search'):null;if(!sid)return;var s=document.getElementById(sid);if(!s)return;var q=(t.value||'').trim().toLowerCase();var items=s.options?s.options:s.querySelectorAll('[data-filter-option]');for(var i=0;i<items.length;i++){var o=items[i];var txt=(o.text||o.textContent||'').toLowerCase();o.hidden=q!==''&&txt.indexOf(q)<0;}});})();`;

// AB#PAM-12, criterion 1 and 2: when a checkbox changes, the box shows the checked values (cut with an ellipsis), or "Any"
// when none is checked, and the clear icon follows. Installed once per page, like the scripts above.
const FILTER_UPDATE_SCRIPT = `(function(){if(window.pamFilterUpdate)return;window.pamFilterUpdate=true;document.addEventListener('change',function(e){var t=e.target;if(!t||t.type!=='checkbox'||!t.closest)return;var d=t.closest('details.pam-filter-details');if(!d||!d.parentNode)return;var box=d.parentNode;var cbs=d.querySelectorAll('input[type=checkbox]');var names=[];for(var i=0;i<cbs.length;i++){if(cbs[i].checked)names.push(cbs[i].getAttribute('data-filter-label')||cbs[i].value);}box.setAttribute('data-empty',names.length?'false':'true');var txt=d.querySelector('.pam-filter-text');if(txt)txt.textContent=names.join(', ');});})();`;

export function GridFilterSelect(props: GridFilterSelectProps) {
  const { id, name, label, options } = props;
  const empty = props.multiple ? props.selected.length === 0 : props.selected === '';

  if (props.multiple) {
    // AB#PAM-12, criterion 2: one line (label, selected values cut with an ellipsis or "Any", clear icon, caret); the
    // checklist with its search box opens below it. Checked boxes submit the same name/value pairs a multi-select did.
    const chosen = props.selected;
    const chosenText = options.filter((o) => chosen.includes(o.value)).map((o) => o.label).join(', ');
    return (
      <div className="pam-filter-box" data-empty={empty ? 'true' : 'false'} data-multiple="true">
        <style>{FILTER_BAR_CSS}</style>
        <details id={id} className="pam-filter-details">
          <summary className="pam-filter-summary">
            <span className="pam-filter-label">{label}</span>
            <span className="pam-filter-value">
              <span className="pam-filter-any" aria-hidden="true">Any</span>
              <span className="pam-filter-text">{chosenText}</span>
            </span>
            <button type="button" className="pam-filter-clear" data-filter-clear={id} aria-label={`Clear ${label}`}>
              &#x2715;
            </button>
            <span className="pam-filter-caret" aria-hidden="true">&#x25BE;</span>
          </summary>
          <div className="pam-filter-panel">
            <input
              type="search"
              data-filter-search={id}
              aria-label={`Search ${label}`}
              placeholder={`Search ${label}`}
            />
            <div className="pam-filter-list">
              {options.map((o) => (
                <label key={o.value} className="pam-filter-option" data-filter-option>
                  <input type="checkbox" name={name} value={o.value} data-filter-label={o.label} defaultChecked={chosen.includes(o.value)} />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          </div>
        </details>
        <script dangerouslySetInnerHTML={{ __html: FILTER_CLEAR_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: FILTER_SEARCH_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: FILTER_UPDATE_SCRIPT }} />
      </div>
    );
  }

  const searchBox = props.search ? (
    <input
      type="search"
      id={`${id}-search`}
      data-filter-search={id}
      aria-label={`Search ${label}`}
      placeholder={`Search ${label}`}
      style={{ width: '100%', boxSizing: 'border-box', marginBottom: 2, fontSize: 11, fontFamily: 'inherit' }}
    />
  ) : null;
  const select = (
    <select id={id} name={name} defaultValue={props.selected}>
      <option value="">All</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
  return (
    <div className="pam-filter-box" data-empty={empty ? 'true' : 'false'} data-multiple="false">
      <style>{FILTER_BAR_CSS}</style>
      <label htmlFor={id}>{label}</label>
      <span className="pam-filter-value">
        {empty && <span className="pam-filter-any" aria-hidden="true">Any</span>}
        {searchBox}
        {select}
      </span>
      {!empty && (
        <button type="button" className="pam-filter-clear" data-filter-clear={id} aria-label={`Clear ${label}`}>
          &#x2715;
        </button>
      )}
      <span className="pam-filter-caret" aria-hidden="true">&#x25BE;</span>
      <script dangerouslySetInnerHTML={{ __html: FILTER_CLEAR_SCRIPT }} />
      {props.search && <script dangerouslySetInnerHTML={{ __html: FILTER_SEARCH_SCRIPT }} />}
    </div>
  );
}

// AB#ST-006, criteria 1-2 (00-shared.md, Filter bar): the search box, a magnifier icon, the italic placeholder and the SEARCH
// button. The keyword travels as the "keyword" query parameter unless the page names it otherwise (name).
export function FilterSearchBox({ id, value, name = 'keyword', style }: { id: string; value: string; name?: string; style?: CSSProperties }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', flex: '1 1 240px', minWidth: 0, height: 28, boxSizing: 'border-box', border: '1px solid #D4D4D4', background: '#FFFFFF', padding: '0 6px', gap: 6, ...style }}>
      <span aria-hidden="true" style={{ color: '#264A64', fontSize: 11, flex: 'none' }}>&#x2315;</span>
      <input
        id={id}
        type="search"
        name={name}
        defaultValue={value}
        placeholder="Search using keywords..."
        aria-label="Search using keywords"
        style={{ flex: '1 1 auto', minWidth: 0, border: 0, outline: 'none', background: 'transparent', fontFamily: 'inherit', fontSize: 11, color: '#222222' }}
      />
      <button
        type="submit"
        style={{ flex: 'none', height: 20, padding: '0 6px', border: '1px solid #264A64', background: '#FFFFFF', color: '#264A64', fontFamily: 'inherit', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', cursor: 'pointer' }}
      >
        SEARCH
      </button>
    </div>
  );
}

// AB#ST-006, criteria 1-3 (00-shared.md, Filter bar): the square 28px icon buttons at the end of the first filter row.
// Export, Saved filters and Refresh are links with ids `${idPrefix}-export`, `${idPrefix}-saved-filters` and
// `${idPrefix}-refresh`. A button is left out when its href is not given (a page with no export omits Export).
// AB#PAM-12, criterion 2 (U-01b, AC2): the group takes the seventh column of the filter row, first row (see FILTER_ROW_STYLE).
const FILTER_ICON_GROUP_STYLE: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', flex: 'none', gridColumn: 7, gridRow: 1,
};
const FILTER_ICON_BUTTON_STYLE: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative', flex: 'none',
  width: 28, height: 28, boxSizing: 'border-box', border: '1px solid #D4D4D4', background: '#FFFFFF', color: '#264A64',
  fontSize: 13, textDecoration: 'none',
};
const SR_ONLY_STYLE: CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };

export function FilterIconButtons({
  idPrefix, exportHref, exportLabel = 'Export to Excel', savedFiltersHref, refreshHref,
}: {
  idPrefix: string;
  exportHref?: string;
  // The label of the Export link (its accessible name), for example "Export payment requests to Excel".
  exportLabel?: string;
  savedFiltersHref?: string;
  refreshHref?: string;
}) {
  return (
    <div style={FILTER_ICON_GROUP_STYLE}>
      {exportHref !== undefined && (
        <a id={`${idPrefix}-export`} href={exportHref} aria-label={exportLabel} title="Export to Excel" style={FILTER_ICON_BUTTON_STYLE}>
          <span aria-hidden="true">&#x2B07;</span>
          <span style={SR_ONLY_STYLE}>Export</span>
        </a>
      )}
      {savedFiltersHref !== undefined && (
        <a id={`${idPrefix}-saved-filters`} href={savedFiltersHref} aria-label="Saved filters" title="Saved filters" style={FILTER_ICON_BUTTON_STYLE}>
          <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 24 24">
            <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" fill="currentColor" />
          </svg>
          <span style={SR_ONLY_STYLE}>Saved filters</span>
        </a>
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
  boxSizing: 'border-box', listStyle: 'none', fontFamily: '"Open Sans","Segoe UI",Arial,sans-serif',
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
