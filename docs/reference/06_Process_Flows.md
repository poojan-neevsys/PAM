# 06 — Process Flows and Lifecycles

Each flow is given as a Mermaid diagram (for the build tool) and as numbered steps. The Word version shows the diagrams as pictures. Rule and requirement IDs refer to `02` and `03`.

---

## PF-01 Payment request intake (PMS email → payment request)

```mermaid
flowchart TD
  A[PMS sends email to MPA intake address] --> B[Store email + attachments in PAM_EMAIL_RECEIVED]
  B --> C{Intake on AND sender domain allowed?}
  C -- No --> Z[Stop. Email kept, no request]
  C -- Yes --> D[Parse subject + body: doc number, subaccount, payee account, amount, reason]
  D --> E{Subaccount AND payee found?}
  E -- Yes --> F[Find PMS line item: subaccount + payee, not closed, remaining > 0]
  E -- No --> G
  F --> G[Find PMS document number summary by doc number]
  G --> H{Grant found?}
  H -- No --> I{Doc number valid in Upstream but grant not in PAM?}
  I -- Yes --> J[Load grant from Upstream on demand] --> G
  I -- No --> K[Status = Needs Routing]
  H -- Yes --> L[Status = Open]
  K --> M[Create request: ID PA-########-YYYYMMDD, received time, due time 8 PM ET 3rd/4th business day, decision key]
  L --> M
  M --> N[History: Request Created]
  N --> O[Run PF-02 Routing]
```

Steps:
1. PMS emails the intake address. PAM stores the email and attachments.
2. If intake is off or the sender's domain is not allowed, stop (BR-MPA-60).
3. Parse the text (BR-MPA-61, 62) and find the grant (BR-MPA-63). If the grant is missing from PAM but valid in Upstream, load it first (BR-MPA-64).
4. Create the request with status Open or Needs Routing, Request ID (BR-MPA-66), due time (BR-MPA-01/02) and a random decision key.
5. Write "Request Created" and route (PF-02).

---

## PF-02 Routing and assignment email

```mermaid
flowchart TD
  A[Request created or routing updated] --> B{Status = Needs Routing?}
  B -- Yes --> NR[Email dead-letter mailbox: Action Required - Unable to Process Payment Request ID]
  B -- No --> C[Get active primary GMS/GMO assignments on the grant\nsource GrantSolutions primary or PAM]
  C --> D[Get active Payment Review Inboxes for the grant program]
  D --> E[Owners = union of both lists]
  E --> F{Any owners?}
  F -- No --> G[Status = Needs Routing] --> NR
  F -- Yes --> H[Save owners to ASSIGNED_EMAILS\nHistory: Request is Routed]
  H --> I{Doc number changed OR no owners before?}
  I -- Yes --> J[Email ALL owners: You Have a Payment Request Assignment for Document Number X]
  I -- No --> K[Email only NEW owners]
  J --> L[Request appears in owners' My Assigned Payment Requests]
  K --> L
```

---

## PF-03 Decision (in PAM or by email reply)

```mermaid
flowchart TD
  S1[User clicks Approve / Reject / Confirm Return of Funds in PAM] --> R{Reason and amount filled?}
  R -- No --> U[Update Request form: A value is required] --> R
  R -- Yes --> P[Confirm pop-up: PMS will be notified at address]
  P --> X
  S2[Owner clicks Approve/Reject/Cancel link in assignment email] --> E1[Pre-filled email: DO NOT EDIT, Decision, Request ID, Decision Key]
  E1 --> E2{Allowed domain AND intake on?}
  E2 -- No --> STOP[Ignore]
  E2 -- Yes --> E3{Decision key matches?}
  E3 -- No --> STOP
  E3 -- Yes --> X{Already decided?}
  X -- Yes --> AD[Email sender: A Decision Has Already Been Submitted. No change]
  X -- No --> C{Decision}
  C -- Cancelled --> CA[Status Cancelled, source Email or In App\nBlue banner. NO email to PMS]
  C -- Approved/Rejected/RoF --> D[Save status, user, time, source\nSnapshot PMS amounts]
  D --> M[Email PMS requester RE: original subject, copy all owners]
  M --> L[Log email, history event, banner]
  L --> ARC[Request moves to Archive]
  CA --> ARC
```

Return of Funds detail:

```mermaid
flowchart LR
  A[Confirm Return of Funds] --> B[Choose Response to Request]
  B --> C{Option}
  C -- Do not reopen: process as miscellaneous receipts --> E[Confirm]
  C -- Work to reopen document number --> D[Action Required pop-up: act in GrantSolutions to reopen, re-close after processing] --> E
  E --> F[Status Return of Funds\nEmail PMS with exact option wording, copy owners with next steps\nBanner: Return of Funds Selected]
```

---

## PF-04 Daily MPA notifications (8:00 AM ET)

```mermaid
flowchart TD
  T[8:00 AM ET daily] --> Q1[Find Open or Needs Routing requests due during NEXT business day]
  T --> Q2[Find Open or Needs Routing requests that came due during PREVIOUS business day]
  Q1 --> A1{Any?}
  Q2 --> A2{Any?}
  A1 -- Yes --> P[Email: Notification - Payment Request s Pending Action\nTomorrow or Monday\nID link, Status, Required Action, Due Time]
  A2 -- Yes --> O[Email: Notification - Payment Request s Overdue\nID link, Status, Required Action, Document Number\nNo further notices]
  P --> R[To = all owners of listed requests\n+ dead-letter mailbox if any Needs Routing]
  O --> R
  A1 -- No --> END[Done]
  A2 -- No --> END
```

---

## PF-05 Update Routing (manual)

```mermaid
flowchart TD
  A[Update Routing pop-up] --> B{Routing option}
  B -- Document Number --> C[Enter doc number]
  B -- Sub Account + Payee Account --> D[Enter both numbers]
  C --> E[Trim spaces, check format]
  D --> E
  E --> F[Optional: add/remove owner emails]
  F --> G[Next: Confirm Updated Routing Info\nDoc number, FAIN s, Recipient, PMS status per grant]
  G --> H{Match found?}
  H -- No --> I[Fields empty, Confirm disabled] --> J[Back] --> A
  H -- Yes --> K[Confirm]
  K --> L[Save changes, log old/new values\nTracker = In Review]
  L --> M[Run PF-02 routing emails]
```

---

## PF-06 Edit Grantor Assignment (MGM grants)

```mermaid
flowchart TD
  A[Edit Assignment from Grants / Grant Detail / Assignment report] --> B{Started from one grant?}
  B -- No --> C[Step 1: select MGM grants in grid]
  B -- Yes --> D
  C --> D[Step 2: for GMS, GMO, PO, PAO choose Change / Keep / Remove]
  D --> E{Change?}
  E -- Yes --> F[Pick assignee, start = today locked, optional future end date]
  E -- No --> G
  F --> G[Step 3: confirmation of changed, removed, kept]
  G --> H[Save: end old assignment today, add new, source PAM]
  H --> I[History events per grant\nRecalculate assignment alerts]
  I --> J{Upstream writeback switch on?}
  J -- Yes --> K[Send to Upstream, retry up to 3, log failures]
  J -- No --> L[Done]
```

---

## PF-07 Payment Review Inbox management

```mermaid
flowchart TD
  A[Management > Payment Review Inboxes] --> B{Permitted user?}
  B -- No --> X[Page hidden / access denied]
  B -- Yes --> C{Add or Update}
  C -- Add --> D[Pick grant program with no active inbox]
  C -- Update --> E[Pencil on a program]
  D --> F[Enter one or more emails]
  E --> F
  F --> G{Each email valid and agency domain?}
  G -- No --> H[Error under the field] --> F
  G -- Yes --> I[Save: one row per email; re-added email re-activates; removed email set inactive]
  I --> J[Event history: who, when, what]
  J --> K[New routing uses only active inboxes immediately]
```

---

## PF-08 Payment request lifecycle

```mermaid
stateDiagram-v2
  [*] --> NeedsRouting: email parsed, no grant or no owners
  [*] --> Open: grant found and owners found
  NeedsRouting --> Open: Update Routing confirmed
  Open --> Open: Update Request / re-route
  Open --> Approved: Approve (PAM or email)
  Open --> Rejected: Reject (PAM or email)
  Open --> ReturnOfFunds: Confirm Return of Funds
  Open --> Cancelled: Cancel
  NeedsRouting --> Cancelled: Cancel
  Open --> Overdue: due time passes
  NeedsRouting --> Overdue: due time passes
  Overdue --> Cancelled: Cancel (only action)
  Approved --> [*]
  Rejected --> [*]
  ReturnOfFunds --> [*]
  Cancelled --> [*]
```

Notes: Overdue and Due Soon are calculated from the due time, not stored. Stored statuses are Open, Needs Routing, Approved, Rejected, Cancelled, Return of Funds. Status Tracker steps: Request Received → Needs Routing/Routed → In Review → Decision.

---

## PF-09 Nightly load and alert refresh

```mermaid
flowchart TD
  A[11 PM ET: reference data - regions, inboxes] --> B[12 AM: grants, grant programs, program offices, portfolios, CFDA, grant-UEI links]
  B --> C[12:30 AM: PMS document numbers and line items]
  C --> D[12:45 AM: contact assignments, then contacts]
  D --> E[1 AM: applications PAA/NCC; recipient detail and registration]
  E --> F[2 AM: Refresh Alerts and Events\nfor each grant batch: compute alert tags for grant, doc number, SF-425, application, UEI]
  F --> G[Write active alerts to GMPA_ALERT and raised/cleared events]
  G --> H[Write metrics: grant, MPA, drawdown]
  H --> I[3 AM: event history tables]
  I --> J[5:30-6:15 AM: usage capture, alert metrics snapshot]
  J --> K[8 AM: MPA daily notifications]
```

Each step writes a row to `UPV2_LOG_DATASYNC` (success, counts, start, end). Upstream sends a full refresh; load to staging, validate, then replace, so a failed load never leaves a half-loaded table.

---

## PF-10 Send Email from a grant or recipient

```mermaid
flowchart TD
  A[Send Email] --> B{Any recipient contacts?}
  B -- No --> C[Message: add a recipient contact first + link]
  B -- Yes --> D[From = me; To = recipient contacts on grant; CC choices = grantor contacts]
  D --> E[Pick template: alert-matched or Custom]
  E --> F[Fill subject/body, replace placeholders, add signature]
  F --> G[User edits and clicks Send]
  G --> H{Test mode?}
  H -- Yes --> I[Send to admin test list]
  H -- No --> J[Send to To/CC, BCC PAM mailbox]
  I --> K[Log in PAM_EMAIL_SENT + Sent Email history event + confirmation]
  J --> K
```

---

## PF-11 Saved filters

```mermaid
flowchart LR
  A[Open list page] --> B{User has default saved filter for this grid?}
  B -- Yes --> C[Apply it]
  B -- No --> D[Apply page default filters]
  C --> E[User changes filters]
  D --> E
  E --> F[Funnel > Save Filters As: name, Set as Default]
  F --> G[Saved filter chip appears above search]
  G --> H[Click chip = apply / click again = remove]
  E --> I[Funnel > Manage My Filters: star default, delete]
```

---

## PF-12 Account inactivity (switch off in Production)

```mermaid
flowchart LR
  A[5:00 AM daily] --> B{Last login exactly 30 days ago?}
  B -- Yes --> C[Email: Account Deactivation in 15 Days]
  A --> D{Last login exactly 45 days ago?}
  D -- Yes --> E[Deactivate account + email: Account Deactivated]
```
