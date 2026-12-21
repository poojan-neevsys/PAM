const BASE = import.meta.env.VITE_API ?? "http://localhost:5080";

export type ListItem = {
  id: number; requestId?: string; status: string; amount?: number;
  docNumber?: string; fain?: string; grantProgram?: string; assignedInbox?: string;
  receivedTs: string; dueTs?: string; overdue: boolean;
};
export type EventDto = { eventName: string; user?: string; comment?: string; timestamp: string };
export type Detail = ListItem & {
  requestReason?: string; grantPk?: string; subaccount?: string; recipientUei?: string;
  decisionUser?: string; decisionTs?: string; decisionDetail?: string; history: EventDto[];
};

async function j<T>(r: Response): Promise<T> {
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export const api = {
  list: () => fetch(`${BASE}/api/payment-requests`).then(j<ListItem[]>),
  get: (id: number) => fetch(`${BASE}/api/payment-requests/${id}`).then(j<Detail>),
  ingest: (body: { documentNumber: string; amount: number; reason: string; subaccount?: string }) =>
    fetch(`${BASE}/api/payment-requests/ingest`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(j),
  decide: (id: number, body: { type: string; user: string; returnOption?: string; note?: string }) =>
    fetch(`${BASE}/api/payment-requests/${id}/decision`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(j),
  route: (id: number) =>
    fetch(`${BASE}/api/payment-requests/${id}/route`, { method: "POST" }).then(j),
};
