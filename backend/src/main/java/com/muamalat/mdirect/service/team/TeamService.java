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

  public TeamResponse monitoring(UUID actor) {
    var scope = access.scope(actor);
    var ids = access.monitoredUsers(scope);
    var profiles = users.profiles(ids);
    var counts = repository.counts(scope, ids, LocalDate.now(clock));
    var members =
        profiles.values().stream()
            .map(
                profile -> {
                  var u = userMapper.response(profile);
                  var c = counts.getOrDefault(u.userId(), new LeadCounts(u.userId(), 0, 0, 0, 0));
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
                      u.attendanceToday() == null ? "Belum Check-In" : u.attendanceToday(),
                      c.actionedCount(),
                      c.activeCount(),
                      c.closedCount(),
                      c.overdueCount());
                })
            .sorted(Comparator.comparing(TeamMemberResponse::salesAccount))
            .toList();
    return new TeamResponse(userMapper.response(users.profile(actor)), members);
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
        .map(visitMapper::response)
        .toList();
  }

  public DashboardResponse dashboard(UUID actor, String startDate, String endDate) {
    var profile = users.profile(actor);
    var user = userMapper.response(profile);
    var scope = access.scope(actor);
    var monitored = access.monitoredUsers(scope);
    var scopedUsers = new HashSet<>(monitored);
    if (scopedUsers.isEmpty()) scopedUsers.add(actor);
    var rmUsers = new HashSet<UUID>();
    users
        .profiles(monitored)
        .forEach(
            (id, p) -> {
              if (!p.canMonitorTeam()) rmUsers.add(id);
            });
    boolean supervisor = profile.canMonitorTeam();
    int rmCount =
        supervisor ? Math.max(1, rmUsers.isEmpty() ? scopedUsers.size() : rmUsers.size()) : 1;
    LocalDate end = parse(endDate);
    if (end == null) end = LocalDate.now(clock);
    LocalDate start = parse(startDate);
    if (start == null) start = end.minusDays(6);
    if (start.isAfter(end)) {
      var tmp = start;
      start = end;
      end = tmp;
    }
    if (ChronoUnit.DAYS.between(start, end) > 365) start = end.minusDays(365);
    int days = (int) ChronoUnit.DAYS.between(start, end) + 1;
    var daily = new LinkedHashMap<LocalDate, int[]>();
    for (LocalDate d = start; !d.isAfter(end); d = d.plusDays(1)) daily.put(d, new int[] {0, 0});
    int visits = 0, calls = 0;
    for (var row : repository.trend(scopedUsers, start, end)) {
      var count = daily.get(row.dateKey());
      if (ActivityPolicy.requiresGeotag(row.activityCode(), row.activityName())) {
        count[0] += row.count();
        visits += row.count();
      } else {
        count[1] += row.count();
        calls += row.count();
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
    int cuti =
        repository.cutiDays(supervisor && !rmUsers.isEmpty() ? rmUsers : scopedUsers, start, end);
    int activeDays = supervisor ? days : Math.max(1, days - cuti);
    double denominator = supervisor ? Math.max(1, (long) rmCount * days - cuti) : activeDays;
    var counts = repository.daily(scopedUsers, LocalDate.now(clock));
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
