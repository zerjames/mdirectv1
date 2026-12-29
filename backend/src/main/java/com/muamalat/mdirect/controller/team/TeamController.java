package com.muamalat.mdirect.controller.team;

import com.muamalat.mdirect.dto.response.team.*;
import com.muamalat.mdirect.service.team.TeamService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Monitoring")
@RestController
@RequestMapping("/api/v1")
public class TeamController {
  private final TeamService service;

  public TeamController(TeamService service) {
    this.service = service;
  }

  @GetMapping("/team")
  @Operation(summary = "Anggota tim dalam hierarchy dan cakupan unit")
  public TeamResponse monitoring(
      Authentication actor,
      @RequestParam(required = false) String startDate,
      @RequestParam(required = false) String endDate) {
    return service.monitoring(UUID.fromString(actor.getName()), startDate, endDate);
  }

  @GetMapping("/team/rms")
  @Operation(summary = "RM tujuan pemindahan yang memiliki penempatan utama")
  public List<AssignableRmResponse> assignable(
      Authentication actor, @RequestParam(required = false) UUID excludeUserId) {
    return service.assignable(UUID.fromString(actor.getName()), excludeUserId);
  }

  @GetMapping("/team/{memberKey}/leads")
  @Operation(summary = "Leads anggota dalam cakupan monitoring")
  public DownlineLeadsResponse downline(
      Authentication actor,
      @PathVariable String memberKey,
      @RequestParam(required = false) String status,
      @RequestParam(required = false) String ref,
      @RequestParam(required = false) String client) {
    return service.downline(UUID.fromString(actor.getName()), memberKey, status, ref, client);
  }

  @GetMapping("/team/visits")
  @Operation(summary = "Kunjungan dalam cakupan akses")
  public List<VisitResponse> visits(
      Authentication actor,
      @RequestParam(required = false) String startDate,
      @RequestParam(required = false) String endDate) {
    return service.visits(UUID.fromString(actor.getName()), startDate, endDate);
  }

  @GetMapping("/dashboard/summary")
  @Operation(summary = "Ringkasan dashboard berdasarkan rentang tanggal WIB")
  public DashboardResponse dashboard(
      Authentication actor,
      @RequestParam(required = false) String startDate,
      @RequestParam(required = false) String endDate) {
    return service.dashboard(UUID.fromString(actor.getName()), startDate, endDate);
  }
}
