package com.muamalat.mdirect.dto.response.lead;

import java.time.*;
import java.util.*;

public record CommentResponse(
    UUID leadCommentId,
    UUID leadId,
    String authorNik,
    String authorName,
    String authorRole,
    String commentText,
    Instant createdAt) {}
