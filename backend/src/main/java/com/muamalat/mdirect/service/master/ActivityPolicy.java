package com.muamalat.mdirect.service.master;

import java.util.Locale;
import java.util.Set;

public final class ActivityPolicy {
  private static final Set<String> GEOTAG_CODES =
      Set.of(
          "VISIT",
          "DEMO-VISIT",
          "JOINT_VISIT",
          "EVENT",
          "TRAINING",
          "PROSES_PKS",
          "SERVICE_WALK_IN",
          "ENGAGEMENT_DEVELOPER",
          "AKAD_PEMBIAYAAN",
          "DOCUMENT_PICK_UP");

  private ActivityPolicy() {}

  public static boolean requiresGeotag(String code, String name) {
    String c = code == null ? "" : code.toUpperCase(Locale.ROOT),
        n = name == null ? "" : name.toLowerCase(Locale.ROOT);
    return GEOTAG_CODES.contains(c)
        || n.contains("visit")
        || n.contains("event")
        || n.contains("training")
        || n.contains("akad")
        || n.contains("walk in")
        || n.contains("pks")
        || n.contains("developer")
        || n.contains("pick up");
  }

  public static String statusTitle(String code) {
    return switch (code == null ? "OPEN" : code) {
      case "CLOSED" -> "Closed";
      case "PENDING" -> "Pending";
      default -> "Open";
    };
  }
}
