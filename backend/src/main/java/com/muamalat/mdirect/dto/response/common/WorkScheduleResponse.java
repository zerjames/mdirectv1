package com.muamalat.mdirect.dto.response.common;

public record WorkScheduleResponse(
    String startTime, String cutoffTime, String timezone, String timezoneLabel) {
  public static String labelForTimezone(String timezone) {
    if (timezone == null) return "WIB";
    return switch (timezone.trim()) {
      case "Asia/Makassar", "Asia/Ujung_Pandang" -> "WITA";
      case "Asia/Jayapura" -> "WIT";
      default -> "WIB";
    };
  }

  public static WorkScheduleResponse of(String startTime, String cutoffTime, String timezone) {
    String tz = (timezone == null || timezone.isBlank()) ? "Asia/Jakarta" : timezone.trim();
    String start = (startTime == null || startTime.isBlank()) ? "08:00" : startTime.trim();
    String cutoff = (cutoffTime == null || cutoffTime.isBlank()) ? "17:00" : cutoffTime.trim();
    return new WorkScheduleResponse(start, cutoff, tz, labelForTimezone(tz));
  }
}
