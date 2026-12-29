package com.muamalat.mdirect.dto.response.user;

import java.util.*;

public record UplineNodeResponse(
    int level,
    UUID userId,
    String salesAccount,
    String name,
    String positionName,
    String unitName,
    String region) {}
