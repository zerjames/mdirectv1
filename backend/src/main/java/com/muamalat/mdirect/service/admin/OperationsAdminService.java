package com.muamalat.mdirect.service.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import static com.muamalat.mdirect.repository.admin.AdminRepository.values;

import com.muamalat.mdirect.dto.request.admin.AdminRequests.*;
import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.model.lead.NewLeadEvent;
import com.muamalat.mdirect.repository.activity.ActivityRepository;
import com.muamalat.mdirect.repository.admin.AdminRepository;
import com.muamalat.mdirect.repository.lead.LeadRepository;
import com.muamalat.mdirect.repository.master.*;
import com.muamalat.mdirect.service.master.ActivityPolicy;
import com.muamalat.mdirect.service.user.UserService;
import java.time.*;
import java.util.*;
import org.jooq.DSLContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class OperationsAdminService {
  private final AdminAccess access;
  private final AdminRepository rows;
  private final DSLContext dsl;
  private final UserService users;
  private final MasterRepository masters;
  private final LeadRepository leads;
  private final ActivityRepository activities;
  private final Clock clock;

  public OperationsAdminService(AdminAccess access, AdminRepository rows, DSLContext dsl,
      UserService users, MasterRepository masters, LeadRepository leads, ActivityRepository activities, Clock clock) {
    this.access = access; this.rows = rows; this.dsl = dsl; this.users = users;
    this.masters = masters; this.leads = leads; this.activities = activities; this.clock = clock;
  }

  public AdminRecordResponse lead(UUID actor, UUID id, Lead r) {
    access.require(actor);
    rows.get(CUSTOMERS, r.customerId());
    masters.require(MasterTable.SEGMENT, r.segmentId().toString());
    masters.require(MasterTable.PRODUCT, r.productId().toString());
    masters.require(MasterTable.LEAD_TYPE, r.leadTypeId().toString());
    var destination = users.primary(r.assignedToUserId());
    var fields = values(LEADS.CUSTOMER_ID, r.customerId(), LEADS.SEGMENT_ID, r.segmentId(),
        LEADS.PRODUCT_ID, r.productId(), LEADS.LEAD_TYPE_ID, r.leadTypeId(),
        LEADS.ASSIGNED_TO_USER_ID, r.assignedToUserId(), LEADS.ORGANIZATION_UNIT_ID, destination.unitId(),
        LEADS.AMOUNT, r.amount(), LEADS.CURRENCY_CODE, r.currencyCode(), LEADS.DUE_DATE, r.dueDate(),
        LEADS.EXPIRED_DATE, r.expiredDate(), LEADS.REMARKS, r.remarks());
    if (!dsl.fetchExists(dsl.selectOne().from(CUSTOMER_SEGMENTS)
        .where(CUSTOMER_SEGMENTS.CUSTOMER_ID.eq(r.customerId()).and(CUSTOMER_SEGMENTS.SEGMENT_ID.eq(r.segmentId())))))
      throw BusinessException.badRequest("Nasabah belum terdaftar pada segment ini.");
    if (id == null) {
      UUID open = masters.requiredCode(MasterTable.STATUS, "OPEN");
      fields.put(LEADS.CREATED_BY, actor); fields.put(LEADS.CURRENT_STATUS_ID, open);
      var result = rows.create(LEADS, fields);
      event(actor, result.id(), "LEAD_CREATED", null, r.assignedToUserId(), null, open, "Lead dibuat oleh admin");
      return result;
    }
    var old = rows.lock(LEADS, id);
    if (!old.get(LEADS.CUSTOMER_ID).equals(r.customerId())
        && dsl.fetchExists(dsl.selectOne().from(LEAD_ACTIVITIES).where(LEAD_ACTIVITIES.LEAD_ID.eq(id))))
      throw BusinessException.conflict("Nasabah lead beraktivitas tidak dapat diganti.");
    var result = rows.update(LEADS, id, fields);
    String type = old.get(LEADS.ASSIGNED_TO_USER_ID).equals(r.assignedToUserId()) ? "LEAD_UPDATED" : "LEAD_REASSIGNED";
    event(actor, id, type, old.get(LEADS.ASSIGNED_TO_USER_ID), r.assignedToUserId(),
        old.get(LEADS.CURRENT_STATUS_ID), old.get(LEADS.CURRENT_STATUS_ID), "Perubahan administratif lead");
    return result;
  }

  private void event(UUID actor, UUID lead, String code, UUID previousOwner, UUID owner,
      UUID previousStatus, UUID status, String remarks) {
    leads.event(new NewLeadEvent(lead, masters.requiredCode(MasterTable.EVENT_TYPE, code), actor,
        previousOwner, owner, previousStatus, status, clock.instant(), remarks));
  }

  public void deleteLead(UUID actor, UUID id) {
    access.require(actor); rows.lock(LEADS, id);
    UUID created = masters.requiredCode(MasterTable.EVENT_TYPE, "LEAD_CREATED");
    if (dsl.fetchExists(dsl.selectOne().from(LEAD_ACTIVITIES).where(LEAD_ACTIVITIES.LEAD_ID.eq(id)))
        || dsl.fetchExists(dsl.selectOne().from(LEAD_COMMENTS).where(LEAD_COMMENTS.LEAD_ID.eq(id)))
        || dsl.fetchExists(dsl.selectOne().from(LEAD_EVENTS)
            .where(LEAD_EVENTS.LEAD_ID.eq(id).and(LEAD_EVENTS.EVENT_TYPE_ID.ne(created)))))
      throw BusinessException.conflict("Lead memiliki riwayat bisnis; gunakan status Closed.");
    dsl.deleteFrom(LEAD_EVENTS).where(LEAD_EVENTS.LEAD_ID.eq(id)).execute();
    rows.delete(LEADS, id);
  }

  public AdminRecordResponse attendance(UUID actor, UUID id, Attendance r) {
    access.require(actor); users.requireActive(r.userId());
    masters.require(MasterTable.WORK_MODE, r.workModeId().toString());
    if (id != null) {
      var old = rows.lock(ATTENDANCE, id);
      if (old.get(ATTENDANCE.LEAVE_REQUEST_ID) != null)
        throw BusinessException.conflict("Absensi hasil approval cuti tidak boleh dikoreksi terpisah.");
    }
    var fields = values(ATTENDANCE.USER_ID, r.userId(), ATTENDANCE.BUSINESS_DATE, r.businessDate(),
        ATTENDANCE.WORK_MODE_ID, r.workModeId(), ATTENDANCE.LEAVE_REQUEST_ID, r.leaveRequestId());
    return id == null ? rows.create(ATTENDANCE, fields) : rows.update(ATTENDANCE, id, fields);
  }

  public void deleteAttendance(UUID actor, UUID id) {
    access.require(actor);
    if (rows.lock(ATTENDANCE, id).get(ATTENDANCE.LEAVE_REQUEST_ID) != null)
      throw BusinessException.conflict("Absensi hasil approval cuti tidak boleh dihapus terpisah.");
    rows.delete(ATTENDANCE, id);
  }

  public AdminRecordResponse leave(UUID actor, UUID id, Leave r) {
    access.require(actor); AdministrationService.objectKeys(r.attachmentKeys());
    if (r.endDate().isBefore(r.startDate())) throw BusinessException.badRequest("Rentang tanggal tidak valid.");
    masters.require(MasterTable.LEAVE_TYPE, r.leaveTypeId().toString());
    var fields = values(LEAVE_REQUESTS.LEAVE_TYPE_ID, r.leaveTypeId(), LEAVE_REQUESTS.START_DATE, r.startDate(),
        LEAVE_REQUESTS.END_DATE, r.endDate(), LEAVE_REQUESTS.REASON, r.reason().trim(),
        LEAVE_REQUESTS.ATTACHMENT_KEYS, r.attachmentKeys().toArray(String[]::new));
    if (id == null) {
      var assignment = users.primary(r.applicantUserId());
      if (assignment.supervisorPositionId() == null) throw BusinessException.conflict("Pemohon belum memiliki atasan langsung.");
      fields.put(LEAVE_REQUESTS.APPLICANT_USER_ID, r.applicantUserId());
      fields.put(LEAVE_REQUESTS.APPLICANT_ASSIGNMENT_ID, assignment.id());
      fields.put(LEAVE_REQUESTS.APPROVER_POSITION_ID, assignment.supervisorPositionId());
      fields.put(LEAVE_REQUESTS.STATUS_ID, masters.requiredCode(MasterTable.LEAVE_STATUS, "PENDING"));
      fields.put(LEAVE_REQUESTS.SUBMITTED_AT, OffsetDateTime.now(clock));
      return rows.create(LEAVE_REQUESTS, fields);
    }
    var old = pendingLeave(id);
    if (!old.get(LEAVE_REQUESTS.APPLICANT_USER_ID).equals(r.applicantUserId()))
      throw BusinessException.conflict("Identitas pemohon tidak dapat diganti.");
    return rows.update(LEAVE_REQUESTS, id, fields);
  }

  private org.jooq.Record pendingLeave(UUID id) {
    var old = rows.lock(LEAVE_REQUESTS, id);
    if (!old.get(LEAVE_REQUESTS.STATUS_ID).equals(masters.requiredCode(MasterTable.LEAVE_STATUS, "PENDING")))
      throw BusinessException.conflict("Pengajuan yang sudah diputuskan tidak dapat diubah atau dihapus.");
    return old;
  }

  public void deleteLeave(UUID actor, UUID id) {
    access.require(actor); pendingLeave(id); rows.delete(LEAVE_REQUESTS, id);
  }

  public AdminRecordResponse comment(UUID actor, UUID id, Comment r) {
    access.require(actor); rows.lock(LEADS, r.leadId());
    var fields = values(LEAD_COMMENTS.LEAD_ID, r.leadId(), LEAD_COMMENTS.BODY, r.body().trim());
    if (id == null) {
      fields.put(LEAD_COMMENTS.AUTHOR_USER_ID, actor);
      return rows.create(LEAD_COMMENTS, fields);
    }
    if (!rows.lock(LEAD_COMMENTS, id).get(LEAD_COMMENTS.LEAD_ID).equals(r.leadId()))
      throw BusinessException.conflict("Komentar tidak dapat dipindah ke lead lain.");
    return rows.update(LEAD_COMMENTS, id, fields);
  }

  public AdminRecordResponse activityDetail(UUID actor, UUID id) {
    access.require(actor);
    var result = rows.get(ACTIVITIES, id);
    result.data().put("results", dsl.selectFrom(LEAD_ACTIVITIES)
        .where(LEAD_ACTIVITIES.ACTIVITY_ID.eq(id)).orderBy(LEAD_ACTIVITIES.LEAD_ID).fetchMaps());
    return result;
  }

  public AdminRecordResponse activity(UUID actor, UUID id, Activity r) {
    access.require(actor); users.requireActive(r.performedBy()); AdministrationService.objectKeys(r.photoKeys());
    var type = masters.require(MasterTable.ACTIVITY_TYPE, r.activityTypeId().toString());
    if ((r.latitude() == null) != (r.longitude() == null)
        || (ActivityPolicy.requiresGeotag(type.code(), type.name()) && r.latitude() == null))
      throw BusinessException.badRequest("Aktivitas ini memerlukan koordinat lokasi lengkap.");
    if (r.occurredAt().toInstant().isAfter(clock.instant()))
      throw BusinessException.badRequest("Waktu aktivitas tidak boleh di masa depan.");
    var ids = r.results().stream().map(ActivityResult::leadId).sorted().toList();
    if (new HashSet<>(ids).size() != ids.size()) throw BusinessException.badRequest("Lead hasil aktivitas harus unik.");
    org.jooq.Record old = id == null ? null : rows.lock(ACTIVITIES, id);
    if (old != null) {
      var previous = dsl.select(LEAD_ACTIVITIES.LEAD_ID).from(LEAD_ACTIVITIES)
          .where(LEAD_ACTIVITIES.ACTIVITY_ID.eq(id)).fetchSet(LEAD_ACTIVITIES.LEAD_ID);
      if (!previous.equals(new HashSet<>(ids)) || !old.get(ACTIVITIES.PERFORMED_BY).equals(r.performedBy())
          || !AdministrationService.sameDatabaseTime(old.get(ACTIVITIES.OCCURRED_AT), r.occurredAt()))
        throw BusinessException.conflict("Lead, pelaksana, dan waktu aktivitas historis tidak dapat diganti.");
    }
    for (UUID lead : ids) {
      var state = leads.state(lead, true).orElseThrow(() -> BusinessException.notFound("Lead tidak ditemukan."));
      if (id == null && !state.canFollowUp(LocalDate.now(clock)))
        throw BusinessException.conflict("Lead sudah selesai atau expired.");
      if (id != null) requireLatestActivity(lead, id);
      if (id == null && dsl.fetchExists(dsl.selectOne().from(LEAD_ACTIVITIES).join(ACTIVITIES)
          .on(ACTIVITIES.ID.eq(LEAD_ACTIVITIES.ACTIVITY_ID)).where(LEAD_ACTIVITIES.LEAD_ID.eq(lead)
              .and(ACTIVITIES.OCCURRED_AT.ge(r.occurredAt())))))
        throw BusinessException.conflict("Waktu aktivitas harus setelah aktivitas terakhir lead.");
    }
    var fields = values(ACTIVITIES.ACTIVITY_TYPE_ID, r.activityTypeId(), ACTIVITIES.PERFORMED_BY, r.performedBy(),
        ACTIVITIES.OCCURRED_AT, r.occurredAt(), ACTIVITIES.DESCRIPTION, r.description(),
        ACTIVITIES.PHOTO_KEYS, r.photoKeys().toArray(String[]::new), ACTIVITIES.LATITUDE, r.latitude(),
        ACTIVITIES.LONGITUDE, r.longitude(), ACTIVITIES.LOCATION_ADDRESS, r.locationAddress());
    var saved = id == null ? rows.create(ACTIVITIES, fields) : rows.update(ACTIVITIES, id, fields);
    if (id != null) dsl.deleteFrom(LEAD_ACTIVITIES).where(LEAD_ACTIVITIES.ACTIVITY_ID.eq(id)).execute();
    for (var result : r.results()) {
      var status = masters.status(result.statusId().toString());
      UUID previous = rows.lock(LEADS, result.leadId()).get(LEADS.CURRENT_STATUS_ID);
      activities.result(result.leadId(), saved.id(), result.statusId(), result.nextActionDate(), result.remarks());
      leads.updateStatus(result.leadId(), status.id(), status.statusClassCode(), result.nextActionDate(), r.occurredAt().toInstant());
      if (id != null) event(actor, result.leadId(), "ACTIVITY_CORRECTED", null, null, previous, status.id(), "Koreksi aktivitas " + id);
    }
    return activityDetail(actor, saved.id());
  }

  private void requireLatestActivity(UUID lead, UUID activity) {
    UUID latest = dsl.select(ACTIVITIES.ID).from(ACTIVITIES).join(LEAD_ACTIVITIES)
        .on(LEAD_ACTIVITIES.ACTIVITY_ID.eq(ACTIVITIES.ID)).where(LEAD_ACTIVITIES.LEAD_ID.eq(lead))
        .orderBy(ACTIVITIES.OCCURRED_AT.desc(), ACTIVITIES.CREATED_AT.desc(), ACTIVITIES.ID.desc())
        .limit(1).fetchOne(ACTIVITIES.ID);
    if (!activity.equals(latest)) throw BusinessException.conflict("Hanya aktivitas terakhir setiap lead yang dapat dikoreksi.");
    UUID systemClosed = masters.requiredCode(MasterTable.STATUS, "CLOSED_BY_SYSTEM");
    if (rows.lock(LEADS, lead).get(LEADS.CURRENT_STATUS_ID).equals(systemClosed))
      throw BusinessException.conflict("Lead sudah ditutup sistem; riwayat aktivitas dipertahankan.");
  }

  public void deleteActivity(UUID actor, UUID id) {
    access.require(actor); rows.lock(ACTIVITIES, id);
    var ids = dsl.select(LEAD_ACTIVITIES.LEAD_ID).from(LEAD_ACTIVITIES)
        .where(LEAD_ACTIVITIES.ACTIVITY_ID.eq(id)).orderBy(LEAD_ACTIVITIES.LEAD_ID).fetch(LEAD_ACTIVITIES.LEAD_ID);
    for (UUID lead : ids) { rows.lock(LEADS, lead); requireLatestActivity(lead, id); }
    dsl.deleteFrom(LEAD_ACTIVITIES).where(LEAD_ACTIVITIES.ACTIVITY_ID.eq(id)).execute();
    rows.delete(ACTIVITIES, id);
    for (UUID lead : ids) {
      UUID previous = rows.lock(LEADS, lead).get(LEADS.CURRENT_STATUS_ID);
      var latest = dsl.select(LEAD_ACTIVITIES.STATUS_ID, LEAD_ACTIVITIES.NEXT_ACTION_DATE, ACTIVITIES.OCCURRED_AT)
          .from(LEAD_ACTIVITIES).join(ACTIVITIES).on(ACTIVITIES.ID.eq(LEAD_ACTIVITIES.ACTIVITY_ID))
          .where(LEAD_ACTIVITIES.LEAD_ID.eq(lead))
          .orderBy(ACTIVITIES.OCCURRED_AT.desc(), ACTIVITIES.CREATED_AT.desc(), ACTIVITIES.ID.desc()).limit(1).fetchOne();
      UUID status = latest == null ? masters.requiredCode(MasterTable.STATUS, "OPEN") : latest.get(LEAD_ACTIVITIES.STATUS_ID);
      var lookup = masters.status(status.toString());
      leads.updateStatus(lead, status, lookup.statusClassCode(), latest == null ? null : latest.get(LEAD_ACTIVITIES.NEXT_ACTION_DATE),
          latest == null ? clock.instant() : latest.get(ACTIVITIES.OCCURRED_AT).toInstant());
      event(actor, lead, "ACTIVITY_CORRECTED", null, null, previous, status, "Aktivitas terakhir dihapus: " + id);
    }
  }
}
