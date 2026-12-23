package com.muamalat.mdirect.controller.attendance;

import com.muamalat.mdirect.dto.request.attendance.AttendanceRequest;
import com.muamalat.mdirect.dto.response.attendance.AttendanceResponse;
import com.muamalat.mdirect.service.attendance.AttendanceService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/attendance")
public class AttendanceController {
  private final AttendanceService service;

  public AttendanceController(AttendanceService service) {
    this.service = service;
  }

  @GetMapping("/today")
  public AttendanceResponse today(Authentication actor) {
    return service.today(UUID.fromString(actor.getName()));
  }

  @PostMapping("/check-in")
  public AttendanceResponse checkIn(
      Authentication actor, @Valid @RequestBody AttendanceRequest request) {
    return service.checkIn(UUID.fromString(actor.getName()), request);
  }
}
