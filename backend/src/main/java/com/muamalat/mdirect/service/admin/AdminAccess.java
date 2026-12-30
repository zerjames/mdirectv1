package com.muamalat.mdirect.service.admin;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import com.muamalat.mdirect.exception.BusinessException;
import java.util.UUID;
import org.jooq.DSLContext;
import org.springframework.stereotype.Service;

@Service
public class AdminAccess {
  private final DSLContext dsl;
  public AdminAccess(DSLContext dsl) { this.dsl = dsl; }

  public void require(UUID actor) {
    if (!dsl.fetchExists(dsl.selectOne().from(USER_ROLES)
        .join(ROLES).on(ROLES.ID.eq(USER_ROLES.ROLE_ID))
        .join(USERS).on(USERS.ID.eq(USER_ROLES.USER_ID))
        .where(USERS.ID.eq(actor).and(USERS.IS_ACTIVE.isTrue())
            .and(ROLES.CODE.eq("ADMIN")).and(ROLES.IS_ACTIVE.isTrue()))))
      throw BusinessException.forbidden();
  }
}
