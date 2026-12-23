package com.muamalat.mdirect.dto.response.lead;

import java.time.*;
import java.util.*;

public record PipelineResponse(
    UUID id,
    String source,
    String title,
    String detail,
    String statusAfter,
    String actorName,
    String remarks,
    LocalDate nextActionDate,
    List<String> photoUrls,
    String visitPhotoPath,
    String visitPhotoName,
    String visitLocation,
    Double visitLat,
    Double visitLng,
    Instant occurredAt,
    Instant createdAt) {}
