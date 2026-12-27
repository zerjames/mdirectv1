package com.muamalat.mdirect.mapper;

import com.muamalat.mdirect.dto.response.user.*;
import com.muamalat.mdirect.model.user.UserProfile;
import org.springframework.stereotype.Component;

@Component
public class UserMapper {
  public UserResponse response(UserProfile p) {
    var u = p.account();
    var a = p.primary();
    String sales = u.salesAccount();
    return new UserResponse(
        u.id(),
        u.username(),
        sales,
        sales,
        u.fullName(),
        a == null ? "Staff" : a.positionName(),
        a == null ? null : a.positionCode(),
        a == null ? null : a.positionId(),
        a == null ? null : a.id(),
        a == null ? null : a.unitId(),
        a == null ? null : a.unitCode(),
        a == null ? "Bank Muamalat" : a.unitName(),
        a == null ? null : a.region(),
        p.uiRole(),
        p.roles(),
        p.canMonitorTeam(),
        a == null ? sales : a.unitCode(),
        a == null ? null : a.supervisorSalesAccount(),
        a == null ? null : a.supervisorSalesAccount(),
        a == null ? null : a.supervisorName(),
        a == null ? null : a.supervisorPositionName(),
        p.attendanceToday(),
        p.attendanceCheckedInAt(),
        p.targets().stream()
            .map(t -> new TargetResponse(t.targetId(), t.name(), t.targetValue(), t.description()))
            .toList(),
        p.unreadContentCount());
  }
}
