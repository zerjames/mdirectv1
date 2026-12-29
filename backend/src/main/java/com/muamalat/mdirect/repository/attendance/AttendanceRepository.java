package com.muamalat.mdirect.repository.attendance;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import static org.jooq.impl.DSL.upper;

import com.muamalat.mdirect.model.attendance.*;
import java.time.*;
import java.util.*;
import org.jooq.DSLContext;
import org.springframework.stereotype.Repository;

@Repository
public class AttendanceRepository {
  private final DSLContext dsl;

  public AttendanceRepository(DSLContext dsl) {
    this.dsl = dsl;
  }

  public Map<UUID, AttendanceView> today(Collection<UUID> users, LocalDate date) {
    return dsl.select(ATTENDANCE.fields())
        .select(WORK_MODES.CODE, WORK_MODES.NAME)
        .from(ATTENDANCE)
        .join(WORK_MODES)
        .on(WORK_MODES.ID.eq(ATTENDANCE.WORK_MODE_ID))
        .where(ATTENDANCE.USER_ID.in(users).and(ATTENDANCE.BUSINESS_DATE.eq(date)))
        .fetchMap(
            r -> r.get(ATTENDANCE.USER_ID),
            r ->
                new AttendanceView(
                    r.get(ATTENDANCE.ID),
                    r.get(ATTENDANCE.BUSINESS_DATE),
                    r.get(ATTENDANCE.WORK_MODE_ID),
                    r.get(WORK_MODES.CODE),
                    r.get(WORK_MODES.NAME),
                    r.get(ATTENDANCE.LEAVE_REQUEST_ID),
                    r.get(ATTENDANCE.CREATED_AT).toInstant(),
                    r.get(ATTENDANCE.UPDATED_AT).toInstant()));
  }

  public int insertIfAbsent(UUID user, LocalDate date, UUID mode, UUID leave) {
    return dsl.insertInto(ATTENDANCE)
        .set(ATTENDANCE.USER_ID, user)
        .set(ATTENDANCE.BUSINESS_DATE, date)
        .set(ATTENDANCE.WORK_MODE_ID, mode)
        .set(ATTENDANCE.LEAVE_REQUEST_ID, leave)
        .onConflict(ATTENDANCE.USER_ID, ATTENDANCE.BUSINESS_DATE)
        .doNothing()
        .execute();
  }

  public Optional<UUID> approvedLeave(UUID user, LocalDate date) {
    return dsl.select(LEAVE_REQUESTS.ID)
        .from(LEAVE_REQUESTS)
        .join(LEAVE_STATUSES)
        .on(LEAVE_STATUSES.ID.eq(LEAVE_REQUESTS.STATUS_ID))
        .where(
            LEAVE_REQUESTS
                .APPLICANT_USER_ID
                .eq(user)
                .and(LEAVE_STATUSES.CODE.eq("APPROVED"))
                .and(LEAVE_REQUESTS.START_DATE.le(date))
                .and(LEAVE_REQUESTS.END_DATE.ge(date)))
        .orderBy(LEAVE_REQUESTS.DECIDED_AT.desc().nullsLast(), LEAVE_REQUESTS.ID)
        .limit(1)
        .fetchOptional(LEAVE_REQUESTS.ID);
  }

  public Set<UUID> approvedLeaveUsers(Collection<UUID> users, LocalDate date) {
    if (users.isEmpty()) return Set.of();
    return new HashSet<>(
        dsl.selectDistinct(LEAVE_REQUESTS.APPLICANT_USER_ID)
            .from(LEAVE_REQUESTS)
            .join(LEAVE_STATUSES)
            .on(LEAVE_STATUSES.ID.eq(LEAVE_REQUESTS.STATUS_ID))
            .where(
                LEAVE_REQUESTS
                    .APPLICANT_USER_ID
                    .in(users)
                    .and(LEAVE_STATUSES.CODE.eq("APPROVED"))
                    .and(LEAVE_REQUESTS.START_DATE.le(date))
                    .and(LEAVE_REQUESTS.END_DATE.ge(date)))
            .fetch(LEAVE_REQUESTS.APPLICANT_USER_ID));
  }

  public boolean isOnLeaveOnDate(UUID user, LocalDate date) {
    boolean cutiAttendance =
        dsl.fetchExists(
            dsl.selectOne()
                .from(ATTENDANCE)
                .join(WORK_MODES)
                .on(WORK_MODES.ID.eq(ATTENDANCE.WORK_MODE_ID))
                .where(
                    ATTENDANCE
                        .USER_ID
                        .eq(user)
                        .and(ATTENDANCE.BUSINESS_DATE.eq(date))
                        .and(upper(WORK_MODES.CODE).in("CUTI", "LEAVE"))));
    if (cutiAttendance) return true;
    return approvedLeave(user, date).isPresent();
  }
}
