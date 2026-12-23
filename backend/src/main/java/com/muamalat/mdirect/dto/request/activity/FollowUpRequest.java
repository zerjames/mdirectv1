package com.muamalat.mdirect.dto.request.activity;

import jakarta.validation.constraints.NotBlank;
import java.time.*;
import java.util.*;
import org.springframework.format.annotation.DateTimeFormat;

public record FollowUpRequest(
    @NotBlank String activityType,
    @NotBlank String activityResult,
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate nextActionDate,
    String remarks,
    String visitLocation,
    Double visitLat,
    Double visitLng) {}
