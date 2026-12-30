package com.muamalat.mdirect.model.organization;

import java.util.*;

public record UplineNode(
    int level,
    UUID userId,
    String salesAccount,
    String name,
    String positionName,
    String unitName,
    String region) {}
