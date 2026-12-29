package com.muamalat.mdirect.controller.lead;

import com.muamalat.mdirect.dto.request.lead.*;
import com.muamalat.mdirect.dto.response.lead.*;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.service.lead.LeadService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Leads")
@RestController
@RequestMapping("/api/v1/leads")
public class LeadController {
  private final LeadService service;

  public LeadController(LeadService service) {
    this.service = service;
  }

  @Operation(summary = "Daftar leads dalam cakupan akses")
  @GetMapping
  public List<LeadResponse> mine(
      Authentication actor,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String ref,
      @RequestParam(required = false) String client,
      @Parameter(
              description = "my: lead milik sendiri; team: seluruh lead dalam cakupan monitoring",
              schema = @Schema(allowableValues = {"my", "team"}))
          @RequestParam(defaultValue = "my")
          String scope) {
    UUID user = UUID.fromString(actor.getName());
    if (scope.equals("team")) return service.teamList(user, status, ref, client);
    if (!scope.equals("my")) throw BusinessException.badRequest("Scope harus my atau team.");
    return service.list(user, user, status, ref, client);
  }

  @Operation(summary = "Antrean follow-up pengguna")
  @GetMapping("/follow-up")
  public FollowUpQueueResponse followUp(Authentication actor) {
    return service.followUpQueue(UUID.fromString(actor.getName()));
  }

  @PostMapping
  @Operation(summary = "Buat Own Lead")
  public LeadResponse create(Authentication actor, @Valid @RequestBody CreateLeadRequest request) {
    return service.create(UUID.fromString(actor.getName()), request);
  }

  @GetMapping("/{leadId}")
  @Operation(summary = "Detail lead, aktivitas, pipeline, dan komentar")
  public LeadDetailResponse detail(Authentication actor, @PathVariable UUID leadId) {
    return service.detail(UUID.fromString(actor.getName()), leadId);
  }

  @PostMapping("/{leadId}/reassign")
  @Operation(summary = "Pindahkan lead ke RM dalam cakupan")
  public ReassignResponse reassign(
      Authentication actor,
      @PathVariable UUID leadId,
      @Valid @RequestBody ReassignRequest request) {
    return service.reassign(UUID.fromString(actor.getName()), leadId, request);
  }

  @PostMapping("/reassign-bulk")
  @Operation(summary = "Pindahkan seluruh lead aktif (Open & Pending) dari RM yang sedang cuti")
  public BulkReassignResponse reassignBulk(
      Authentication actor, @Valid @RequestBody BulkReassignRequest request) {
    return service.reassignBulk(UUID.fromString(actor.getName()), request);
  }

  @PostMapping("/{leadId}/comments")
  @Operation(summary = "Tambahkan komentar lead")
  public CommentCreatedResponse comment(
      Authentication actor, @PathVariable UUID leadId, @Valid @RequestBody CommentRequest request) {
    return service.comment(UUID.fromString(actor.getName()), leadId, request);
  }
}
