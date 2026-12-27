package com.muamalat.mdirect.repository.organization;

import static com.muamalat.mdirect.repository.JdbcRows.*;

import com.muamalat.mdirect.model.organization.*;
import java.util.*;
import org.springframework.jdbc.core.namedparam.*;
import org.springframework.stereotype.Repository;

@Repository
public class OrganizationRepository {
  private final NamedParameterJdbcTemplate jdbc;

  public OrganizationRepository(NamedParameterJdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public List<UserAssignment> assignments(Collection<UUID> users) {
    if (users.isEmpty()) return List.of();
    return jdbc.query(
        """
SELECT ua.user_id,ua.id,ua.position_id,ua.is_primary,p.organization_unit_id,p.reports_to_position_id,
       p.code AS position_code,p.name AS position_name,ou.code AS unit_code,ou.name AS unit_name,ou.region,
       sup_u.id AS supervisor_user_id,sup_u.sales_account AS supervisor_sales_account,
       sup_u.full_name AS supervisor_name,sup_p.name AS supervisor_position_name
FROM user_assignments ua JOIN positions p ON p.id=ua.position_id
JOIN organization_units ou ON ou.id=p.organization_unit_id
LEFT JOIN positions sup_p ON sup_p.id=p.reports_to_position_id AND sup_p.is_active
LEFT JOIN user_assignments sup_a ON sup_a.position_id=sup_p.id AND sup_a.valid_from<=CURRENT_TIMESTAMP AND (sup_a.valid_until IS NULL OR sup_a.valid_until>CURRENT_TIMESTAMP)
LEFT JOIN users sup_u ON sup_u.id=sup_a.user_id AND sup_u.is_active
WHERE ua.user_id IN (:users) AND p.is_active AND ou.is_active AND ua.valid_from<=CURRENT_TIMESTAMP AND (ua.valid_until IS NULL OR ua.valid_until>CURRENT_TIMESTAMP)
ORDER BY ua.is_primary DESC,ua.valid_from DESC,ua.id
""",
        Map.of("users", users),
        (r, n) ->
            new UserAssignment(
                uuid(r, "user_id"),
                new Assignment(
                    uuid(r, "id"),
                    uuid(r, "position_id"),
                    uuid(r, "organization_unit_id"),
                    uuid(r, "reports_to_position_id"),
                    r.getBoolean("is_primary"),
                    r.getString("position_code"),
                    r.getString("position_name"),
                    r.getString("unit_code"),
                    r.getString("unit_name"),
                    r.getString("region"),
                    uuid(r, "supervisor_user_id"),
                    r.getString("supervisor_sales_account"),
                    r.getString("supervisor_name"),
                    r.getString("supervisor_position_name"))));
  }

  public Set<UUID> descendants(UUID user) {
    return new HashSet<>(
        jdbc.query(
            """
WITH RECURSIVE active AS (
    SELECT a.user_id,a.position_id FROM user_assignments a JOIN positions p ON p.id=a.position_id
    JOIN users u ON u.id=a.user_id JOIN organization_units ou ON ou.id=p.organization_unit_id
    WHERE u.is_active AND p.is_active AND ou.is_active AND a.valid_from<=CURRENT_TIMESTAMP AND (a.valid_until IS NULL OR a.valid_until>CURRENT_TIMESTAMP)
), tree(id) AS (
    SELECT position_id FROM active WHERE user_id=:user
    UNION SELECT p.id FROM positions p JOIN tree t ON p.reports_to_position_id=t.id WHERE p.is_active
) SELECT DISTINCT a.user_id FROM active a JOIN tree t ON t.id=a.position_id WHERE a.user_id<>:user
""",
            Map.of("user", user),
            (r, n) -> uuid(r, "user_id")));
  }

  public Set<UUID> scopedUnits(UUID user) {
    return new HashSet<>(
        jdbc.query(
            """
WITH RECURSIVE tree(id) AS (
    SELECT ou.id FROM user_monitoring_scopes s JOIN organization_units ou ON ou.id=s.organization_unit_id WHERE s.user_id=:user AND ou.is_active
    UNION SELECT ou.id FROM organization_units ou JOIN tree t ON ou.parent_unit_id=t.id WHERE ou.is_active
) SELECT id FROM tree
""",
            Map.of("user", user),
            (r, n) -> uuid(r, "id")));
  }

  public boolean containsDescendantPosition(UUID user, UUID position) {
    return Boolean.TRUE.equals(
        jdbc.queryForObject(
            """
WITH RECURSIVE tree(id) AS (
    SELECT a.position_id FROM user_assignments a JOIN positions p ON p.id=a.position_id
    WHERE a.user_id=:user AND p.is_active AND a.valid_from<=CURRENT_TIMESTAMP AND (a.valid_until IS NULL OR a.valid_until>CURRENT_TIMESTAMP)
    UNION SELECT p.id FROM positions p JOIN tree t ON p.reports_to_position_id=t.id WHERE p.is_active
) SELECT EXISTS(SELECT 1 FROM tree WHERE id=:position)
""",
            Map.of("user", user, "position", position),
            Boolean.class));
  }

  public Set<UUID> primaryUsersInScope(UUID actor, Set<UUID> units) {
    var params = new MapSqlParameterSource("actor", actor).addValue("units", units);
    String unitClause = units.isEmpty() ? "" : " OR p.organization_unit_id IN (:units)";
    return new HashSet<>(
        jdbc.query(
            """
WITH RECURSIVE tree(id) AS (
    SELECT a.position_id FROM user_assignments a JOIN positions p ON p.id=a.position_id
    WHERE a.user_id=:actor AND p.is_active AND a.valid_from<=CURRENT_TIMESTAMP AND (a.valid_until IS NULL OR a.valid_until>CURRENT_TIMESTAMP)
    UNION SELECT p.id FROM positions p JOIN tree t ON p.reports_to_position_id=t.id WHERE p.is_active
) SELECT DISTINCT a.user_id FROM user_assignments a JOIN positions p ON p.id=a.position_id JOIN users u ON u.id=a.user_id
JOIN organization_units ou ON ou.id=p.organization_unit_id
WHERE a.is_primary AND u.is_active AND p.is_active AND ou.is_active AND a.valid_from<=CURRENT_TIMESTAMP AND (a.valid_until IS NULL OR a.valid_until>CURRENT_TIMESTAMP)
  AND (p.id IN (SELECT id FROM tree)
"""
                + unitClause
                + ")",
            params,
            (r, n) -> uuid(r, "user_id")));
  }

  public Set<UUID> usersInUnits(Set<UUID> units) {
    if (units.isEmpty()) return Set.of();
    return new HashSet<>(
        jdbc.query(
            """
SELECT DISTINCT ua.user_id FROM user_assignments ua JOIN positions p ON p.id=ua.position_id JOIN users u ON u.id=ua.user_id
WHERE p.organization_unit_id IN (:units) AND p.is_active AND u.is_active AND ua.valid_from<=CURRENT_TIMESTAMP AND (ua.valid_until IS NULL OR ua.valid_until>CURRENT_TIMESTAMP)
""",
            Map.of("units", units),
            (r, n) -> uuid(r, "user_id")));
  }

  public Set<UUID> supervisors(Collection<UUID> users) {
    if (users.isEmpty()) return Set.of();
    return new HashSet<>(
        jdbc.query(
            """
SELECT DISTINCT a.user_id FROM user_assignments a JOIN positions p ON p.id=a.position_id
JOIN positions child ON child.reports_to_position_id=p.id AND child.is_active
WHERE a.user_id IN (:users) AND p.is_active AND a.valid_from<=CURRENT_TIMESTAMP AND (a.valid_until IS NULL OR a.valid_until>CURRENT_TIMESTAMP)
""",
            Map.of("users", users),
            (r, n) -> uuid(r, "user_id")));
  }

  public Set<UUID> scopedUsers(Collection<UUID> users) {
    if (users.isEmpty()) return Set.of();
    return new HashSet<>(
        jdbc.query(
            "SELECT DISTINCT s.user_id FROM user_monitoring_scopes s JOIN organization_units u ON"
                + " u.id=s.organization_unit_id WHERE s.user_id IN (:users) AND u.is_active",
            Map.of("users", users),
            (r, n) -> uuid(r, "user_id")));
  }
}
