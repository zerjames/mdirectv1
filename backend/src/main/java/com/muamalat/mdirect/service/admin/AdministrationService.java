package com.muamalat.mdirect.service.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import static com.muamalat.mdirect.repository.admin.AdminRepository.values;
import static org.jooq.impl.DSL.*;

import com.muamalat.mdirect.dto.request.admin.AdminRequests.*;
import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.model.master.ManagedMaster;
import com.muamalat.mdirect.repository.admin.AdminRepository;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.Table;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class AdministrationService {
  private final AdminAccess access;
  private final AdminRepository rows;
  private final DSLContext dsl;
  private final PasswordEncoder passwords;
  private final Clock clock;

  public AdministrationService(AdminAccess access, AdminRepository rows, DSLContext dsl,
      PasswordEncoder passwords, Clock clock) {
    this.access = access; this.rows = rows; this.dsl = dsl; this.passwords = passwords; this.clock = clock;
  }

  public List<AdminRecordResponse> list(UUID actor, Table<?> table, int offset, int limit) {
    access.require(actor);
    return rows.list(table, noCondition(), offset, limit);
  }

  public AdminRecordResponse get(UUID actor, Table<?> table, UUID id) {
    access.require(actor);
    var result = rows.get(table, id);
    if (table == USERS) {
      result.data().put("roleIds", rows.links(USER_ROLES, USER_ROLES.USER_ID, id, USER_ROLES.ROLE_ID));
      result.data().put("monitoringUnitIds", rows.links(USER_MONITORING_SCOPES,
          USER_MONITORING_SCOPES.USER_ID, id, USER_MONITORING_SCOPES.ORGANIZATION_UNIT_ID));
      result.data().put("targetIds", rows.links(USER_TARGETS, USER_TARGETS.USER_ID, id, USER_TARGETS.TARGET_ID));
    } else if (table == CUSTOMERS) {
      result.data().put("segmentIds", rows.links(CUSTOMER_SEGMENTS,
          CUSTOMER_SEGMENTS.CUSTOMER_ID, id, CUSTOMER_SEGMENTS.SEGMENT_ID));
    }
    return result;
  }

  private AdminRecordResponse save(Table<?> table, UUID id, Map<Field<?>, Object> fields) {
    return id == null ? rows.create(table, fields) : rows.update(table, id, fields);
  }

  public static void objectKeys(Collection<String> keys) {
    if (keys.stream().anyMatch(k -> k == null || k.isBlank()
        || k.matches("(?i)^(https?|data|file):.*")))
      throw BusinessException.badRequest("Media harus berupa object key, bukan URL atau data file.");
  }

  public static boolean sameDatabaseTime(OffsetDateTime stored, OffsetDateTime input) {
    // PostgreSQL timestamps round to microseconds; Java inputs can contain nanoseconds.
    return Duration.between(stored.toInstant(), input.toInstant()).abs().compareTo(Duration.ofNanos(1000)) < 0;
  }

  public AdminRecordResponse master(UUID actor, ManagedMaster resource, UUID id, Master request) {
    access.require(actor);
    var t = resource.table;
    var fields = values(t.field("code"), request.code().trim().toUpperCase(Locale.ROOT),
        t.field("name"), request.name().trim(), t.field("is_active"), request.isActive());
    if (id != null) {
      var old = rows.lock(t, id);
      if (!old.get("code", String.class).equals(fields.get(t.field("code"))))
        throw BusinessException.conflict("Kode master tidak dapat diganti; buat pilihan baru.");
      protectMaster(resource, old, !request.isActive());
    }
    if (resource == ManagedMaster.SEGMENTS) fields.put(SEGMENTS.DESCRIPTION, request.description());
    else if (request.description() != null)
      throw BusinessException.badRequest("description hanya tersedia untuk segments.");
    if (resource == ManagedMaster.STATUSES) {
      if (request.statusClassId() == null) throw BusinessException.badRequest("statusClassId wajib.");
      var statusClass = rows.get(STATUS_CLASSES, request.statusClassId());
      if (!Boolean.TRUE.equals(statusClass.data().get("isActive")))
        throw BusinessException.badRequest("Kelas status tidak aktif.");
      if (id != null && !Objects.equals(rows.lock(STATUSES, id).get(STATUSES.STATUS_CLASS_ID), request.statusClassId()))
        throw BusinessException.conflict("Kelas status existing tidak dapat diganti.");
      fields.put(STATUSES.STATUS_CLASS_ID, request.statusClassId());
    } else if (request.statusClassId() != null)
      throw BusinessException.badRequest("statusClassId hanya tersedia untuk statuses.");
    if (resource == ManagedMaster.STATUS_CLASSES
        && !Set.of("OPEN", "PENDING", "CLOSED").contains(request.code().trim().toUpperCase(Locale.ROOT)))
      throw BusinessException.badRequest("Kelas status yang didukung: OPEN, PENDING, CLOSED.");
    return save(t, id, fields);
  }

  private void protectMaster(ManagedMaster resource, org.jooq.Record row, boolean removing) {
    if (!removing) return;
    String code = row.get("code", String.class);
    boolean required = switch (resource) {
      case ROLES -> code.equals("ADMIN");
      case STATUS_CLASSES -> Set.of("OPEN", "PENDING", "CLOSED").contains(code);
      case STATUSES -> Set.of("OPEN", "CLOSED_BY_SYSTEM").contains(code);
      case LEAD_TYPES -> Set.of("OWN_LEAD", "CAMPAIGN").contains(code);
      case LEAVE_STATUSES -> Set.of("PENDING", "APPROVED", "REJECTED").contains(code);
      case WORK_MODES -> Set.of("WFH", "WFO", "CUTI").contains(code);
      case LEAD_EVENT_TYPES -> Set.of("LEAD_CREATED", "LEAD_REASSIGNED", "LEAD_SYSTEM_CLOSED",
          "LEAD_UPDATED", "ACTIVITY_CORRECTED").contains(code);
      case CUSTOMER_CATEGORIES -> code.equals("INDIVIDU");
      case SEGMENTS -> code.equals("LEADS_HO");
      case PRODUCTS -> code.equals("FUNDING");
      default -> false;
    };
    if (required) throw BusinessException.conflict("Pilihan ini diperlukan oleh alur aplikasi.");
  }

  public void deleteMaster(UUID actor, ManagedMaster resource, UUID id) {
    access.require(actor);
    protectMaster(resource, rows.lock(resource.table, id), true);
    rows.delete(resource.table, id);
  }

  public AdminRecordResponse user(UUID actor, UUID id, User r) {
    lockAdminMembership(actor);
    if (r.avatarObjectKey() != null) objectKeys(List.of(r.avatarObjectKey()));
    if (id == null && r.password() == null) throw BusinessException.badRequest("Password wajib untuk user baru.");
    if (r.password() != null && r.password().getBytes(StandardCharsets.UTF_8).length > 72)
      throw BusinessException.badRequest("Password maksimal 72 byte UTF-8.");
    UUID adminRole = dsl.select(ROLES.ID).from(ROLES).where(ROLES.CODE.eq("ADMIN")).fetchOne(ROLES.ID);
    if (actor.equals(id) && (!r.isActive() || !r.roleIds().contains(adminRole)))
      throw BusinessException.conflict("Admin tidak dapat menonaktifkan atau mencabut haknya sendiri.");
    var identifiers = List.of(r.username().trim().toLowerCase(Locale.ROOT), r.salesAccount().trim().toLowerCase(Locale.ROOT));
    if (dsl.fetchExists(dsl.selectOne().from(USERS)
        .where(lower(USERS.USERNAME).in(identifiers).or(lower(USERS.SALES_ACCOUNT).in(identifiers)))
        .and(id == null ? noCondition() : USERS.ID.ne(id))))
      throw BusinessException.conflict("Username atau kode sales sudah dipakai akun lain.");
    var fields = values(USERS.USERNAME, r.username().trim(), USERS.SALES_ACCOUNT, r.salesAccount().trim(),
        USERS.FULL_NAME, r.fullName().trim(), USERS.AVATAR_OBJECT_KEY, r.avatarObjectKey(), USERS.IS_ACTIVE, r.isActive());
    if (r.password() != null) fields.put(USERS.PASSWORD_HASH, passwords.encode(r.password()));
    if (id != null) rows.lock(USERS, id);
    var result = save(USERS, id, fields);
    UUID key = result.id();
    rows.replaceLinks(USER_ROLES, USER_ROLES.USER_ID, key, USER_ROLES.ROLE_ID, r.roleIds());
    rows.replaceLinks(USER_MONITORING_SCOPES, USER_MONITORING_SCOPES.USER_ID, key,
        USER_MONITORING_SCOPES.ORGANIZATION_UNIT_ID, r.monitoringUnitIds());
    rows.replaceLinks(USER_TARGETS, USER_TARGETS.USER_ID, key, USER_TARGETS.TARGET_ID, r.targetIds());
    if (id != null && (!r.isActive() || r.password() != null))
      dsl.update(LOGINS).set(LOGINS.REVOKED_AT, OffsetDateTime.now(clock))
          .where(LOGINS.USER_ID.eq(id).and(LOGINS.REVOKED_AT.isNull())).execute();
    return get(actor, USERS, key);
  }

  public AdminRecordResponse unit(UUID actor, UUID id, Unit r) {
    access.require(actor);
    return save(ORGANIZATION_UNITS, id, values(ORGANIZATION_UNITS.PARENT_UNIT_ID, r.parentUnitId(),
        ORGANIZATION_UNITS.CODE, r.code().trim(), ORGANIZATION_UNITS.NAME, r.name().trim(),
        ORGANIZATION_UNITS.ADDRESS, r.address(), ORGANIZATION_UNITS.REGION, r.region(),
        ORGANIZATION_UNITS.IS_ACTIVE, r.isActive()));
  }

  public AdminRecordResponse position(UUID actor, UUID id, Position r) {
    access.require(actor);
    if (id != null) rows.lock(POSITIONS, id);
    return save(POSITIONS, id, values(POSITIONS.ORGANIZATION_UNIT_ID, r.organizationUnitId(),
        POSITIONS.REPORTS_TO_POSITION_ID, r.reportsToPositionId(), POSITIONS.CODE, r.code().trim(),
        POSITIONS.NAME, r.name().trim(), POSITIONS.IS_ACTIVE, r.isActive()));
  }

  public AdminRecordResponse assignment(UUID actor, UUID id, Assignment r) {
    access.require(actor);
    if (!Boolean.TRUE.equals(rows.get(USERS, r.userId()).data().get("isActive"))
        || !Boolean.TRUE.equals(rows.get(POSITIONS, r.positionId()).data().get("isActive")))
      throw BusinessException.badRequest("Penempatan memerlukan user dan kursi aktif.");
    if (r.validUntil() != null && !r.validUntil().isAfter(r.validFrom()))
      throw BusinessException.badRequest("validUntil harus setelah validFrom.");
    if (id != null) {
      var old = rows.lock(USER_ASSIGNMENTS, id);
      if (!Objects.equals(old.get(USER_ASSIGNMENTS.USER_ID), r.userId())
          || !Objects.equals(old.get(USER_ASSIGNMENTS.POSITION_ID), r.positionId())
          || !sameDatabaseTime(old.get(USER_ASSIGNMENTS.VALID_FROM), r.validFrom()))
        throw BusinessException.conflict("Akhiri penempatan lama lalu buat penempatan baru; identitas historis tidak diubah.");
      if (r.validUntil() != null && dsl.fetchExists(dsl.selectOne().from(LEAVE_REQUESTS)
          .where(LEAVE_REQUESTS.APPLICANT_ASSIGNMENT_ID.eq(id)
              .and(LEAVE_REQUESTS.SUBMITTED_AT.ge(r.validUntil())))))
        throw BusinessException.conflict("Periode baru tidak mencakup pengajuan yang sudah tercatat.");
    }
    return save(USER_ASSIGNMENTS, id, values(USER_ASSIGNMENTS.USER_ID, r.userId(),
        USER_ASSIGNMENTS.POSITION_ID, r.positionId(), USER_ASSIGNMENTS.IS_PRIMARY, r.isPrimary(),
        USER_ASSIGNMENTS.VALID_FROM, r.validFrom(), USER_ASSIGNMENTS.VALID_UNTIL, r.validUntil()));
  }

  public AdminRecordResponse customer(UUID actor, UUID id, Customer r) {
    access.require(actor);
    if (id != null) rows.lock(CUSTOMERS, id);
    var result = save(CUSTOMERS, id, values(CUSTOMERS.REFERENCE_NO, r.referenceNo().trim(),
        CUSTOMERS.NAME, r.name().trim(), CUSTOMERS.CUSTOMER_CATEGORY_ID, r.customerCategoryId()));
    rows.replaceLinks(CUSTOMER_SEGMENTS, CUSTOMER_SEGMENTS.CUSTOMER_ID, result.id(),
        CUSTOMER_SEGMENTS.SEGMENT_ID, r.segmentIds());
    return get(actor, CUSTOMERS, result.id());
  }

  public AdminRecordResponse target(UUID actor, UUID id, Target r) {
    access.require(actor);
    return save(TARGETS, id, values(TARGETS.NAME, r.name().trim(), TARGETS.TARGET_VALUE, r.targetValue(),
        TARGETS.DESCRIPTION, r.description(), TARGETS.IS_ACTIVE, r.isActive()));
  }

  public AdminRecordResponse content(UUID actor, UUID id, Content r) {
    access.require(actor); objectKeys(r.mediaKeys());
    var fields = values(CONTENT_ITEMS.CONTENT_TYPE_ID, r.contentTypeId(), CONTENT_ITEMS.CATEGORY_ID, r.categoryId(),
        CONTENT_ITEMS.TITLE, r.title().trim(), CONTENT_ITEMS.SUBTITLE, r.subtitle(), CONTENT_ITEMS.BODY, r.body(),
        CONTENT_ITEMS.MEDIA_KEYS, r.mediaKeys().toArray(String[]::new), CONTENT_ITEMS.PUBLISHED_AT, r.publishedAt(),
        CONTENT_ITEMS.IS_FEATURED, r.isFeatured(), CONTENT_ITEMS.IS_ACTIVE, r.isActive());
    if (id == null) fields.put(CONTENT_ITEMS.CREATED_BY, actor);
    return save(CONTENT_ITEMS, id, fields);
  }

  public AdminRecordResponse contentRule(UUID actor, UUID id, ContentRule r) {
    access.require(actor);
    return save(CONTENT_TARGET_RULES, id, values(CONTENT_TARGET_RULES.CONTENT_ITEM_ID, r.contentItemId(),
        CONTENT_TARGET_RULES.USER_ID, r.userId(), CONTENT_TARGET_RULES.ORGANIZATION_UNIT_ID, r.organizationUnitId(),
        CONTENT_TARGET_RULES.POSITION_ID, r.positionId(), CONTENT_TARGET_RULES.ROLE_ID, r.roleId(),
        CONTENT_TARGET_RULES.LEAD_ID, r.leadId(), CONTENT_TARGET_RULES.PRODUCT_ID, r.productId(),
        CONTENT_TARGET_RULES.SEGMENT_ID, r.segmentId(), CONTENT_TARGET_RULES.LEAD_TYPE_ID, r.leadTypeId(),
        CONTENT_TARGET_RULES.STATUS_CLASS_ID, r.statusClassId(), CONTENT_TARGET_RULES.INCLUDE_DESCENDANTS, r.includeDescendants()));
  }

  public void delete(UUID actor, Table<?> table, UUID id) {
    if (table == USERS) lockAdminMembership(actor); else access.require(actor);
    rows.lock(table, id);
    if (table == USERS) {
      if (actor.equals(id)) throw BusinessException.conflict("Admin tidak dapat menghapus dirinya sendiri.");
      dsl.deleteFrom(USER_ROLES).where(USER_ROLES.USER_ID.eq(id)).execute();
      dsl.deleteFrom(USER_TARGETS).where(USER_TARGETS.USER_ID.eq(id)).execute();
      dsl.deleteFrom(USER_MONITORING_SCOPES).where(USER_MONITORING_SCOPES.USER_ID.eq(id)).execute();
    } else if (table == CUSTOMERS) {
      dsl.deleteFrom(CUSTOMER_SEGMENTS).where(CUSTOMER_SEGMENTS.CUSTOMER_ID.eq(id)).execute();
    } else if (table == CONTENT_ITEMS) {
      if (dsl.fetchExists(dsl.selectOne().from(CONTENT_DELIVERIES).where(CONTENT_DELIVERIES.CONTENT_ITEM_ID.eq(id))))
        throw BusinessException.conflict("Konten sudah didistribusikan; nonaktifkan untuk mempertahankan riwayat baca.");
      dsl.deleteFrom(CONTENT_TARGET_RULES).where(CONTENT_TARGET_RULES.CONTENT_ITEM_ID.eq(id)).execute();
    } else if (table == TARGETS) {
      dsl.deleteFrom(USER_TARGETS).where(USER_TARGETS.TARGET_ID.eq(id)).execute();
    }
    rows.delete(table, id);
  }

  private void lockAdminMembership(UUID actor) {
    access.require(actor);
    dsl.selectFrom(ROLES).where(ROLES.CODE.eq("ADMIN")).forUpdate().fetchOne();
    access.require(actor);
  }

  public void revokeSession(UUID actor, UUID id) {
    access.require(actor);
    rows.lock(LOGINS, id);
    dsl.update(LOGINS).set(LOGINS.REVOKED_AT, OffsetDateTime.now(clock)).where(LOGINS.ID.eq(id)).execute();
  }
}
