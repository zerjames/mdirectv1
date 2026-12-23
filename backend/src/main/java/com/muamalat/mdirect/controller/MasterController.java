package com.muamalat.mdirect.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.*;

@RestController
@RequestMapping("/api/v1/master")
public class MasterController {
    private static final Set<String> GEOTAG_ACTIVITY_CODES = Set.of(
            "VISIT", "DEMO-VISIT", "JOINT_VISIT", "EVENT", "TRAINING",
            "PROSES_PKS", "SERVICE_WALK_IN", "ENGAGEMENT_DEVELOPER",
            "AKAD_PEMBIAYAAN", "DOCUMENT_PICK_UP"
    );

    private final JdbcTemplate jdbc;

    public MasterController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public static boolean requiresGeotag(String code, String name) {
        String c = code == null ? "" : code.trim().toUpperCase();
        String n = name == null ? "" : name.trim().toLowerCase();
        if (GEOTAG_ACTIVITY_CODES.contains(c)) return true;
        return n.contains("visit")
                || n.contains("event")
                || n.contains("training")
                || n.contains("akad")
                || n.contains("walk in")
                || n.contains("pks")
                || n.contains("developer")
                || n.contains("pick up");
    }

    public static String toTitleStatus(String statusClassCode) {
        if (statusClassCode == null) return "Open";
        return switch (statusClassCode.trim().toUpperCase()) {
            case "CLOSED" -> "Closed";
            case "PENDING" -> "Pending";
            default -> "Open";
        };
    }

    @GetMapping
    public Map<String, Object> getAllMasterData() {
        List<Map<String, Object>> rawActivities = jdbc.queryForList("""
                SELECT id::text AS id, code, name
                FROM activity_types
                WHERE is_active = TRUE
                ORDER BY CASE WHEN code LIKE 'DEMO-%' THEN 1 ELSE 0 END, name ASC
                """);
        List<Map<String, Object>> activities = new ArrayList<>();
        for (Map<String, Object> row : rawActivities) {
            String code = String.valueOf(row.get("code"));
            String name = String.valueOf(row.get("name"));
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", row.get("id"));
            item.put("activityId", row.get("id"));
            item.put("code", code);
            item.put("name", name);
            item.put("requiresGeotag", requiresGeotag(code, name));
            activities.add(item);
        }

        List<Map<String, Object>> rawStatuses = jdbc.queryForList("""
                SELECT s.id::text AS id, s.code, s.name, sc.code AS status_class_code
                FROM statuses s
                JOIN status_classes sc ON sc.id = s.status_class_id
                WHERE s.is_active = TRUE
                  AND s.code NOT IN ('OPEN', 'PENDING', 'CLOSED', 'CLOSED_BY_SYSTEM')
                ORDER BY CASE sc.code WHEN 'OPEN' THEN 1 WHEN 'PENDING' THEN 2 ELSE 3 END,
                         CASE WHEN s.code LIKE 'DEMO-%' THEN 1 ELSE 0 END,
                         s.name ASC
                """);
        List<Map<String, Object>> activityResults = new ArrayList<>();
        for (Map<String, Object> row : rawStatuses) {
            String classCode = String.valueOf(row.get("status_class_code"));
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", row.get("id"));
            item.put("activityResultId", row.get("id"));
            item.put("code", row.get("code"));
            item.put("name", row.get("name"));
            item.put("statusClassCode", classCode);
            item.put("status", toTitleStatus(classCode));
            activityResults.add(item);
        }

        List<Map<String, Object>> segmentItems = queryMaster("segments");
        List<Map<String, Object>> productItems = queryMaster("products");
        List<Map<String, Object>> customerCategories = queryMaster("customer_categories");
        List<Map<String, Object>> leadTypes = queryMaster("lead_types");
        List<Map<String, Object>> leadSources = queryMaster("lead_sources");
        List<Map<String, Object>> workModes = queryMaster("work_modes");
        List<Map<String, Object>> leaveTypes = queryMaster("leave_types");
        List<Map<String, Object>> leaveStatuses = queryMaster("leave_statuses");

        List<String> segments = segmentItems.stream().map(m -> String.valueOf(m.get("name"))).toList();
        List<String> products = productItems.stream().map(m -> String.valueOf(m.get("name"))).toList();

        Map<String, String> settings = new LinkedHashMap<>();
        settings.put("cutoff_time", "17:00");
        settings.put("default_own_lead_due_days", "7");

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("activities", activities);
        res.put("activityResults", activityResults);
        res.put("segments", segments);
        res.put("products", products);
        res.put("segmentItems", segmentItems);
        res.put("productItems", productItems);
        res.put("customerCategories", customerCategories);
        res.put("leadTypes", leadTypes);
        res.put("leadSources", leadSources);
        res.put("workModes", workModes);
        res.put("leaveTypes", leaveTypes);
        res.put("leaveStatuses", leaveStatuses);
        res.put("settings", settings);
        return res;
    }

    private List<Map<String, Object>> queryMaster(String table) {
        return jdbc.queryForList(
                "SELECT id::text AS id, code, name FROM " + table +
                " WHERE is_active = TRUE ORDER BY CASE WHEN code LIKE 'DEMO-%' THEN 1 ELSE 0 END, name ASC"
        );
    }
}
