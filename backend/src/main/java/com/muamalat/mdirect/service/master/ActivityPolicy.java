package com.muamalat.mdirect.service.master;

import java.util.Locale;
import java.util.Set;

public final class ActivityPolicy {
  public enum ActivityCategory {
    CALL,
    VISIT,
    OTHER
  }

  private static final Set<String> CALL_CODES =
      Set.of(
          "CALL",
          "DEMO-CALL",
          "SERVICE_CALL",
          "FOLLOW_UP_TELE",
          "FOLLOW_UP_FLOW_RATE");

  private static final Set<String> VISIT_CODES =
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

  public static ActivityCategory classify(String code, String name) {
    String c = code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    String n = name == null ? "" : name.trim().toLowerCase(Locale.ROOT);

    if (CALL_CODES.contains(c)
        || c.contains("CALL")
        || c.contains("TELE")
        || c.contains("PHONE")
        || c.contains("WHATSAPP")
        || n.contains("call")
        || n.contains("telepon")
        || n.contains("telpon")
        || n.contains("tele")
        || n.contains("phone")
        || n.contains("whatsapp")) {
      return ActivityCategory.CALL;
    }

    if (VISIT_CODES.contains(c)
        || c.contains("VISIT")
        || c.contains("KUNJUNGAN")
        || c.contains("AKAD")
        || c.contains("WALK_IN")
        || c.contains("TATAP_MUKA")
        || n.contains("visit")
        || n.contains("kunjungan")
        || n.contains("tatap muka")
        || n.contains("face to face")
        || n.contains("event")
        || n.contains("training")
        || n.contains("akad")
        || n.contains("walk in")
        || n.contains("walk-in")
        || n.contains("pks")
        || n.contains("developer")
        || n.contains("pick up")
        || n.contains("pickup")) {
      return ActivityCategory.VISIT;
    }

    return ActivityCategory.OTHER;
  }

  public static boolean isCall(String code, String name) {
    return classify(code, name) == ActivityCategory.CALL;
  }

  public static boolean isVisit(String code, String name) {
    return classify(code, name) == ActivityCategory.VISIT;
  }

  public static boolean requiresGeotag(String code, String name) {
    return isVisit(code, name);
  }

  public static String statusTitle(String code) {
    return switch (code == null ? "OPEN" : code) {
      case "CLOSED" -> "Closed";
      case "PENDING" -> "Pending";
      default -> "Open";
    };
  }
}
