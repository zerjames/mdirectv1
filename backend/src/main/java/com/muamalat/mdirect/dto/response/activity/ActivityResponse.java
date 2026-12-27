package com.muamalat.mdirect.dto.response.activity;

import java.time.*;
import java.util.*;

public record ActivityResponse(
    UUID leadActivityId,
    UUID leadId,
    String actorNik,
    String actorName,
    String activityTypeCode,
    String activityType,
    String statusCode,
    String activityResult,
    String statusAfter,
    String statusClassCode,
    LocalDate nextActionDate,
    String remarks,
    List<String> photoKeys,
    String visitLocation,
    Double visitLat,
    Double visitLng,
    Instant occurredAt,
    Instant createdAt,
    List<String> photoUrls,
    String visitPhotoPath,
    String visitPhotoName) {}
