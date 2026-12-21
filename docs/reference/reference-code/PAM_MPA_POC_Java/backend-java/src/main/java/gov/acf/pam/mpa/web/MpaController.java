package gov.acf.pam.mpa.web;

import gov.acf.pam.mpa.domain.*;
import gov.acf.pam.mpa.dto.*;
import gov.acf.pam.mpa.repo.PaymentRequestRepository;
import gov.acf.pam.mpa.service.*;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.net.URI;
import java.util.List;
import java.util.Map;

/** Same routes as the .NET POC's MpaEndpoints. */
@RestController
@RequestMapping("/api/payment-requests")
@CrossOrigin
public class MpaController {
    private final PaymentRequestRepository repo;
    private final DecisionService decisions;
    private final IngestService ingest;
    private final RoutingService routing;

    public MpaController(PaymentRequestRepository repo, DecisionService decisions,
                         IngestService ingest, RoutingService routing) {
        this.repo = repo; this.decisions = decisions; this.ingest = ingest; this.routing = routing;
    }

    // Queue / list
    @GetMapping
    @Transactional(readOnly = true)
    public List<PaymentRequestListItem> list() {
        return repo.findAllByOrderByReceivedTsDesc().stream().map(p -> new PaymentRequestListItem(
            p.getId(), p.getRequestId(), DecisionService.reconcileStatus(p).name(), p.getRequestAmount(),
            p.getGrantDocNumber(), p.getGrantFain(), p.getGrantProgram(), p.getAssignedEmails(),
            p.getReceivedTs(), p.getDueTs(), BusinessDays.isOverdue(p.getDueTs()))).toList();
    }

    // Detail
    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ResponseEntity<PaymentRequestDetail> get(@PathVariable int id) {
        return repo.findWithHistoryById(id).map(p -> ResponseEntity.ok(new PaymentRequestDetail(
            p.getId(), p.getRequestId(), DecisionService.reconcileStatus(p).name(), p.getRequestAmount(), p.getRequestReason(),
            p.getGrantDocNumber(), p.getGrantFain(), p.getGrantPk(), p.getGrantSubaccountNumber(), p.getRecipientUei(),
            p.getGrantProgram(), p.getAssignedEmails(), p.getReceivedTs(), p.getDueTs(), BusinessDays.isOverdue(p.getDueTs()),
            p.getDecisionUser(), p.getDecisionTs(), p.getDecisionDetail(),
            p.getHistory().stream().map(h -> new EventDto(h.getEventName(), h.getUser(), h.getComment(), h.getTimestamp())).toList())))
            .orElse(ResponseEntity.notFound().build());
    }

    // Ingest (simulates an inbound PMS email becoming a request)
    @PostMapping("/ingest")
    public ResponseEntity<Map<String, Object>> ingest(@RequestBody IngestDto dto) {
        PaymentRequest req = ingest.ingest(new IngestService.InboundRequest(
            dto.documentNumber(), dto.amount(), dto.reason(), dto.subaccount()));
        return ResponseEntity.created(URI.create("/api/payment-requests/" + req.getId()))
            .body(Map.of("id", req.getId(), "status", req.getStatus().name()));
    }

    // Decision
    @PostMapping("/{id}/decision")
    @Transactional
    public ResponseEntity<?> decide(@PathVariable int id, @RequestBody DecisionDto dto) {
        var found = repo.findWithHistoryById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        DecisionType type = DecisionType.parse(dto.type());
        if (type == null) return ResponseEntity.badRequest().body("Unknown decision type '" + dto.type() + "'.");
        ReturnOfFundsOption opt = type == DecisionType.ReturnOfFunds ? ReturnOfFundsOption.parse(dto.returnOption()) : null;
        try {
            PaymentRequest p = decisions.decide(found.get(), new DecisionService.DecisionInput(type, dto.user(), opt, dto.note()));
            return ResponseEntity.ok(Map.of("id", p.getId(), "status", p.getStatus().name()));
        } catch (IllegalStateException ex) {
            return ResponseEntity.badRequest().body(ex.getMessage());
        }
    }

    // Manual re-route (PAM_FRM_UpdateRoutingInfo) for Needs-Routing items
    @PostMapping("/{id}/route")
    @Transactional
    public ResponseEntity<?> route(@PathVariable int id) {
        var found = repo.findWithHistoryById(id);
        if (found.isEmpty()) return ResponseEntity.notFound().build();
        PaymentRequest p = found.get();
        RoutingService.RoutingResult r = routing.route(p);
        if (r.routed()) {
            p.setAssignedEmails(r.inboxAddress());
            p.setStatus(RequestStatus.InReview);
            p.addEvent("Routed", "System", "Routed to " + r.inboxAddress() + " (" + r.grantProgram() + ").");
        } else {
            p.addEvent("Routing failed", "System", r.reason());
        }
        repo.save(p);
        return ResponseEntity.ok(Map.of("id", p.getId(), "status", p.getStatus().name(), "reason", r.reason()));
    }
}
