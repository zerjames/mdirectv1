package com.muamalat.mdirect.service.attendance;

import com.muamalat.mdirect.dto.request.attendance.AttendanceRequest;
import com.muamalat.mdirect.dto.response.attendance.AttendanceResponse;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.repository.attendance.AttendanceRepository;
import com.muamalat.mdirect.repository.master.*;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AttendanceService {
  private final AttendanceRepository attendance;
  private final MasterRepository masters;
  private final Clock clock;

  public AttendanceService(AttendanceRepository attendance, MasterRepository masters, Clock clock) {
    this.attendance = attendance;
    this.masters = masters;
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public AttendanceResponse today(UUID actor) {
    var date = LocalDate.now(clock);
    var row = attendance.today(Set.of(actor), date).get(actor);
    return row == null
        ? new AttendanceResponse(false, null, date, null, null, null, null, null, null)
        : new AttendanceResponse(
            true,
            row.attendanceId(),
            row.businessDate(),
            row.workModeId(),
            row.workModeCode(),
            row.workModeName(),
            row.leaveRequestId(),
            row.checkedInAt(),
            row.updatedAt());
  }

  @Transactional
  public AttendanceResponse checkIn(UUID actor, AttendanceRequest request) {
    String mode = request.workMode().trim().toUpperCase(Locale.ROOT);
    if (mode.equals("LEAVE")) mode = "CUTI";
    if (!Set.of("WFO", "WFH", "CUTI").contains(mode))
      throw BusinessException.badRequest("Mode kehadiran harus WFO, WFH, atau CUTI.");
    UUID leave =
        mode.equals("CUTI")
            ? attendance
                .approvedLeave(actor, LocalDate.now(clock))
                .orElseThrow(
                    () ->
                        BusinessException.badRequest(
                            "CUTI memerlukan pengajuan yang sudah disetujui untuk hari ini."))
            : null;
    attendance.upsert(
        actor, LocalDate.now(clock), masters.requiredCode(MasterTable.WORK_MODE, mode), leave);
    return today(actor);
  }
}
