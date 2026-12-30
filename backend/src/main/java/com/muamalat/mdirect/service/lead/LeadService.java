package com.muamalat.mdirect.service.lead;

import com.muamalat.mdirect.dto.request.lead.*;
import com.muamalat.mdirect.dto.response.lead.*;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.mapper.LeadMapper;
import com.muamalat.mdirect.model.lead.*;
import com.muamalat.mdirect.repository.attendance.AttendanceRepository;
import com.muamalat.mdirect.repository.customer.CustomerRepository;
import com.muamalat.mdirect.repository.lead.*;
import com.muamalat.mdirect.repository.master.*;
import com.muamalat.mdirect.service.organization.AccessService;
import com.muamalat.mdirect.service.user.UserService;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LeadService {
  private final LeadRepository leads;
  private final LeadQueryRepository queries;
  private final CustomerRepository customers;
  private final MasterRepository masters;
  private final AttendanceRepository attendance;
  private final AccessService access;
  private final UserService users;
  private final LeadMapper mapper;
  private final Clock clock;

  public LeadService(
      LeadRepository leads,
      LeadQueryRepository queries,
      CustomerRepository customers,
      MasterRepository masters,
      AttendanceRepository attendance,
      AccessService access,
      UserService users,
      LeadMapper mapper,
      Clock clock) {
    this.leads = leads;
    this.queries = queries;
    this.customers = customers;
    this.masters = masters;
    this.attendance = attendance;
    this.access = access;
    this.users = users;
    this.mapper = mapper;
    this.clock = clock;
  }

  public LeadState state(UUID id, boolean lock) {
    return leads
        .state(id, lock)
        .orElseThrow(() -> BusinessException.notFound("Lead tidak ditemukan."));
  }

  private LeadResponse response(UUID id) {
    return mapper.response(
        queries
            .detail(id, LocalDate.now(clock))
            .orElseThrow(() -> BusinessException.notFound("Lead tidak ditemukan.")));
  }

  @Transactional(readOnly = true)
  public List<LeadResponse> list(
      UUID actor, UUID owner, String status, String reference, String client) {
    var scope = access.scope(actor);
    if (owner != null && !access.canViewUser(scope, owner)) throw BusinessException.forbidden();
    return queries.list(scope, owner, status, reference, client, LocalDate.now(clock)).stream()
        .map(mapper::response)
        .toList();
  }

  @Transactional(readOnly = true)
  public FollowUpQueueResponse followUpQueue(UUID actor) {
    var active =
        queries
            .list(access.scope(actor), actor, "ACTIVE", null, null, LocalDate.now(clock))
            .stream()
            .map(mapper::response)
            .toList();
    long overdue = active.stream().filter(LeadResponse::isOverdue).count();
    var items =
        active.stream()
            .filter(l -> !l.isOverdue())
            .sorted(
                Comparator.comparingInt((LeadResponse l) -> l.actionedToday() ? 1 : 0)
                    .thenComparing(
                        LeadResponse::dueDate, Comparator.nullsLast(Comparator.naturalOrder())))
            .toList();
    long done = items.stream().filter(LeadResponse::actionedToday).count();
    return new FollowUpQueueResponse(overdue, items.size() - done, done, items.size(), items);
  }

  @Transactional(readOnly = true)
  public List<LeadResponse> teamList(UUID actor, String status, String reference, String client) {
    var scope = access.scope(actor);
    access.requireMonitoring(scope);
    return queries.list(scope, null, status, reference, client, LocalDate.now(clock)).stream()
        .map(mapper::response)
        .toList();
  }

  @Transactional(readOnly = true)
  public LeadDetailResponse detail(UUID actor, UUID id) {
    var lead = state(id, false);
    var scope = access.scope(actor);
    access.requireView(scope, lead);
    var activities = queries.activities(id).stream().map(mapper::activity).toList();
    var events = queries.events(id).stream().map(mapper::event).toList();
    return new LeadDetailResponse(
        response(id),
        actor.equals(lead.ownerId()) && lead.canFollowUp(LocalDate.now(clock)),
        access.canReassign(scope, lead),
        activities,
        events,
        mapper.pipeline(activities, events),
        queries.comments(id).stream().map(mapper::comment).toList());
  }

  @Transactional
  public LeadResponse create(UUID actor, CreateLeadRequest request) {
    var assignment = users.primary(actor);
    var category =
        masters.require(
            MasterTable.CUSTOMER_CATEGORY, defaultKey(request.customerCategoryId(), "INDIVIDU"));
    var segment = masters.require(MasterTable.SEGMENT, defaultKey(request.segmentId(), "LEADS_HO"));
    var product = masters.require(MasterTable.PRODUCT, defaultKey(request.productId(), "FUNDING"));
    var type = masters.require(MasterTable.LEAD_TYPE, defaultKey(request.leadTypeId(), "OWN_LEAD"));
    UUID open = masters.requiredCode(MasterTable.STATUS, "OPEN"),
        eventType = masters.requiredCode(MasterTable.EVENT_TYPE, "LEAD_CREATED");
    UUID customer =
        customers.upsert(
            request.referenceNo().trim(),
            request.clientName().trim().toUpperCase(Locale.ROOT),
            category.id());
    customers.addSegment(customer, segment.id());
    var today = LocalDate.now(clock);
    UUID id =
        leads.create(
            new NewLead(
                customer,
                segment.id(),
                product.id(),
                assignment.unitId(),
                type.id(),
                actor,
                open,
                request.amount() == null ? BigDecimal.ZERO : request.amount(),
                defaultKey(request.currencyCode(), "IDR").toUpperCase(Locale.ROOT),
                today.plusDays(7),
                today.plusDays(30),
                clean(request.remarks())));
    leads.event(
        new NewLeadEvent(
            id, eventType, actor, null, actor, null, open, clock.instant(), "Lead dibuat"));
    return response(id);
  }

  @Transactional
  public ReassignResponse reassign(UUID actor, UUID id, ReassignRequest request) {
    UUID target = users.resolveKey(request.targetUserId());
    var lead = state(id, true);
    var scope = access.scope(actor);
    access.requireReassign(scope, lead, target);
    if (lead.ownerId().equals(target))
      throw BusinessException.conflict("Lead sudah dimiliki RM tujuan.");
    var destination = users.primary(target);
    UUID type = masters.requiredCode(MasterTable.EVENT_TYPE, "LEAD_REASSIGNED");
    leads.reassign(id, target, destination.unitId());
    UUID event =
        leads.event(
            new NewLeadEvent(
                id,
                type,
                actor,
                lead.ownerId(),
                target,
                lead.statusId(),
                lead.statusId(),
                clock.instant(),
                clean(request.reason())));
    return new ReassignResponse(
        "Lead berhasil dipindahkan", event, lead.ownerId(), target, response(id));
  }

  @Transactional
  public BulkReassignResponse reassignBulk(UUID actor, BulkReassignRequest request) {
    UUID source = users.resolveKey(request.sourceUserId());
    UUID target = users.resolveKey(request.targetUserId());
    var scope = access.scope(actor);
    access.requireBulkReassign(scope, source, target);
    LocalDate today = LocalDate.now(clock);
    if (!attendance.isOnLeaveOnDate(source, today)) {
      throw BusinessException.conflict(
          "Transfer semua lead aktif hanya dapat dilakukan untuk RM yang sedang berstatus Cuti.");
    }
    var activeLeads = leads.activeByOwnerForUpdate(source);
    if (activeLeads.isEmpty()) {
      throw BusinessException.conflict(
          "RM asal tidak memiliki lead aktif (Open/Pending) untuk dipindahkan.");
    }
    var targetProfile = users.profile(target);
    var destination = users.primary(target);
    UUID eventType = masters.requiredCode(MasterTable.EVENT_TYPE, "LEAD_REASSIGNED");
    String reason = clean(request.reason());
    String eventRemarks =
        reason != null ? reason : "Pengalihan massal lead aktif karena RM sedang cuti";
    Instant now = clock.instant();
    var movedLeadIds = new ArrayList<UUID>(activeLeads.size());
    var eventIds = new ArrayList<UUID>(activeLeads.size());
    for (var lead : activeLeads) {
      leads.reassign(lead.id(), target, destination.unitId());
      UUID eventId =
          leads.event(
              new NewLeadEvent(
                  lead.id(),
                  eventType,
                  actor,
                  source,
                  target,
                  lead.statusId(),
                  lead.statusId(),
                  now,
                  eventRemarks));
      movedLeadIds.add(lead.id());
      eventIds.add(eventId);
    }
    return new BulkReassignResponse(
        movedLeadIds.size()
            + " lead aktif berhasil dipindahkan ke "
            + targetProfile.account().fullName(),
        movedLeadIds.size(),
        source,
        target,
        movedLeadIds,
        eventIds);
  }

  @Transactional
  public CommentCreatedResponse comment(UUID actor, UUID id, CommentRequest request) {
    var lead = state(id, true);
    access.requireView(access.scope(actor), lead);
    return new CommentCreatedResponse(leads.comment(id, actor, request.commentText().trim()));
  }

  @Transactional
  public int closeExpired() {
    var batch = leads.expiredForUpdate(LocalDate.now(clock));
    if (batch.isEmpty()) return 0;
    UUID status = masters.requiredCode(MasterTable.STATUS, "CLOSED_BY_SYSTEM"),
        type = masters.requiredCode(MasterTable.EVENT_TYPE, "LEAD_SYSTEM_CLOSED");
    for (var lead : batch) {
      leads.updateStatus(lead.id(), status, "CLOSED", null, clock.instant());
      leads.event(
          new NewLeadEvent(
              lead.id(),
              type,
              null,
              null,
              null,
              lead.statusId(),
              status,
              clock.instant(),
              "Lead melewati tenggat (due_date / expired_date)"));
    }
    return batch.size();
  }

  private static String defaultKey(String value, String fallback) {
    return value == null || value.isBlank() ? fallback : value.trim();
  }

  public static String clean(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }
}
