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
  private static final String LOCKED_ATTENDANCE_MESSAGE =
      "Status kehadiran hari ini sudah terkunci dan tidak dapat diubah lagi.";

  private final AttendanceRepository attendance;
  private final MasterRepository masters;
  private final Clock clock;

  public AttendanceService(AttendanceRepository attendance, MasterRepository masters, Clock clock) {
    this.attendance = attendance;
    this.masters = masters;
    this.clock = clock;
  }

  private static String normalizeMode(String raw) {
    if (raw == null) return "";
    String mode = raw.trim().toUpperCase(Locale.ROOT);
    return mode.equals("LEAVE") ? "CUTI" : mode;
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
    String mode = normalizeMode(request.workMode());
    if (!Set.of("WFO", "WFH", "CUTI").contains(mode))
      throw BusinessException.badRequest("Mode kehadiran harus WFO, WFH, atau CUTI.");
    var date = LocalDate.now(clock);
    var existing = attendance.today(Set.of(actor), date).get(actor);
    if (existing != null) {
      String existingMode = normalizeMode(existing.workModeCode());
      if (!existingMode.equals(mode)) {
        throw BusinessException.conflict(LOCKED_ATTENDANCE_MESSAGE);
      }
      return today(actor);
    }
    UUID leave =
        mode.equals("CUTI")
            ? attendance
                .approvedLeave(actor, date)
                .orElseThrow(
                    () ->
                        BusinessException.badRequest(
                            "CUTI memerlukan pengajuan yang sudah disetujui untuk hari ini."))
            : null;
    int inserted =
        attendance.insertIfAbsent(
            actor, date, masters.requiredCode(MasterTable.WORK_MODE, mode), leave);
    if (inserted == 0) {
      var current = attendance.today(Set.of(actor), date).get(actor);
      if (current != null && !normalizeMode(current.workModeCode()).equals(mode)) {
        throw BusinessException.conflict(LOCKED_ATTENDANCE_MESSAGE);
      }
    }
    return today(actor);
  }
}
