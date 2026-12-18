package com.muamalat.mdirect.model;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "lead_activities", indexes = {
    @Index(name = "idx_activities_lead", columnList = "lead_id, created_at")
})
public class LeadActivity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "lead_activity_id")
    private Long leadActivityId;

    @Column(name = "lead_id", nullable = false)
    private Long leadId;

    @Column(name = "actor_nik", nullable = false, length = 30)
    private String actorNik;

    @Column(name = "activity_type", nullable = false, length = 60)
    private String activityType;

    @Column(name = "activity_result", nullable = false, length = 120)
    private String activityResult;

    @Column(name = "status_after", nullable = false, length = 20)
    private String statusAfter;

    @Column(name = "next_action_date")
    private LocalDate nextActionDate;

    @Column(name = "remarks", columnDefinition = "TEXT")
    private String remarks;

    @Column(name = "visit_photo_path", length = 255)
    private String visitPhotoPath;

    @Column(name = "visit_photo_name", length = 160)
    private String visitPhotoName;

    @Column(name = "visit_location", length = 255)
    private String visitLocation;

    @Column(name = "visit_lat")
    private Double visitLat;

    @Column(name = "visit_lng")
    private Double visitLng;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getLeadActivityId() { return leadActivityId; }
    public void setLeadActivityId(Long leadActivityId) { this.leadActivityId = leadActivityId; }
    public Long getLeadId() { return leadId; }
    public void setLeadId(Long leadId) { this.leadId = leadId; }
    public String getActorNik() { return actorNik; }
    public void setActorNik(String actorNik) { this.actorNik = actorNik; }
    public String getActivityType() { return activityType; }
    public void setActivityType(String activityType) { this.activityType = activityType; }
    public String getActivityResult() { return activityResult; }
    public void setActivityResult(String activityResult) { this.activityResult = activityResult; }
    public String getStatusAfter() { return statusAfter; }
    public void setStatusAfter(String statusAfter) { this.statusAfter = statusAfter; }
    public LocalDate getNextActionDate() { return nextActionDate; }
    public void setNextActionDate(LocalDate nextActionDate) { this.nextActionDate = nextActionDate; }
    public String getRemarks() { return remarks; }
    public void setRemarks(String remarks) { this.remarks = remarks; }
    public String getVisitPhotoPath() { return visitPhotoPath; }
    public void setVisitPhotoPath(String visitPhotoPath) { this.visitPhotoPath = visitPhotoPath; }
    public String getVisitPhotoName() { return visitPhotoName; }
    public void setVisitPhotoName(String visitPhotoName) { this.visitPhotoName = visitPhotoName; }
    public String getVisitLocation() { return visitLocation; }
    public void setVisitLocation(String visitLocation) { this.visitLocation = visitLocation; }
    public Double getVisitLat() { return visitLat; }
    public void setVisitLat(Double visitLat) { this.visitLat = visitLat; }
    public Double getVisitLng() { return visitLng; }
    public void setVisitLng(Double visitLng) { this.visitLng = visitLng; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}

