package com.muamalat.mdirect.controller.lead;

import com.muamalat.mdirect.dto.request.lead.*;
import com.muamalat.mdirect.dto.response.lead.*;
import com.muamalat.mdirect.service.lead.LeadService;
import jakarta.validation.Valid;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/leads")
public class LeadController {
  private final LeadService service;

  public LeadController(LeadService service) {
    this.service = service;
  }

  @GetMapping
  public List<LeadResponse> mine(
      Authentication actor,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String ref,
      @RequestParam(required = false) String client) {
    UUID user = UUID.fromString(actor.getName());
    return service.list(user, user, status, ref, client);
  }

  @GetMapping("/follow-up")
  public FollowUpQueueResponse followUp(Authentication actor) {
    return service.followUpQueue(UUID.fromString(actor.getName()));
  }

  @PostMapping
  public LeadResponse create(Authentication actor, @Valid @RequestBody CreateLeadRequest request) {
    return service.create(UUID.fromString(actor.getName()), request);
  }

  @GetMapping("/{leadId}")
  public LeadDetailResponse detail(Authentication actor, @PathVariable UUID leadId) {
    return service.detail(UUID.fromString(actor.getName()), leadId);
  }

  @PostMapping("/{leadId}/reassign")
  public ReassignResponse reassign(
      Authentication actor,
      @PathVariable UUID leadId,
      @Valid @RequestBody ReassignRequest request) {
    return service.reassign(UUID.fromString(actor.getName()), leadId, request);
  }

  @PostMapping("/{leadId}/comments")
  public CommentCreatedResponse comment(
      Authentication actor, @PathVariable UUID leadId, @Valid @RequestBody CommentRequest request) {
    return service.comment(UUID.fromString(actor.getName()), leadId, request);
  }
}
