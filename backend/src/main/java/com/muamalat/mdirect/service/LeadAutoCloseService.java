package com.muamalat.mdirect.service;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Automatically closes overdue Open/Pending leads (past due_date in Asia/Jakarta timezone)
 * to status CLOSED_BY_SYSTEM ("Closed By System") and records a LEAD_SYSTEM_CLOSED audit
 * entry in lead_events if one does not already exist.
 */
@Service
public class LeadAutoCloseService {
    private final JdbcTemplate jdbc;

    public LeadAutoCloseService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onStartup() {
        try {
            autoCloseOverdueLeads();
        } catch (Exception ignored) {
            // Safe guard if DB is still initializing
        }
    }

    @Scheduled(fixedDelay = 300_000)
    public void scheduledAutoClose() {
        try {
            autoCloseOverdueLeads();
        } catch (Exception ignored) {
            // Avoid unhandled scheduler exceptions
        }
    }

    @Transactional
    public int autoCloseOverdueLeads() {
        List<Map<String, Object>> overdueRows = jdbc.queryForList("""
                SELECT l.id, l.current_status_id, l.due_date::text AS due_date
                FROM leads l
                JOIN statuses st ON st.id = l.current_status_id
                JOIN status_classes sc ON sc.id = st.status_class_id
                WHERE sc.code <> 'CLOSED'
                  AND l.due_date IS NOT NULL
                  AND l.due_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
                """);

        if (overdueRows.isEmpty()) {
            return 0;
        }

        UUID closedBySystemStatusId = ensureClosedBySystemStatusId();
        UUID systemClosedEventTypeId = ensureSystemClosedEventTypeId();
        if (closedBySystemStatusId == null) {
            return 0;
        }

        int closedCount = 0;
        for (Map<String, Object> row : overdueRows) {
            UUID leadId = (UUID) row.get("id");
            UUID prevStatusId = (UUID) row.get("current_status_id");
            String dueDate = row.get("due_date") != null ? String.valueOf(row.get("due_date")) : "-";

            int updated = jdbc.update("""
                    UPDATE leads
                    SET current_status_id = ?,
                        closed_at = COALESCE(closed_at, CURRENT_TIMESTAMP)
                    WHERE id = ?
                      AND current_status_id = ?
                    """, closedBySystemStatusId, leadId, prevStatusId);

            if (updated > 0) {
                closedCount++;
                if (systemClosedEventTypeId != null) {
                    Integer existingEvents = jdbc.queryForObject("""
                            SELECT COUNT(*)
                            FROM lead_events
                            WHERE lead_id = ?
                              AND event_type_id = ?
                            """, Integer.class, leadId, systemClosedEventTypeId);

                    if (existingEvents == null || existingEvents == 0) {
                        String remarks = "Lead ditutup otomatis oleh sistem (Closed By System) karena melewati tenggat jatuh tempo (" + dueDate + ").";
                        jdbc.update("""
                                INSERT INTO lead_events (
                                    lead_id, event_type_id, actor_user_id,
                                    previous_status_id, new_status_id,
                                    occurred_at, remarks
                                ) VALUES (?, ?, NULL, ?, ?, CURRENT_TIMESTAMP, ?)
                                """, leadId, systemClosedEventTypeId, prevStatusId, closedBySystemStatusId, remarks);
                    }
                }
            }
        }
        return closedCount;
    }

    private UUID ensureClosedBySystemStatusId() {
        List<UUID> existing = jdbc.queryForList(
                "SELECT id FROM statuses WHERE UPPER(code) = 'CLOSED_BY_SYSTEM' LIMIT 1",
                UUID.class
        );
        if (!existing.isEmpty()) {
            return existing.get(0);
        }
        jdbc.update("""
                INSERT INTO statuses (code, name, status_class_id)
                SELECT 'CLOSED_BY_SYSTEM', 'Closed By System', id
                FROM status_classes
                WHERE code = 'CLOSED'
                ON CONFLICT (code) DO NOTHING
                """);
        List<UUID> afterInsert = jdbc.queryForList(
                "SELECT id FROM statuses WHERE UPPER(code) = 'CLOSED_BY_SYSTEM' LIMIT 1",
                UUID.class
        );
        return afterInsert.isEmpty() ? null : afterInsert.get(0);
    }

    private UUID ensureSystemClosedEventTypeId() {
        List<UUID> existing = jdbc.queryForList(
                "SELECT id FROM lead_event_types WHERE UPPER(code) = 'LEAD_SYSTEM_CLOSED' LIMIT 1",
                UUID.class
        );
        if (!existing.isEmpty()) {
            return existing.get(0);
        }
        jdbc.update("""
                INSERT INTO lead_event_types (code, name)
                VALUES ('LEAD_SYSTEM_CLOSED', 'Closed By System')
                ON CONFLICT (code) DO NOTHING
                """);
        List<UUID> afterInsert = jdbc.queryForList(
                "SELECT id FROM lead_event_types WHERE UPPER(code) = 'LEAD_SYSTEM_CLOSED' LIMIT 1",
                UUID.class
        );
        return afterInsert.isEmpty() ? null : afterInsert.get(0);
    }
}
