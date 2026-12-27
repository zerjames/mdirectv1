package com.muamalat.mdirect.repository.lead;

import com.muamalat.mdirect.model.organization.AccessScope;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;

public final class LeadScopeSql {
  private LeadScopeSql() {}

  public static String condition(AccessScope scope) {
    return "(l.assigned_to_user_id IN (:scopeOwners)"
        + (scope.unitIds().isEmpty() ? "" : " OR l.organization_unit_id IN (:scopeUnits)")
        + ")";
  }

  public static MapSqlParameterSource parameters(AccessScope scope) {
    return new MapSqlParameterSource("scopeOwners", scope.ownerIds())
        .addValue("scopeUnits", scope.unitIds());
  }
}
