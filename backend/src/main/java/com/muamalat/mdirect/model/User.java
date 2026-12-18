package com.muamalat.mdirect.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "users")
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "nik", unique = true, nullable = false, length = 30)
    private String nik;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "position", nullable = false, length = 100)
    private String position;

    @Column(name = "role", nullable = false, length = 20)
    private String role; // RM or SPV

    @Column(name = "mkt_codes", length = 120)
    private String mktCodes;

    @Column(name = "upline_nik", length = 30)
    private String uplineNik;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "attendance_today", length = 20)
    private String attendanceToday = "WFO";

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getNik() { return nik; }
    public void setNik(String nik) { this.nik = nik; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getPosition() { return position; }
    public void setPosition(String position) { this.position = position; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getMktCodes() { return mktCodes; }
    public void setMktCodes(String mktCodes) { this.mktCodes = mktCodes; }
    public String getUplineNik() { return uplineNik; }
    public void setUplineNik(String uplineNik) { this.uplineNik = uplineNik; }
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public String getAttendanceToday() { return attendanceToday; }
    public void setAttendanceToday(String attendanceToday) { this.attendanceToday = attendanceToday; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}

