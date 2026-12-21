# PAM — Managed Payment Approval (MPA) POC — Java version

The same working MPA slice as the .NET POC, with the backend rebuilt on
**Java 21 + Spring Boot 3 (Spring Data JPA / Hibernate) + PostgreSQL**.
The React frontend, the PostgreSQL schema and the Docker setup are unchanged:
the Java API serves the same routes and the same JSON on the same port (5080).

> Synthetic data only. No production records, credentials, or client personnel.

## The flow it replicates

```
Inbound request (PMS email)  ->  create Payment Request
      ->  Routing: document # -> PMS summary -> grant program -> ACTIVE Payment Review Inbox
            (no match  ->  "Needs Routing", the real 2701IASOSR behaviour)
      ->  Queue + detail screens (GMO/GMS review)
      ->  Decision: Approve / Reject / Return of Funds / Cancel
            - Return of Funds  ->  PMS email with the exact R20 wording (GC-3241)
            - Cancel           ->  no PMS email
            - Overdue (past 8 PM ET, 3rd business day)  ->  Cancel only
      ->  Event history / audit trail
```

New in this version: routing skips inactive Payment Review Inboxes (the R20.1 hotfix).
The seed data includes an inactive Head Start inbox to show it.

## .NET → Java map

| .NET POC | Java POC |
|---|---|
| `Domain/Entities.cs` (EF Core entities) | `domain/*.java` (JPA entities) |
| `Data/MpaDbContext.cs` | `repo/*Repository.java` (Spring Data JPA) |
| `Data/SeedData.cs` | `SeedData.java` (CommandLineRunner) |
| `Services/RoutingService.cs` | `service/RoutingService.java` |
| `Services/DecisionService.cs` | `service/DecisionService.java` |
| `Services/IngestService.cs` | `service/IngestService.java` |
| `Services/BusinessDays.cs` | `service/BusinessDays.java` (java.time, DST-aware) |
| `Services/PmsEmail.cs` + `LoggingEmailSender` | `service/PmsEmail.java`, `EmailSender`, `LoggingEmailSender` |
| `Endpoints/MpaEndpoints.cs` (minimal API) | `web/MpaController.java` (@RestController) |
| `Dtos/Dtos.cs` | `dto/*.java` (records, same JSON field names) |
| `Program.cs` + `appsettings.json` | `MpaApplication.java` + `application.yml` |

## Appian → this code

| Appian object | Here |
|---|---|
| `PAM WF Payment Request` record type | `domain/PaymentRequest.java` |
| `MPA_Request_NeedsRouting`, `UPV2 Payment Review Inbox` | `service/RoutingService.java` |
| `PAM_FRM_ApprovalDecision` / `ReturnOfFunds` / `CancelPaymentRequest` | `service/DecisionService.java` |
| `PAM_MPA_REQUEST_RETURNOFFUNDS_TOPMS` + email template | `service/PmsEmail.java` |
| R20 due-time rule (8 PM ET, 3rd business day) | `service/BusinessDays.java` |
| `PAM_DASH_PaymentRequestQueue` + `PAM_SCT_PaymentRequest_*` | `frontend/src/components/*` (unchanged) |

## Run it

Prereqs: Java 21, Maven 3.9+, Node 18+, Docker (for Postgres). All need internet to download packages.

```bash
# 1. Postgres
docker compose up -d

# 2. Backend  (http://localhost:5080)
cd backend-java
mvn spring-boot:run

# 3. Frontend (http://localhost:5173)
cd frontend
cp .env.example .env
npm install
npm run dev
```

Hibernate creates the slice tables and the app seeds synthetic data on first run.
For the full PAM schema, run `pam_postgres_schema.sql` (192 tables) and set
`spring.jpa.hibernate.ddl-auto` to `validate`.

Unit tests for the due-time rule: `mvn test` (uses the R20 release-note examples).

## Try it

- Ingest `2501HSXX01` → routes to the active Head Start inbox (skips the inactive one) → **InReview**.
- Ingest `2701IASOSR` → not in PMS data → **NeedsRouting**.
- Return of Funds on an InReview request → check the backend log for the PMS email wording.
- `./smoke-test.sh` runs these against a running backend.

## Build status

The business rules (due-time calculation, Return of Funds wording, decision parsing) were
compiled and checked with Java 21. The Spring parts could not be compiled in the build
environment because it has no internet access to download Spring; run `mvn test` once
on a machine with internet to confirm.
