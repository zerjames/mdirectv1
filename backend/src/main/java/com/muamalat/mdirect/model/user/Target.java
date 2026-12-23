package com.muamalat.mdirect.model.user;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;

public record Target(UUID targetId, String name, BigDecimal targetValue, String description) {}
