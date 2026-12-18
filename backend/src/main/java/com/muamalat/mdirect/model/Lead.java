package com.muamalat.mdirect.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "leads", indexes = {
    @Index(name = "idx_leads_owner_status", columnList = "owner_nik, status"),
    @Index(name = "idx_leads_ref", columnList = "reference_no")
})
public class Lead {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "lead_id")
    private Long leadId;

    @Column(name = "reference_no", nullable = false, length = 40)
    private String referenceNo;

    @Column(name = "client_name", nullable = false, length = 150)
    private String clientName;

    @Column(name = "customer_category", nullable = false, length = 50)
    private String customerCategory = "Individu";

    @Column(name = "leads_type", nullable = false, length = 80)
    private String leadsType;

    @Column(name = "source", nullable = false, length = 40)
    private String source; // Campaign, Sales Trigger, Own

    @Column(name = "segment", nullable = false, length = 80)
    private String segment;

    @Column(name = "product", nullable = false, length = 80)
    private String product;

    @Column(name = "amount", precision = 18, scale = 2)
    private BigDecimal amount = BigDecimal.ZERO;

    @Column(name = "status", nullable = false, length = 20)
    private String status = "Open"; // Open, Pending, Closed

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "remarks", columnDefinition = "TEXT")
    private String remarks;

    @Column(name = "owner_nik", nullable = false, length = 30)
    private String ownerNik;

    @Column(name = "actioned_today")
    private boolean actionedToday = false;

    @Column(name = "last_visit_location", length = 255)
    private String lastVisitLocation;

    @Column(name = "last_visit_lat")
    private Double lastVisitLat;

    @Column(name = "last_visit_lng")
    private Double lastVisitLng;

    @Column(name = "last_activity_summary", length = 255)
    private String lastActivitySummary;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getLeadId() { return leadId; }
    public void setLeadId(Long leadId) { this.leadId = leadId; }
    public String getReferenceNo() { return referenceNo; }
    public void setReferenceNo(String referenceNo) { this.referenceNo = referenceNo; }
    public String getClientName() { return clientName; }
    public void setClientName(String clientName) { this.clientName = clientName; }
    public String getCustomerCategory() { return customerCategory; }
    public void setCustomerCategory(String customerCategory) { this.customerCategory = customerCategory; }
    public String getLeadsType() { return leadsType; }
    public void setLeadsType(String leadsType) { this.leadsType = leadsType; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getSegment() { return segment; }
    public void setSegment(String segment) { this.segment = segment; }
    public String getProduct() { return product; }
    public void setProduct(String product) { this.product = product; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public LocalDate getDueDate() { return dueDate; }
    public void setDueDate(LocalDate dueDate) { this.dueDate = dueDate; }
    public String getRemarks() { return remarks; }
    public void setRemarks(String remarks) { this.remarks = remarks; }
    public String getOwnerNik() { return ownerNik; }
    public void setOwnerNik(String ownerNik) { this.ownerNik = ownerNik; }
    public boolean isActionedToday() { return actionedToday; }
    public void setActionedToday(boolean actionedToday) { this.actionedToday = actionedToday; }
    public String getLastVisitLocation() { return lastVisitLocation; }
    public void setLastVisitLocation(String lastVisitLocation) { this.lastVisitLocation = lastVisitLocation; }
    public Double getLastVisitLat() { return lastVisitLat; }
    public void setLastVisitLat(Double lastVisitLat) { this.lastVisitLat = lastVisitLat; }
    public Double getLastVisitLng() { return lastVisitLng; }
    public void setLastVisitLng(Double lastVisitLng) { this.lastVisitLng = lastVisitLng; }
    public String getLastActivitySummary() { return lastActivitySummary; }
    public void setLastActivitySummary(String lastActivitySummary) { this.lastActivitySummary = lastActivitySummary; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}

