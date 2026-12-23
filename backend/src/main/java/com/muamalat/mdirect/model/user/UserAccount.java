package com.muamalat.mdirect.model.user;

import java.time.*;
import java.util.*;

public record UserAccount(
    UUID id,
    String username,
    String salesAccount,
    String fullName,
    String passwordHash,
    String avatarObjectKey,
    boolean active) {}
