package com.muamalat.mdirect.repository.leave;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import static com.muamalat.mdirect.repository.JdbcRows.*;

import com.muamalat.mdirect.model.leave.*;
import java.time.*;
import java.util.*;
import org.jooq.DSLContext;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

@Repository
public class LeaveRepository {
  private final DSLContext dsl;
  private final NamedParameterJdbcTemplate jdbc;
  private static final String BASE_SQL =
      """
      SELECT lr.id::text AS "leaveRequestId",
             lr.applicant_user_id::text AS "applicantUserId",
             app_u.full_name AS "applicantName",
             app_u.sales_account AS "applicantSalesAccount",
             app_pos.name AS "applicantPosition",
             app_ou.name AS "applicantUnitName",
             lr.approver_position_id::text AS "approverPositionId",
             approver_pos.name AS "approverPositionName",
             lt.id::text AS "leaveTypeId",
             lt.code AS "leaveTypeCode",
             lt.name AS "leaveTypeName",
             ls.id::text AS "statusId",
             ls.code AS "statusCode",
             ls.name AS "statusName",
             lr.start_date::text AS "startDate",
             lr.end_date::text AS "endDate",
             lr.reason,
             lr.attachment_keys AS "attachmentKeys",
             lr.submitted_at AS "submittedAt",
             dec_u.full_name AS "decidedByName",
             lr.decided_at AS "decidedAt"
      FROM leave_requests lr
      JOIN users app_u ON app_u.id = lr.applicant_user_id
      JOIN user_assignments app_ua ON app_ua.id = lr.applicant_assignment_id
      JOIN positions app_pos ON app_pos.id = app_ua.position_id
      JOIN organization_units app_ou ON app_ou.id = app_pos.organization_unit_id
      JOIN positions approver_pos ON approver_pos.id = lr.approver_position_id
      JOIN leave_types lt ON lt.id = lr.leave_type_id
      JOIN leave_statuses ls ON ls.id = lr.status_id
      LEFT JOIN users dec_u ON dec_u.id = lr.decided_by
      WHERE 1=1
      """;

  public LeaveRepository(DSLContext dsl, NamedParameterJdbcTemplate jdbc) {
    this.dsl = dsl;
    this.jdbc = jdbc;
  }

  private List<LeaveView> query(String where, MapSqlParameterSource params) {
    return jdbc.query(
        BASE_SQL
            + where
            + " ORDER BY CASE ls.code WHEN 'PENDING' THEN 0 ELSE 1 END,lr.submitted_at DESC,lr.id",
        params,
        (r, n) ->
            new LeaveView(
                uuid(r, "leaveRequestId"),
                uuid(r, "applicantUserId"),
                r.getString("applicantName"),
                r.getString("applicantSalesAccount"),
                r.getString("applicantPosition"),
                r.getString("applicantUnitName"),
                uuid(r, "approverPositionId"),
                r.getString("approverPositionName"),
                uuid(r, "leaveTypeId"),
                r.getString("leaveTypeCode"),
                r.getString("leaveTypeName"),
                uuid(r, "statusId"),
                r.getString("statusCode"),
                r.getString("statusName"),
                date(r, "startDate"),
                date(r, "endDate"),
                r.getString("reason"),
                strings(r, "attachmentKeys"),
                instant(r, "submittedAt"),
                r.getString("decidedByName"),
                instant(r, "decidedAt")));
  }

  public List<LeaveView> mine(UUID user) {
    return query(" AND lr.applicant_user_id=:user", new MapSqlParameterSource("user", user));
  }

  public List<LeaveView> approvals(UUID actor, Set<UUID> users, Set<UUID> positions) {
    if (users.isEmpty() && positions.isEmpty()) return List.of();
    var params = new MapSqlParameterSource("actor", actor);
    var clauses = new ArrayList<String>();
    if (!users.isEmpty()) {
      clauses.add("lr.applicant_user_id IN (:users)");
      params.addValue("users", users);
    }
    if (!positions.isEmpty()) {
      clauses.add("lr.approver_position_id IN (:positions)");
      params.addValue("positions", positions);
    }
    return query(
        " AND lr.applicant_user_id<>:actor AND (" + String.join(" OR ", clauses) + ")", params);
  }

  public UUID create(
      UUID user,
      UUID assignment,
      UUID approver,
      UUID type,
      UUID status,
      LocalDate start,
      LocalDate end,
      String reason,
      List<String> keys,
      Instant now) {
    return dsl.insertInto(LEAVE_REQUESTS)
        .set(LEAVE_REQUESTS.APPLICANT_USER_ID, user)
        .set(LEAVE_REQUESTS.APPLICANT_ASSIGNMENT_ID, assignment)
        .set(LEAVE_REQUESTS.APPROVER_POSITION_ID, approver)
        .set(LEAVE_REQUESTS.LEAVE_TYPE_ID, type)
        .set(LEAVE_REQUESTS.STATUS_ID, status)
        .set(LEAVE_REQUESTS.START_DATE, start)
        .set(LEAVE_REQUESTS.END_DATE, end)
        .set(LEAVE_REQUESTS.REASON, reason)
        .set(LEAVE_REQUESTS.ATTACHMENT_KEYS, keys.toArray(String[]::new))
        .set(LEAVE_REQUESTS.SUBMITTED_AT, now.atOffset(ZoneOffset.UTC))
        .returning(LEAVE_REQUESTS.ID)
        .fetchOne()
        .get(LEAVE_REQUESTS.ID);
  }

  public Optional<LeaveState> lock(UUID id) {
    // Lock the request before joining mutable status: concurrent decisions must see the committed
    // winner.
    return dsl.selectFrom(LEAVE_REQUESTS)
        .where(LEAVE_REQUESTS.ID.eq(id))
        .forUpdate()
        .fetchOptional()
        .map(
            r -> {
              String code =
                  dsl.select(LEAVE_STATUSES.CODE)
                      .from(LEAVE_STATUSES)
                      .where(LEAVE_STATUSES.ID.eq(r.get(LEAVE_REQUESTS.STATUS_ID)))
                      .fetchOne(LEAVE_STATUSES.CODE);
              return new LeaveState(
                  r.get(LEAVE_REQUESTS.ID),
                  r.get(LEAVE_REQUESTS.APPLICANT_USER_ID),
                  r.get(LEAVE_REQUESTS.APPROVER_POSITION_ID),
                  code,
                  r.get(LEAVE_REQUESTS.START_DATE),
                  r.get(LEAVE_REQUESTS.END_DATE));
            });
  }

  public void decide(UUID id, UUID status, UUID actor, Instant now) {
    dsl.update(LEAVE_REQUESTS)
        .set(LEAVE_REQUESTS.STATUS_ID, status)
        .set(LEAVE_REQUESTS.DECIDED_BY, actor)
        .set(LEAVE_REQUESTS.DECIDED_AT, now.atOffset(ZoneOffset.UTC))
        .where(LEAVE_REQUESTS.ID.eq(id))
        .execute();
  }

  public void attendance(LeaveState request, UUID mode) {
    jdbc.update(
        """
INSERT INTO attendance(user_id,business_date,work_mode_id,leave_request_id)
SELECT :user,day::date,:mode,:leave FROM generate_series(CAST(:start AS date),CAST(:end AS date),interval '1 day') day
ON CONFLICT(user_id,business_date) DO UPDATE SET work_mode_id=EXCLUDED.work_mode_id,leave_request_id=EXCLUDED.leave_request_id
""",
        new MapSqlParameterSource("user", request.applicantUserId())
            .addValue("start", request.startDate())
            .addValue("end", request.endDate())
            .addValue("mode", mode)
            .addValue("leave", request.id()));
  }
}
