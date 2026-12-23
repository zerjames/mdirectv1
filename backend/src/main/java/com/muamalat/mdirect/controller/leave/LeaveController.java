package com.muamalat.mdirect.controller.leave;

import com.muamalat.mdirect.dto.request.leave.*;
import com.muamalat.mdirect.dto.response.leave.*;
import com.muamalat.mdirect.service.leave.LeaveService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.*;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/leaves")
public class LeaveController {
  private final LeaveService service;

  public LeaveController(LeaveService service) {
    this.service = service;
  }

  @GetMapping("/my")
  public List<LeaveResponse> mine(Authentication actor) {
    return service.mine(UUID.fromString(actor.getName()));
  }

  @GetMapping("/approvals")
  public List<LeaveResponse> approvals(Authentication actor) {
    return service.approvals(UUID.fromString(actor.getName()));
  }

  @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
  public LeaveMutationResponse submit(
      Authentication actor, @Valid @RequestBody LeaveRequest request) {
    return service.submit(UUID.fromString(actor.getName()), request, List.of());
  }

  @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public LeaveMutationResponse submitMultipart(
      Authentication actor,
      @RequestParam(required = false) String leaveTypeId,
      @RequestParam(required = false) String leaveType,
      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
      @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
      @RequestParam String reason,
      @RequestParam(required = false) List<MultipartFile> attachments) {
    var request =
        new LeaveRequest(
            leaveTypeId == null || leaveTypeId.isBlank() ? leaveType : leaveTypeId,
            startDate,
            endDate,
            reason);
    return service.submit(
        UUID.fromString(actor.getName()),
        request,
        attachments == null ? List.of() : attachments.stream().filter(f -> !f.isEmpty()).toList());
  }

  @PostMapping("/{leaveId}/decision")
  public LeaveMutationResponse decide(
      Authentication actor,
      @PathVariable UUID leaveId,
      @Valid @RequestBody LeaveDecisionRequest request) {
    return service.decide(UUID.fromString(actor.getName()), leaveId, request);
  }
}
