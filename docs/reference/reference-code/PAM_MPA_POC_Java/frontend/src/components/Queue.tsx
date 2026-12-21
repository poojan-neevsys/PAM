import { useEffect, useState } from "react";
import { api, ListItem } from "../api/client";

const statusColor: Record<string, string> = {
  NeedsRouting: "#b45309", InReview: "#1f4e79", Overdue: "#b91c1c",
  Approved: "#15803d", Rejected: "#6b7280", ReturnOfFunds: "#7c3aed", Cancelled: "#6b7280",
};

export function Queue({ onOpen }: { onOpen: (id: number) => void }) {
  const [items, setItems] = useState<ListItem[]>([]);
  const [docNumber, setDoc] = useState("2501HSXX01");
  const [amount, setAmount] = useState(25000);

  const load = () => api.list().then(setItems).catch(console.error);
  useEffect(() => { load(); }, []);

  const ingest = async () => {
    await api.ingest({ documentNumber: docNumber, amount, reason: "Payment request" });
    load();
  };

  return (
    <div>
      <div className="bar">
        <strong>Simulate inbound request:</strong>
        <input value={docNumber} onChange={e => setDoc(e.target.value)} placeholder="Document number" />
        <input type="number" value={amount} onChange={e => setAmount(+e.target.value)} />
        <button onClick={ingest}>Ingest</button>
        <span className="hint">Try <code>2501HSXX01</code> (routes) or <code>2701IASOSR</code> (needs routing)</span>
      </div>
      <table>
        <thead><tr><th>Request</th><th>Status</th><th>Doc #</th><th>Program</th><th>Amount</th><th>Due</th></tr></thead>
        <tbody>
          {items.map(i => (
            <tr key={i.id} onClick={() => onOpen(i.id)} className="row">
              <td>{i.requestId}</td>
              <td><span className="pill" style={{ background: statusColor[i.status] ?? "#333" }}>{i.status}</span></td>
              <td>{i.docNumber}</td>
              <td>{i.grantProgram ?? "—"}</td>
              <td>{i.amount?.toLocaleString("en-US", { style: "currency", currency: "USD" })}</td>
              <td>{i.dueTs ? new Date(i.dueTs).toLocaleString() : "—"}</td>
            </tr>
          ))}
          {items.length === 0 && <tr><td colSpan={6} className="empty">No requests yet — ingest one above.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
