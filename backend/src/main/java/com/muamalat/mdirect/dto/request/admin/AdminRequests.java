package com.muamalat.mdirect.dto.request.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;

/** Full replacement inputs for administrative PUT endpoints; server-owned fields are excluded. */
public final class AdminRequests {
  private AdminRequests() {}

  public record Master(
      @NotBlank @Size(max = 80) String code,
      @NotBlank @Size(max = 200) String name,
      @NotNull Boolean isActive, String description, UUID statusClassId) {}

  public record User(
      @NotBlank @Size(max = 120) String username,
      @NotBlank @Size(max = 100) String salesAccount,
      @NotBlank @Size(max = 200) String fullName,
      @Size(min = 12, max = 72) String password,
      String avatarObjectKey, @NotNull Boolean isActive,
      @NotNull Set<@NotNull UUID> roleIds,
      @NotNull Set<@NotNull UUID> monitoringUnitIds,
      @NotNull Set<@NotNull UUID> targetIds) {}

  public record Unit(UUID parentUnitId, @NotBlank @Size(max = 80) String code,
      @NotBlank @Size(max = 200) String name, String address, @Size(max = 200) String region,
      @NotNull Boolean isActive) {}

  public record Position(@NotNull UUID organizationUnitId, UUID reportsToPositionId,
      @NotBlank @Size(max = 80) String code, @NotBlank @Size(max = 200) String name,
      @NotNull Boolean isActive) {}

  public record Assignment(@NotNull UUID userId, @NotNull UUID positionId,
      @NotNull Boolean isPrimary, @NotNull OffsetDateTime validFrom, OffsetDateTime validUntil) {}

  public record Customer(@NotBlank @Size(max = 100) String referenceNo,
      @NotBlank @Size(max = 250) String name, @NotNull UUID customerCategoryId,
      @NotNull Set<@NotNull UUID> segmentIds) {}

  public record Target(@NotBlank @Size(max = 200) String name,
      @NotNull @DecimalMin("0") @Digits(integer = 18, fraction = 2) BigDecimal targetValue,
      String description, @NotNull Boolean isActive) {}

  public record Content(@NotNull UUID contentTypeId, UUID categoryId,
      @NotBlank @Size(max = 250) String title, String subtitle, String body,
      @NotNull @Size(max = 50) List<@NotBlank String> mediaKeys,
      OffsetDateTime publishedAt, @NotNull Boolean isFeatured, @NotNull Boolean isActive) {}

  public record ContentRule(@NotNull UUID contentItemId, UUID userId, UUID organizationUnitId,
      UUID positionId, UUID roleId, UUID leadId, UUID productId, UUID segmentId,
      UUID leadTypeId, UUID statusClassId, @NotNull Boolean includeDescendants) {}

  public record Lead(@NotNull UUID customerId, @NotNull UUID segmentId,
      @NotNull UUID productId, @NotNull UUID leadTypeId, @NotNull UUID assignedToUserId,
      @NotNull @DecimalMin("0") @Digits(integer = 18, fraction = 2) BigDecimal amount,
      @NotNull @Pattern(regexp = "[A-Z]{3}") String currencyCode,
      LocalDate dueDate, LocalDate expiredDate, String remarks) {}

  public record ActivityResult(@NotNull UUID leadId, @NotNull UUID statusId,
      LocalDate nextActionDate, String remarks) {}

  public record Activity(@NotNull UUID activityTypeId, @NotNull UUID performedBy,
      @NotNull OffsetDateTime occurredAt, String description,
      @NotNull @Size(max = 50) List<@NotBlank String> photoKeys,
      @DecimalMin("-90") @DecimalMax("90") BigDecimal latitude,
      @DecimalMin("-180") @DecimalMax("180") BigDecimal longitude, String locationAddress,
      @NotEmpty @Size(max = 100) List<@NotNull @Valid ActivityResult> results) {}

  public record Attendance(@NotNull UUID userId, @NotNull LocalDate businessDate,
      @NotNull UUID workModeId, UUID leaveRequestId) {}

  public record Leave(@NotNull UUID applicantUserId, @NotNull UUID leaveTypeId,
      @NotNull LocalDate startDate, @NotNull LocalDate endDate, @NotBlank String reason,
      @NotNull @Size(max = 50) List<@NotBlank String> attachmentKeys) {}

  public record Comment(@NotNull UUID leadId, @NotBlank String body) {}
}
