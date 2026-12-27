package com.muamalat.mdirect.repository.customer;

import static com.muamalat.mdirect.jooq.generated.Tables.*;

import java.util.UUID;
import org.jooq.DSLContext;
import org.springframework.stereotype.Repository;

@Repository
public class CustomerRepository {
  private final DSLContext dsl;

  public CustomerRepository(DSLContext dsl) {
    this.dsl = dsl;
  }

  public UUID upsert(String reference, String name, UUID category) {
    return dsl.insertInto(CUSTOMERS)
        .set(CUSTOMERS.REFERENCE_NO, reference)
        .set(CUSTOMERS.NAME, name)
        .set(CUSTOMERS.CUSTOMER_CATEGORY_ID, category)
        .onConflict(CUSTOMERS.REFERENCE_NO)
        .doUpdate()
        .set(CUSTOMERS.NAME, name)
        .set(CUSTOMERS.CUSTOMER_CATEGORY_ID, category)
        .returning(CUSTOMERS.ID)
        .fetchOne()
        .get(CUSTOMERS.ID);
  }

  public void addSegment(UUID customer, UUID segment) {
    dsl.insertInto(CUSTOMER_SEGMENTS)
        .set(CUSTOMER_SEGMENTS.CUSTOMER_ID, customer)
        .set(CUSTOMER_SEGMENTS.SEGMENT_ID, segment)
        .onConflictDoNothing()
        .execute();
  }
}
