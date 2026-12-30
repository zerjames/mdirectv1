package com.muamalat.mdirect.repository.content;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import com.muamalat.mdirect.dto.response.admin.AdminRecordResponse;
import com.muamalat.mdirect.repository.admin.AdminRepository;
import java.time.OffsetDateTime;
import java.util.*;
import org.jooq.DSLContext;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ContentRepository {
  private final DSLContext dsl;
  private final AdminRepository rows;
  private final NamedParameterJdbcTemplate jdbc;
  public ContentRepository(DSLContext dsl, AdminRepository rows, NamedParameterJdbcTemplate jdbc) {
    this.dsl = dsl; this.rows = rows; this.jdbc = jdbc;
  }

  public int distribute(UUID content) {
    // Rules are OR; non-null selectors inside a rule are AND. Lead selectors match the same lead.
    return jdbc.update("""
        WITH RECURSIVE unit_tree(root_id,id) AS (
          SELECT id,id FROM organization_units WHERE is_active
          UNION ALL
          SELECT t.root_id,u.id FROM unit_tree t JOIN organization_units u ON u.parent_unit_id=t.id
          WHERE u.is_active
        )
        INSERT INTO content_deliveries(content_item_id,user_id)
        SELECT DISTINCT :content,u.id FROM users u
        JOIN content_target_rules r ON r.content_item_id=:content
        WHERE u.is_active
          AND (r.user_id IS NULL OR r.user_id=u.id)
          AND (r.role_id IS NULL OR EXISTS (
            SELECT 1 FROM user_roles ur JOIN roles role ON role.id=ur.role_id AND role.is_active
            WHERE ur.user_id=u.id AND ur.role_id=r.role_id))
          AND ((r.organization_unit_id IS NULL AND r.position_id IS NULL) OR EXISTS (
            SELECT 1 FROM user_assignments a JOIN positions p ON p.id=a.position_id AND p.is_active
            JOIN organization_units ou ON ou.id=p.organization_unit_id AND ou.is_active
            WHERE a.user_id=u.id AND a.valid_from<=CURRENT_TIMESTAMP
              AND (a.valid_until IS NULL OR a.valid_until>CURRENT_TIMESTAMP)
              AND (r.position_id IS NULL OR r.position_id=p.id)
              AND (r.organization_unit_id IS NULL OR p.organization_unit_id=r.organization_unit_id
                OR (r.include_descendants AND p.organization_unit_id IN (
                  SELECT id FROM unit_tree WHERE root_id=r.organization_unit_id)))))
          AND ((r.lead_id IS NULL AND r.product_id IS NULL AND r.segment_id IS NULL
            AND r.lead_type_id IS NULL AND r.status_class_id IS NULL) OR EXISTS (
            SELECT 1 FROM leads l JOIN statuses s ON s.id=l.current_status_id
            WHERE l.assigned_to_user_id=u.id
              AND (r.lead_id IS NULL OR r.lead_id=l.id)
              AND (r.product_id IS NULL OR r.product_id=l.product_id)
              AND (r.segment_id IS NULL OR r.segment_id=l.segment_id)
              AND (r.lead_type_id IS NULL OR r.lead_type_id=l.lead_type_id)
              AND (r.status_class_id IS NULL OR r.status_class_id=s.status_class_id)))
        ON CONFLICT(content_item_id,user_id) DO NOTHING
        """, Map.of("content", content));
  }

  public List<AdminRecordResponse> mine(UUID actor, OffsetDateTime now, int offset, int limit) {
    var result = rows.list(CONTENT_ITEMS, CONTENT_ITEMS.ID.in(dsl.select(CONTENT_DELIVERIES.CONTENT_ITEM_ID)
        .from(CONTENT_DELIVERIES).where(CONTENT_DELIVERIES.USER_ID.eq(actor)))
        .and(CONTENT_ITEMS.IS_ACTIVE.isTrue()).and(CONTENT_ITEMS.PUBLISHED_AT.le(now)), offset, limit);
    if (!result.isEmpty()) {
      var flags = dsl.select(CONTENT_DELIVERIES.CONTENT_ITEM_ID, CONTENT_DELIVERIES.IS_READ)
          .from(CONTENT_DELIVERIES).where(CONTENT_DELIVERIES.USER_ID.eq(actor))
          .and(CONTENT_DELIVERIES.CONTENT_ITEM_ID.in(result.stream().map(AdminRecordResponse::id).toList()))
          .fetchMap(CONTENT_DELIVERIES.CONTENT_ITEM_ID, CONTENT_DELIVERIES.IS_READ);
      result.forEach(item -> item.data().put("isRead", flags.get(item.id())));
    }
    return result;
  }

  public List<AdminRecordResponse> deliveries(UUID content, int offset, int limit) {
    return rows.list(CONTENT_DELIVERIES, CONTENT_DELIVERIES.CONTENT_ITEM_ID.eq(content), offset, limit);
  }

  public boolean markRead(UUID actor, UUID content, OffsetDateTime now) {
    return dsl.update(CONTENT_DELIVERIES).set(CONTENT_DELIVERIES.IS_READ, true)
        .where(CONTENT_DELIVERIES.USER_ID.eq(actor).and(CONTENT_DELIVERIES.CONTENT_ITEM_ID.eq(content)))
        .andExists(dsl.selectOne().from(CONTENT_ITEMS).where(CONTENT_ITEMS.ID.eq(content)
            .and(CONTENT_ITEMS.IS_ACTIVE.isTrue()).and(CONTENT_ITEMS.PUBLISHED_AT.le(now))))
        .execute() > 0;
  }
}
