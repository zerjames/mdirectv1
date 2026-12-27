package com.muamalat.mdirect.repository.activity;

import static com.muamalat.mdirect.jooq.generated.Tables.*;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.jooq.DSLContext;
import org.springframework.stereotype.Repository;

@Repository
public class ActivityRepository {
  private final DSLContext dsl;

  public ActivityRepository(DSLContext dsl) {
    this.dsl = dsl;
  }

  public UUID create(
      UUID user,
      UUID type,
      Instant when,
      String remarks,
      List<String> keys,
      Double latitude,
      Double longitude,
      String address) {
    return dsl.insertInto(ACTIVITIES)
        .set(ACTIVITIES.PERFORMED_BY, user)
        .set(ACTIVITIES.ACTIVITY_TYPE_ID, type)
        .set(ACTIVITIES.OCCURRED_AT, when.atOffset(ZoneOffset.UTC))
        .set(ACTIVITIES.DESCRIPTION, remarks)
        .set(ACTIVITIES.PHOTO_KEYS, keys.toArray(String[]::new))
        .set(ACTIVITIES.LATITUDE, latitude == null ? null : BigDecimal.valueOf(latitude))
        .set(ACTIVITIES.LONGITUDE, longitude == null ? null : BigDecimal.valueOf(longitude))
        .set(ACTIVITIES.LOCATION_ADDRESS, address)
        .returning(ACTIVITIES.ID)
        .fetchOne()
        .get(ACTIVITIES.ID);
  }

  public void result(UUID lead, UUID activity, UUID status, LocalDate next, String remarks) {
    dsl.insertInto(LEAD_ACTIVITIES)
        .set(LEAD_ACTIVITIES.LEAD_ID, lead)
        .set(LEAD_ACTIVITIES.ACTIVITY_ID, activity)
        .set(LEAD_ACTIVITIES.STATUS_ID, status)
        .set(LEAD_ACTIVITIES.NEXT_ACTION_DATE, next)
        .set(LEAD_ACTIVITIES.REMARKS, remarks)
        .execute();
  }
}
