package com.muamalat.mdirect.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.*;

@RestController
@RequestMapping("/api/v1/master")
public class MasterController {
    private final JdbcTemplate jdbc;

    public MasterController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Thin API: seluruh master dropdown & parameter sistem diambil langsung via SELECT
     * dari tabel PostgreSQL (m_activities, m_activity_results, m_segments, m_products, m_system_settings).
     */
    @GetMapping
    public Map<String, Object> getAllMasterData() {
        List<Map<String, Object>> activities = jdbc.queryForList(
                "SELECT activity_id AS \"activityId\", activity_name AS \"name\", requires_geotag AS \"requiresGeotag\" " +
                "FROM m_activities WHERE is_active = TRUE ORDER BY sort_order ASC, activity_name ASC"
        );
        List<Map<String, Object>> activityResults = jdbc.queryForList(
                "SELECT activity_result_id AS \"activityResultId\", result_name AS \"name\", target_status AS \"status\" " +
                "FROM m_activity_results WHERE is_active = TRUE ORDER BY sort_order ASC, result_name ASC"
        );
        List<String> segments = jdbc.queryForList(
                "SELECT segment_name FROM m_segments WHERE is_active = TRUE ORDER BY sort_order ASC, segment_name ASC",
                String.class
        );
        List<String> products = jdbc.queryForList(
                "SELECT product_name FROM m_products WHERE is_active = TRUE ORDER BY sort_order ASC, product_name ASC",
                String.class
        );
        Map<String, String> settings = new LinkedHashMap<>();
        jdbc.query("SELECT setting_key, setting_value FROM m_system_settings", rs -> {
            settings.put(rs.getString("setting_key"), rs.getString("setting_value"));
        });

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("activities", activities);
        res.put("activityResults", activityResults);
        res.put("segments", segments);
        res.put("products", products);
        res.put("settings", settings);
        return res;
    }
}
