package com.muamalat.mdirect.controller.attendance;

import com.muamalat.mdirect.dto.request.attendance.AttendanceRequest;
import com.muamalat.mdirect.dto.response.attendance.AttendanceResponse;
import com.muamalat.mdirect.service.attendance.AttendanceService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Attendance")
@RestController
@RequestMapping("/api/v1/attendance")
public class AttendanceController {
  private final AttendanceService service;

  public AttendanceController(AttendanceService service) {
    this.service = service;
  }

  @GetMapping("/today")
  @Operation(summary = "Kehadiran hari ini (WIB)")
  public AttendanceResponse today(Authentication actor) {
    return service.today(UUID.fromString(actor.getName()));
  }

  @PostMapping("/check-in")
  @Operation(
      summary =
          "Simpan kehadiran WFO atau WFH (terkunci setelah check-in hari ini; perubahan ke mode lain ditolak 409); CUTI memerlukan approval")
  public AttendanceResponse checkIn(
      Authentication actor, @Valid @RequestBody AttendanceRequest request) {
    return service.checkIn(UUID.fromString(actor.getName()), request);
  }
}
