import { useEffect, useState } from "react";
import { api, Detail as D } from "../api/client";

export function Detail({ id, onBack }: { id: number; onBack: () => void }) {
  const [d, setD] = useState<D | null>(null);
  const [user] = useState("gmo.user@example.gov");
  const [note, setNote] = useState("");
  const [returnOption, setReturnOption] = useState("DoNotReopen");
  const [err, setErr] = useState("");

  const load = () => api.get(id).then(setD).catch(e => setErr(String(e)));
  useEffect(() => { load(); }, [id]);
  if (!d) return <div className="card">Loading…</div>;

  const decide = async (type: string) => {
    setErr("");
    try {
      await api.decide(id, { type, user, note, returnOption: type === "ReturnOfFunds" ? returnOption : undefined });
      load();
    } catch (e: any) { setErr(e.message ?? String(e)); }
  };
  const route = async () => { setErr(""); try { await api.route(id); load(); } catch (e: any) { setErr(e.message); } };

  const decided = ["Approved", "Rejected", "Cancelled", "ReturnOfFunds"].includes(d.status);
  const overdue = d.status === "Overdue";

  return (
    <div>
      <button className="link" onClick={onBack}>← Back to queue</button>
      <div className="card">
        <h2>{d.requestId} <span className="pill">{d.status}</span></h2>
        <div className="grid">
          <Field k="Document #" v={d.docNumber} /><Field k="FAIN" v={d.fain} />
          <Field k="Grant program" v={d.grantProgram} /><Field k="Routed inbox" v={d.assignedInbox} />
          <Field k="Recipient UEI" v={d.recipientUei} /><Field k="Amount" v={d.amount?.toLocaleString("en-US", { style: "currency", currency: "USD" })} />
          <Field k="Received" v={new Date(d.receivedTs).toLocaleString()} />
          <Field k="Due (8 PM ET, 3rd business day)" v={d.dueTs ? new Date(d.dueTs).toLocaleString() : "—"} />
        </div>
      </div>

      {err && <div className="err">{err}</div>}

      {d.status === "NeedsRouting" && (
        <div className="card">
          <h3>Routing</h3>
          <p>This request didn’t match a Payment Review Inbox. Fix the document number upstream, then retry.</p>
          <button onClick={route}>Retry routing</button>
        </div>
      )}

      {!decided && d.status !== "NeedsRouting" && (
        <div className="card">
          <h3>Decision</h3>
          {overdue && <p className="warn">Overdue — only <strong>Cancel</strong> is allowed.</p>}
          <textarea placeholder="Note (optional)" value={note} onChange={e => setNote(e.target.value)} />
          <div className="actions">
            <button disabled={overdue} onClick={() => decide("Approve")}>Approve</button>
            <button disabled={overdue} onClick={() => decide("Reject")}>Reject</button>
            <button disabled={overdue} onClick={() => decide("ReturnOfFunds")}>Return of Funds</button>
            <button className="danger" onClick={() => decide("Cancel")}>Cancel</button>
          </div>
          {!overdue && (
            <div className="rof">
              <label>Return-of-Funds option (controls the PMS email):</label>
              <select value={returnOption} onChange={e => setReturnOption(e.target.value)}>
                <option value="DoNotReopen">Do not reopen — process as miscellaneous receipts</option>
                <option value="Reopen">Reopen — credit to the appropriate grant</option>
              </select>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h3>History</h3>
        <ul className="history">
          {d.history.map((h, i) => (
            <li key={i}><b>{h.eventName}</b> — {h.comment} <span className="mut">· {h.user} · {new Date(h.timestamp).toLocaleString()}</span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Field({ k, v }: { k: string; v?: string }) {
  return <div className="field"><div className="fk">{k}</div><div className="fv">{v ?? "—"}</div></div>;
}
