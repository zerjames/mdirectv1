package com.muamalat.mdirect.service.team;

import com.muamalat.mdirect.dto.response.team.*;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.mapper.*;
import com.muamalat.mdirect.model.team.*;
import com.muamalat.mdirect.repository.organization.OrganizationRepository;
import com.muamalat.mdirect.repository.team.TeamRepository;
import com.muamalat.mdirect.service.lead.LeadService;
import com.muamalat.mdirect.service.master.ActivityPolicy;
import com.muamalat.mdirect.service.organization.AccessService;
import com.muamalat.mdirect.service.user.UserService;
import java.math.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class TeamService {
  private static final int CALL_TARGET = 10, VISIT_TARGET = 2;
  private final TeamRepository repository;
  private final OrganizationRepository organizations;
  private final AccessService access;
  private final UserService users;
  private final LeadService leads;
  private final UserMapper userMapper;
  private final VisitMapper visitMapper;
  private final Clock clock;

  public TeamService(
      TeamRepository repository,
      OrganizationRepository organizations,
      AccessService access,
      UserService users,
      LeadService leads,
      UserMapper userMapper,
      VisitMapper visitMapper,
      Clock clock) {
    this.repository = repository;
    this.organizations = organizations;
    this.access = access;
    this.users = users;
    this.leads = leads;
    this.userMapper = userMapper;
    this.visitMapper = visitMapper;
    this.clock = clock;
  }

  public TeamResponse monitoring(UUID actor, String startDate, String endDate) {
    LocalDate today = LocalDate.now(clock);
    LocalDate end = parse(endDate);
    if (end == null) end = today;
    LocalDate start = parse(startDate);
    if (start == null) start = end.minusDays(6);
    if (start.isAfter(end)) {
      var tmp = start;
      start = end;
      end = tmp;
    }
    if (ChronoUnit.DAYS.between(start, end) > 365) start = end.minusDays(365);
    int rangeDays = (int) ChronoUnit.DAYS.between(start, end) + 1;
    int workingDays = repository.workingDays(start, end);

    var scope = access.scope(actor);
    var ids = access.monitoredUsers(scope);
    var profiles = users.profiles(ids);
    var counts = repository.counts(scope, ids, today, start, end);
    var activityRows = repository.activityCountsByUser(ids, start, end);
    var activeWorkDaysMap = repository.workingDaysByUser(ids, start, end);
    var cutiDaysMap = repository.cutiDaysByUser(ids, start, end);
    var onLeaveToday = repository.approvedLeaveUsersOnDate(ids, today);

    var callsByUser = new HashMap<UUID, Integer>();
    var visitsByUser = new HashMap<UUID, Integer>();
    for (var row : activityRows) {
      switch (ActivityPolicy.classify(row.activityCode(), row.activityName())) {
        case VISIT -> visitsByUser.merge(row.userId(), row.count(), Integer::sum);
        case CALL -> callsByUser.merge(row.userId(), row.count(), Integer::sum);
        case OTHER -> {}
      }
    }

    var members =
        profiles.values().stream()
            .map(
                profile -> {
                  var u = userMapper.response(profile);
                  var c =
                      counts.getOrDefault(
                          u.userId(), new LeadCounts(u.userId(), 0, 0, 0, 0, 0, 0));
                  int activeLeads = c.activeCount();
                  int closedTotal = c.closedCount();
                  int totalLeads = activeLeads + closedTotal;
                  int closedWon = Math.min(c.closedWonCount(), closedTotal);
                  int closedLost = Math.max(0, closedTotal - closedWon);
                  int totalCalls = callsByUser.getOrDefault(u.userId(), 0);
                  int totalVisits = visitsByUser.getOrDefault(u.userId(), 0);
                  int cutiDays = Math.min(workingDays, cutiDaysMap.getOrDefault(u.userId(), 0));
                  int activeWorkDays = activeWorkDaysMap.getOrDefault(u.userId(), workingDays);
                  String rawAttendance =
                      u.attendanceToday() == null ? "Belum Check-In" : u.attendanceToday();
                  String attLower = rawAttendance.trim().toLowerCase(Locale.ROOT);
                  boolean leaveByAttendance =
                      attLower.equals("cuti") || attLower.equals("leave");
                  boolean onLeave =
                      leaveByAttendance
                          || onLeaveToday.contains(u.userId())
                          || (workingDays > 0 && activeWorkDays == 0);
                  String displayAttendance = onLeave ? "Cuti" : rawAttendance;
                  double avgCall =
                      activeWorkDays > 0 ? average(totalCalls, activeWorkDays) : 0.0;
                  double avgVisit =
                      activeWorkDays > 0 ? average(totalVisits, activeWorkDays) : 0.0;
                  String status = classifyPerformance(onLeave, avgCall, avgVisit);
                  return new TeamMemberResponse(
                      u.userId(),
                      u.username(),
                      u.salesAccount(),
                      u.nik(),
                      u.name(),
                      u.position(),
                      u.role(),
                      u.unitId(),
                      u.unitCode(),
                      u.unitName(),
                      u.region(),
                      u.mktCodes(),
                      displayAttendance,
                      c.actionedCount(),
                      totalLeads,
                      activeLeads,
                      closedTotal,
                      closedWon,
                      closedLost,
                      activeLeads,
                      closedTotal,
                      closedWon,
                      c.overdueCount(),
                      totalCalls,
                      totalVisits,
                      rangeDays,
                      cutiDays,
                      activeWorkDays,
                      avgCall,
                      avgVisit,
                      onLeave,
                      status);
                })
            .sorted(TeamService::compareMemberPerformance)
            .toList();
    return new TeamResponse(
        userMapper.response(users.profile(actor)),
        members,
        start,
        end,
        rangeDays,
        CALL_TARGET,
        VISIT_TARGET);
  }

  private static String classifyPerformance(boolean onLeave, double avgCall, double avgVisit) {
    if (onLeave) return "CUTI";
    boolean callMet = avgCall >= CALL_TARGET;
    boolean visitMet = avgVisit >= VISIT_TARGET;
    if (callMet && visitMet) return "GREEN";
    if (callMet || visitMet) return "YELLOW";
    return "RED";
  }

  private static int statusOrder(String status) {
    return switch (status) {
      case "RED" -> 0;
      case "YELLOW" -> 1;
      case "GREEN" -> 2;
      default -> 3;
    };
  }

  private static int compareMemberPerformance(TeamMemberResponse a, TeamMemberResponse b) {
    int rankDiff = Integer.compare(statusOrder(a.performanceStatus()), statusOrder(b.performanceStatus()));
    if (rankDiff != 0) return rankDiff;
    if ("RED".equals(a.performanceStatus()) || "YELLOW".equals(a.performanceStatus())) {
      double scoreA = (a.avgCallPerDay() / CALL_TARGET) + (a.avgVisitPerDay() / VISIT_TARGET);
      double scoreB = (b.avgCallPerDay() / CALL_TARGET) + (b.avgVisitPerDay() / VISIT_TARGET);
      int scoreDiff = Double.compare(scoreA, scoreB);
      if (scoreDiff != 0) return scoreDiff;
      int callDiff = Double.compare(a.avgCallPerDay(), b.avgCallPerDay());
      if (callDiff != 0) return callDiff;
      int visitDiff = Double.compare(a.avgVisitPerDay(), b.avgVisitPerDay());
      if (visitDiff != 0) return visitDiff;
    } else if ("GREEN".equals(a.performanceStatus())) {
      double scoreA = (a.avgCallPerDay() / CALL_TARGET) + (a.avgVisitPerDay() / VISIT_TARGET);
      double scoreB = (b.avgCallPerDay() / CALL_TARGET) + (b.avgVisitPerDay() / VISIT_TARGET);
      int scoreDiff = Double.compare(scoreB, scoreA);
      if (scoreDiff != 0) return scoreDiff;
    }
    return a.name().compareToIgnoreCase(b.name());
  }

  public List<AssignableRmResponse> assignable(UUID actor, UUID exclude) {
    var scope = access.scope(actor);
    if (!scope.canMonitor()) return List.of();
    var ids = organizations.primaryUsersInScope(actor, scope.unitIds());
    ids.remove(actor);
    if (exclude != null) ids.remove(exclude);
    return users.profiles(ids).values().stream()
        .filter(p -> !p.canMonitorTeam() && p.primary() != null)
        .map(userMapper::response)
        .map(
            u ->
                new AssignableRmResponse(
                    u.userId(),
                    u.username(),
                    u.salesAccount(),
                    u.nik(),
                    u.name(),
                    u.position(),
                    u.unitId(),
                    u.unitCode(),
                    u.unitName(),
                    u.region(),
                    "RM",
                    u.attendanceToday(),
                    true))
        .sorted(Comparator.comparing(AssignableRmResponse::salesAccount))
        .toList();
  }

  public DownlineLeadsResponse downline(
      UUID actor, String member, String status, String reference, String client) {
    UUID target = users.resolveKey(member);
    var scope = access.scope(actor);
    if (!access.canViewUser(scope, target)) throw BusinessException.forbidden();
    return new DownlineLeadsResponse(
        userMapper.response(users.profile(target)),
        leads.list(actor, target, status, reference, client));
  }

  public List<VisitResponse> visits(UUID actor, String startDate, String endDate) {
    LocalDate start = parse(startDate), end = parse(endDate);
    if (start != null && end != null && start.isAfter(end)) {
      var tmp = start;
      start = end;
      end = tmp;
    }
    return repository.visits(access.scope(actor), start, end).stream()
        .filter(v -> ActivityPolicy.isVisit(v.activityTypeCode(), v.activityType()))
        .map(visitMapper::response)
        .toList();
  }

  public DashboardResponse dashboard(UUID actor, String startDate, String endDate) {
    LocalDate today = LocalDate.now(clock);
    var profile = users.profile(actor);
    var user = userMapper.response(profile);
    var scope = access.scope(actor);
    var monitored = access.monitoredUsers(scope);
    var scopedUsers = new HashSet<>(monitored);
    if (scopedUsers.isEmpty()) scopedUsers.add(actor);
    var monitoredProfiles = users.profiles(monitored);
    var rmUsers = new HashSet<UUID>();
    monitoredProfiles.forEach(
        (id, p) -> {
          if (!p.canMonitorTeam()) rmUsers.add(id);
        });
    boolean supervisor = profile.canMonitorTeam();
    var kpiUsers = supervisor && !rmUsers.isEmpty() ? rmUsers : scopedUsers;
    int rmCount = 1;
    if (supervisor) {
      var onLeaveToday = repository.approvedLeaveUsersOnDate(kpiUsers, today);
      long activeRmToday =
          kpiUsers.stream()
              .filter(
                  id -> {
                    if (onLeaveToday.contains(id)) return false;
                    var p = monitoredProfiles.get(id);
                    String att =
                        p == null || p.attendanceToday() == null
                            ? ""
                            : p.attendanceToday().trim();
                    return !att.equalsIgnoreCase("CUTI") && !att.equalsIgnoreCase("Leave");
                  })
              .count();
      rmCount = (int) Math.max(1, activeRmToday);
    }
    LocalDate end = parse(endDate);
    if (end == null) end = today;
    LocalDate start = parse(startDate);
    if (start == null) start = end.minusDays(6);
    if (start.isAfter(end)) {
      var tmp = start;
      start = end;
      end = tmp;
    }
    if (ChronoUnit.DAYS.between(start, end) > 365) start = end.minusDays(365);
    int days = (int) ChronoUnit.DAYS.between(start, end) + 1;
    int workingDays = repository.workingDays(start, end);
    var daily = new LinkedHashMap<LocalDate, int[]>();
    for (LocalDate d = start; !d.isAfter(end); d = d.plusDays(1)) daily.put(d, new int[] {0, 0});
    int visits = 0, calls = 0;
    for (var row : repository.trend(scopedUsers, start, end)) {
      var count = daily.get(row.dateKey());
      if (count == null) continue;
      switch (ActivityPolicy.classify(row.activityCode(), row.activityName())) {
        case VISIT -> {
          count[0] += row.count();
          visits += row.count();
        }
        case CALL -> {
          count[1] += row.count();
          calls += row.count();
        }
        case OTHER -> {}
      }
    }
    var trend =
        daily.entrySet().stream()
            .map(
                e ->
                    new ActivityTrendResponse(
                        e.getKey(),
                        e.getValue()[0],
                        e.getValue()[1],
                        e.getValue()[0] + e.getValue()[1]))
            .toList();
    var userWorkingDays = repository.workingDaysByUser(kpiUsers, start, end);
    int activeDays;
    double denominator;
    if (supervisor) {
      int totalManWorkingDays =
          userWorkingDays.values().stream().mapToInt(Integer::intValue).sum();
      activeDays = workingDays;
      denominator = Math.max(1, totalManWorkingDays);
    } else {
      activeDays = userWorkingDays.getOrDefault(actor, workingDays);
      denominator = Math.max(1, activeDays);
    }
    var counts = repository.daily(scopedUsers, today);
    return new DashboardResponse(
        start,
        end,
        days,
        activeDays,
        rmCount,
        calls,
        visits,
        average(calls, denominator),
        average(visits, denominator),
        CALL_TARGET,
        VISIT_TARGET,
        new DailySummaryResponse(
            counts.leadsCreated(), counts.followUpActivities(), counts.leadsFollowedUp()),
        trend,
        user.targets(),
        profile.unreadContentCount());
  }

  private static double average(int total, double days) {
    return BigDecimal.valueOf(total / days).setScale(1, RoundingMode.HALF_UP).doubleValue();
  }

  private static LocalDate parse(String value) {
    if (value == null || value.isBlank()) return null;
    try {
      return LocalDate.parse(value.trim().substring(0, Math.min(10, value.trim().length())));
    } catch (java.time.format.DateTimeParseException e) {
      return null;
    }
  }
}
