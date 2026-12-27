package com.muamalat.mdirect.model.lead;

import java.time.*;
import java.util.*;

public record CommentView(
    UUID leadCommentId,
    UUID leadId,
    String authorNik,
    String authorName,
    String authorRole,
    String commentText,
    Instant createdAt) {}
