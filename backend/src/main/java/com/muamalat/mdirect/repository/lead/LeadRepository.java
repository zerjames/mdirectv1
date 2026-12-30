package com.muamalat.mdirect.repository.lead;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import static org.jooq.impl.DSL.*;

import com.muamalat.mdirect.model.lead.*;
import java.time.*;
import java.util.*;
import org.jooq.DSLContext;
import org.springframework.stereotype.Repository;

@Repository
public class LeadRepository {
  private final DSLContext dsl;

  public LeadRepository(DSLContext dsl) {
    this.dsl = dsl;
  }

  private LeadState state(org.jooq.Record r) {
    return new LeadState(
        r.get(LEADS.ID),
        r.get(LEADS.ASSIGNED_TO_USER_ID),
        r.get(LEADS.ORGANIZATION_UNIT_ID),
        r.get(LEADS.CURRENT_STATUS_ID),
        r.get(STATUS_CLASSES.CODE),
        r.get(LEADS.DUE_DATE),
        r.get(LEADS.EXPIRED_DATE));
  }

  public Optional<LeadState> state(UUID id, boolean lock) {
    var query = dsl.selectFrom(LEADS).where(LEADS.ID.eq(id));
    var row = lock ? query.forUpdate().fetchOptional() : query.fetchOptional();
    return row.map(
        r -> {
          String statusClass =
              dsl.select(STATUS_CLASSES.CODE)
                  .from(STATUSES)
                  .join(STATUS_CLASSES)
                  .on(STATUS_CLASSES.ID.eq(STATUSES.STATUS_CLASS_ID))
                  .where(STATUSES.ID.eq(r.get(LEADS.CURRENT_STATUS_ID)))
                  .fetchOne(STATUS_CLASSES.CODE);
          return new LeadState(
              r.get(LEADS.ID),
              r.get(LEADS.ASSIGNED_TO_USER_ID),
              r.get(LEADS.ORGANIZATION_UNIT_ID),
              r.get(LEADS.CURRENT_STATUS_ID),
              statusClass,
              r.get(LEADS.DUE_DATE),
              r.get(LEADS.EXPIRED_DATE));
        });
  }

  public UUID create(NewLead l) {
    return dsl.insertInto(LEADS)
        .set(LEADS.CUSTOMER_ID, l.customerId())
        .set(LEADS.SEGMENT_ID, l.segmentId())
        .set(LEADS.PRODUCT_ID, l.productId())
        .set(LEADS.ORGANIZATION_UNIT_ID, l.unitId())
        .set(LEADS.LEAD_TYPE_ID, l.typeId())
        .set(LEADS.CREATED_BY, l.ownerId())
        .set(LEADS.ASSIGNED_TO_USER_ID, l.ownerId())
        .set(LEADS.CURRENT_STATUS_ID, l.statusId())
        .set(LEADS.AMOUNT, l.amount())
        .set(LEADS.CURRENCY_CODE, l.currencyCode())
        .set(LEADS.EXPIRED_DATE, l.expiredDate())
        .set(LEADS.DUE_DATE, l.dueDate())
        .set(LEADS.REMARKS, l.remarks())
        .returning(LEADS.ID)
        .fetchOne()
        .get(LEADS.ID);
  }

  public UUID event(NewLeadEvent e) {
    return dsl.insertInto(LEAD_EVENTS)
        .set(LEAD_EVENTS.LEAD_ID, e.leadId())
        .set(LEAD_EVENTS.EVENT_TYPE_ID, e.typeId())
        .set(LEAD_EVENTS.ACTOR_USER_ID, e.actorId())
        .set(LEAD_EVENTS.PREVIOUS_OWNER_ID, e.previousOwnerId())
        .set(LEAD_EVENTS.NEW_OWNER_ID, e.newOwnerId())
        .set(LEAD_EVENTS.PREVIOUS_STATUS_ID, e.previousStatusId())
        .set(LEAD_EVENTS.NEW_STATUS_ID, e.newStatusId())
        .set(LEAD_EVENTS.OCCURRED_AT, e.occurredAt().atOffset(ZoneOffset.UTC))
        .set(LEAD_EVENTS.REMARKS, e.remarks())
        .returning(LEAD_EVENTS.ID)
        .fetchOne()
        .get(LEAD_EVENTS.ID);
  }

  public void reassign(UUID id, UUID owner, UUID unit) {
    dsl.update(LEADS)
        .set(LEADS.ASSIGNED_TO_USER_ID, owner)
        .set(LEADS.ORGANIZATION_UNIT_ID, unit)
        .where(LEADS.ID.eq(id))
        .execute();
  }

  public List<LeadState> activeByOwnerForUpdate(UUID ownerId) {
    return dsl.select(
            LEADS.ID,
            LEADS.ASSIGNED_TO_USER_ID,
            LEADS.ORGANIZATION_UNIT_ID,
            LEADS.CURRENT_STATUS_ID,
            LEADS.DUE_DATE,
            LEADS.EXPIRED_DATE,
            STATUS_CLASSES.CODE)
        .from(LEADS)
        .join(STATUSES)
        .on(STATUSES.ID.eq(LEADS.CURRENT_STATUS_ID))
        .join(STATUS_CLASSES)
        .on(STATUS_CLASSES.ID.eq(STATUSES.STATUS_CLASS_ID))
        .where(
            LEADS
                .ASSIGNED_TO_USER_ID
                .eq(ownerId)
                .and(STATUS_CLASSES.CODE.in("OPEN", "PENDING")))
        .orderBy(LEADS.ID)
        .forUpdate()
        .of(LEADS)
        .fetch(this::state);
  }

  public void updateStatus(
      UUID id, UUID status, String statusClass, LocalDate nextDate, Instant now) {
    dsl.update(LEADS)
        .set(LEADS.CURRENT_STATUS_ID, status)
        .set(LEADS.DUE_DATE, coalesce(val(nextDate, LocalDate.class), LEADS.DUE_DATE))
        .set(LEADS.CLOSED_AT, "CLOSED".equals(statusClass) ? now.atOffset(ZoneOffset.UTC) : null)
        .where(LEADS.ID.eq(id))
        .execute();
  }

  public UUID comment(UUID lead, UUID author, String text) {
    return dsl.insertInto(LEAD_COMMENTS)
        .set(LEAD_COMMENTS.LEAD_ID, lead)
        .set(LEAD_COMMENTS.AUTHOR_USER_ID, author)
        .set(LEAD_COMMENTS.BODY, text)
        .returning(LEAD_COMMENTS.ID)
        .fetchOne()
        .get(LEAD_COMMENTS.ID);
  }

  public List<LeadState> expiredForUpdate(LocalDate today) {
    return dsl.select(
            LEADS.ID,
            LEADS.ASSIGNED_TO_USER_ID,
            LEADS.ORGANIZATION_UNIT_ID,
            LEADS.CURRENT_STATUS_ID,
            LEADS.DUE_DATE,
            LEADS.EXPIRED_DATE,
            STATUS_CLASSES.CODE)
        .from(LEADS)
        .join(STATUSES)
        .on(STATUSES.ID.eq(LEADS.CURRENT_STATUS_ID))
        .join(STATUS_CLASSES)
        .on(STATUS_CLASSES.ID.eq(STATUSES.STATUS_CLASS_ID))
        .where(
            STATUS_CLASSES
                .CODE
                .ne("CLOSED")
                .and(LEADS.DUE_DATE.lt(today).or(LEADS.EXPIRED_DATE.lt(today))))
        .orderBy(LEADS.ID)
        .limit(500)
        .forUpdate()
        .of(LEADS)
        .skipLocked()
        .fetch(this::state);
  }
}
