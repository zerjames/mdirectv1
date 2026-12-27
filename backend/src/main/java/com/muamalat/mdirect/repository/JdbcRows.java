package com.muamalat.mdirect.repository;

import java.sql.*;
import java.time.*;
import java.util.*;

public final class JdbcRows {
  private JdbcRows() {}

  public static UUID uuid(ResultSet rs, String name) throws SQLException {
    String value = rs.getString(name);
    return value == null ? null : UUID.fromString(value);
  }

  public static Instant instant(ResultSet rs, String name) throws SQLException {
    Timestamp value = rs.getTimestamp(name);
    return value == null ? null : value.toInstant();
  }

  public static LocalDate date(ResultSet rs, String name) throws SQLException {
    java.sql.Date value = rs.getDate(name);
    return value == null ? null : value.toLocalDate();
  }

  public static Double decimal(ResultSet rs, String name) throws SQLException {
    double value = rs.getDouble(name);
    return rs.wasNull() ? null : value;
  }

  public static List<String> strings(ResultSet rs, String name) throws SQLException {
    java.sql.Array value = rs.getArray(name);
    if (value == null) return List.of();
    try {
      return Arrays.stream((Object[]) value.getArray())
          .filter(Objects::nonNull)
          .map(Object::toString)
          .toList();
    } finally {
      value.free();
    }
  }
}
