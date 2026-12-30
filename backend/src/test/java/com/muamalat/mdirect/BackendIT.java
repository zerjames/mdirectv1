package com.muamalat.mdirect;

import static com.muamalat.mdirect.jooq.generated.Tables.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.*;
import com.muamalat.mdirect.config.StorageProperties;
import com.muamalat.mdirect.dto.request.activity.FollowUpRequest;
import com.muamalat.mdirect.dto.request.leave.*;
import com.muamalat.mdirect.exception.BusinessException;
import com.muamalat.mdirect.service.activity.ActivityService;
import com.muamalat.mdirect.service.lead.LeadService;
import com.muamalat.mdirect.service.leave.LeaveService;
import io.minio.*;
import java.io.*;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import javax.sql.DataSource;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.jooq.DSLContext;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest(
    properties = {
      "app.jobs.expiry.enabled=false",
      "app.jwt.secret=integration-only-secret-with-at-least-sixty-four-characters-123456789"
    })
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Testcontainers
class BackendIT {
  @Container
  static final PostgreSQLContainer<?> POSTGRES =
      new PostgreSQLContainer<>("postgres:16-alpine")
          .withDatabaseName("mdirect_test")
          .withUsername("integration_user")
          .withPassword("integration-only-postgres");

  @Container
  static final GenericContainer<?> MINIO =
      new GenericContainer<>("bitnamilegacy/minio:latest")
          .withImagePullPolicy(image -> false)
          .withEnv("MINIO_ROOT_USER", "integration-admin")
          .withEnv("MINIO_ROOT_PASSWORD", "integration-only-minio-password")
          .withEnv("MINIO_DEFAULT_BUCKETS", "mdirect-test:none")
          .withEnv("MINIO_BROWSER", "off")
          .withExposedPorts(9000);

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry r) {
    r.add("spring.datasource.url", POSTGRES::getJdbcUrl);
    r.add("spring.datasource.username", POSTGRES::getUsername);
    r.add("spring.datasource.password", POSTGRES::getPassword);
    r.add(
        "app.storage.endpoint",
        () -> "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000));
    r.add(
        "app.storage.public-endpoint",
        () -> "http://" + MINIO.getHost() + ":" + MINIO.getMappedPort(9000));
    r.add("app.storage.access-key", () -> "integration-admin");
    r.add("app.storage.secret-key", () -> "integration-only-minio-password");
    r.add("app.storage.bucket", () -> "mdirect-test");
  }

  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired DSLContext dsl;
  @Autowired JdbcTemplate jdbc;
  @Autowired DataSource dataSource;
  @Autowired PasswordEncoder passwords;
  @Autowired LeadService leads;
  @Autowired ActivityService activities;
  @Autowired LeaveService leaves;

  @Autowired
  @Qualifier("storageClient")
  MinioClient storage;

  @Autowired StorageProperties storageProperties;
  private UUID root,
      branchA,
      branchB,
      hq,
      head,
      rm1,
      rm2,
      outside,
      regional,
      headPosition,
      headAssignment;
  private static final String PASSWORD = "integration-only-user-password";
  private static final ZoneId JAKARTA = ZoneId.of("Asia/Jakarta");

  private LocalDate today() {
    return LocalDate.now(JAKARTA);
  }

  private UUID lookup(String table, String code) {
    return jdbc.queryForObject("SELECT id FROM " + table + " WHERE code=?", UUID.class, code);
  }

  @BeforeEach
  void fixtures() throws Exception {
    try (var connection = dataSource.getConnection()) {
      assertEquals(
          "mdirect_test",
          connection.getCatalog(),
          "Fixture cleanup must never run against a local application database");
    }
    var tables =
        jdbc.queryForList(
            "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND"
                + " table_type='BASE TABLE' AND table_name<>'flyway_schema_history'",
            String.class);
    assertEquals(35, tables.size());
    tables.forEach(t -> assertTrue(t.matches("[a-z_]+")));
    jdbc.execute("TRUNCATE TABLE " + String.join(",", tables) + " CASCADE");
    new ResourceDatabasePopulator(new ClassPathResource("db/seed/init_seed.sql"))
        .execute(dataSource);
    for (int attempt = 0; attempt < 60; attempt++) {
      var health =
          MINIO.execInContainer(
              "sh",
              "-c",
              "grep -qx minio /proc/1/comm && curl --fail --silent"
                  + " http://127.0.0.1:9000/minio/health/ready");
      if (health.getExitCode() == 0) break;
      if (attempt == 59) fail("MinIO final server did not become ready");
      Thread.sleep(250);
    }
    for (var item :
        storage.listObjects(
            ListObjectsArgs.builder().bucket("mdirect-test").recursive(true).build()))
      storage.removeObject(
          RemoveObjectArgs.builder()
              .bucket("mdirect-test")
              .object(item.get().objectName())
              .build());
    root = unit(null, "HQ");
    branchA = unit(root, "BR-A");
    branchB = unit(root, "BR-B");
    String hash = passwords.encode(PASSWORD);
    hq = user("hq", hash);
    head = user("head", hash);
    rm1 = user("sales1", hash);
    rm2 = user("sales2", hash);
    outside = user("outside", hash);
    regional = user("regional", hash);
    UUID regionalPosition = position(root, null, "DIRECTOR"),
        hqPosition = position(root, null, "MONITOR");
    headPosition = position(branchA, regionalPosition, "HEAD-A");
    UUID otherHead = position(branchB, regionalPosition, "HEAD-B");
    assign(regional, regionalPosition);
    assign(hq, hqPosition);
    headAssignment = assign(head, headPosition);
    assign(rm1, position(branchA, headPosition, "SALES-1"));
    assign(rm2, position(branchA, headPosition, "SALES-2"));
    assign(outside, position(branchB, otherHead, "OUTSIDE"));
    dsl.insertInto(USER_MONITORING_SCOPES)
        .set(USER_MONITORING_SCOPES.USER_ID, hq)
        .set(USER_MONITORING_SCOPES.ORGANIZATION_UNIT_ID, branchA)
        .execute();
  }

  private UUID unit(UUID parent, String code) {
    return dsl.insertInto(ORGANIZATION_UNITS)
        .set(ORGANIZATION_UNITS.PARENT_UNIT_ID, parent)
        .set(ORGANIZATION_UNITS.CODE, code)
        .set(ORGANIZATION_UNITS.NAME, code)
        .returning(ORGANIZATION_UNITS.ID)
        .fetchOne()
        .get(ORGANIZATION_UNITS.ID);
  }

  private UUID position(UUID unit, UUID parent, String code) {
    return dsl.insertInto(POSITIONS)
        .set(POSITIONS.ORGANIZATION_UNIT_ID, unit)
        .set(POSITIONS.REPORTS_TO_POSITION_ID, parent)
        .set(POSITIONS.CODE, code)
        .set(POSITIONS.NAME, code)
        .returning(POSITIONS.ID)
        .fetchOne()
        .get(POSITIONS.ID);
  }

  private UUID user(String username, String hash) {
    return dsl.insertInto(USERS)
        .set(USERS.USERNAME, username)
        .set(USERS.SALES_ACCOUNT, username.toUpperCase(Locale.ROOT))
        .set(USERS.FULL_NAME, "Fixture " + username)
        .set(USERS.PASSWORD_HASH, hash)
        .returning(USERS.ID)
        .fetchOne()
        .get(USERS.ID);
  }

  private UUID assign(UUID user, UUID position) {
    return assign(user, position, OffsetDateTime.now().minusDays(1));
  }

  private UUID assign(UUID user, UUID position, OffsetDateTime from) {
    return dsl.insertInto(USER_ASSIGNMENTS)
        .set(USER_ASSIGNMENTS.USER_ID, user)
        .set(USER_ASSIGNMENTS.POSITION_ID, position)
        .set(USER_ASSIGNMENTS.IS_PRIMARY, true)
        .set(USER_ASSIGNMENTS.VALID_FROM, from)
        .returning(USER_ASSIGNMENTS.ID)
        .fetchOne()
        .get(USER_ASSIGNMENTS.ID);
  }

  private UUID lead(UUID owner, UUID unit, LocalDate due, LocalDate expired) {
    UUID customer =
        dsl.insertInto(CUSTOMERS)
            .set(CUSTOMERS.REFERENCE_NO, "FIX-" + UUID.randomUUID())
            .set(CUSTOMERS.NAME, "Synthetic Customer")
            .set(CUSTOMERS.CUSTOMER_CATEGORY_ID, lookup("customer_categories", "INDIVIDU"))
            .returning(CUSTOMERS.ID)
            .fetchOne()
            .get(CUSTOMERS.ID);
    UUID segment = lookup("segments", "LEADS_HO");
    dsl.insertInto(CUSTOMER_SEGMENTS)
        .set(CUSTOMER_SEGMENTS.CUSTOMER_ID, customer)
        .set(CUSTOMER_SEGMENTS.SEGMENT_ID, segment)
        .execute();
    return dsl.insertInto(LEADS)
        .set(LEADS.CUSTOMER_ID, customer)
        .set(LEADS.SEGMENT_ID, segment)
        .set(LEADS.PRODUCT_ID, lookup("products", "TAB_HIJRAH"))
        .set(LEADS.ORGANIZATION_UNIT_ID, unit)
        .set(LEADS.LEAD_TYPE_ID, lookup("lead_types", "OWN_LEAD"))
        .set(LEADS.ASSIGNED_TO_USER_ID, owner)
        .set(LEADS.CREATED_BY, owner)
        .set(LEADS.CURRENT_STATUS_ID, lookup("statuses", "OPEN"))
        .set(LEADS.AMOUNT, new BigDecimal("100.25"))
        .set(LEADS.CURRENCY_CODE, "IDR")
        .set(LEADS.DUE_DATE, due)
        .set(LEADS.EXPIRED_DATE, expired)
        .returning(LEADS.ID)
        .fetchOne()
        .get(LEADS.ID);
  }

  private String token(String username) throws Exception {
    var result =
        mvc.perform(
                post("/api/v1/auth/login")
                    .contentType("application/json")
                    .content(
                        json.writeValueAsString(
                            Map.of("identifier", username, "password", PASSWORD))))
            .andExpect(status().isOk())
            .andReturn();
    return json.readTree(result.getResponse().getContentAsString()).path("token").asText();
  }

  private String bearer(String username) throws Exception {
    return "Bearer " + token(username);
  }

  private int objectCount() throws Exception {
    int count = 0;
    for (var item :
        storage.listObjects(
            ListObjectsArgs.builder().bucket("mdirect-test").recursive(true).build())) {
      item.get();
      count++;
    }
    return count;
  }

  private FollowUpRequest followUp() {
    return new FollowUpRequest(
        "VISIT",
        "HUBUNGI_LAGI_NANTI",
        today().plusDays(1),
        "Synthetic visit",
        "Synthetic address",
        -6.2,
        106.8);
  }

  private MockMultipartFile photo() {
    return new MockMultipartFile(
        "photos",
        "photo.png",
        "image/png",
        Base64.getDecoder()
            .decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5xkAAAAASUVORK5CYII="));
  }

  @Test
  void loginLogoutAndExpiredSession() throws Exception {
    String token = bearer("sales1");
    mvc.perform(get("/api/v1/auth/me").header("Authorization", token))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.salesAccount").value("SALES1"))
        .andExpect(jsonPath("$.nik").value("SALES1"));
    mvc.perform(post("/api/v1/auth/logout").header("Authorization", token))
        .andExpect(status().isOk());
    mvc.perform(get("/api/v1/auth/me").header("Authorization", token))
        .andExpect(status().isUnauthorized());
    token = bearer("sales1");
    dsl.update(LOGINS)
        .set(LOGINS.LOGGED_IN_AT, OffsetDateTime.now().minusHours(1))
        .set(LOGINS.EXPIRES_AT, OffsetDateTime.now().minusSeconds(1))
        .execute();
    mvc.perform(get("/api/v1/auth/me").header("Authorization", token))
        .andExpect(status().isUnauthorized());
  }

  @Test
  void openApiDocumentsAuthenticationFilesAndReportsWithoutExposingInternalModels()
      throws Exception {
    var result = mvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andReturn();
    var spec = json.readTree(result.getResponse().getContentAsString());
    assertEquals("object", spec.at("/components/schemas/ApiError/type").asText());
    assertEquals(
        "string", spec.at("/components/schemas/ApiError/properties/message/type").asText());
    for (var reference : spec.findValues("$ref")) {
      String ref = reference.asText();
      if (ref.startsWith("#/"))
        assertFalse(spec.at(ref.substring(1)).isMissingNode(), "Unresolved OpenAPI reference: " + ref);
    }
    assertEquals("bearer", spec.at("/components/securitySchemes/bearerAuth/scheme").asText());
    assertTrue(
        spec.path("paths").path("/api/v1/auth/login").path("post").path("security").isEmpty());
    assertFalse(spec.path("paths").path("/api/v1/leads").path("get").path("security").isEmpty());
    var leaveContent =
        spec.path("paths").path("/api/v1/leaves").path("post").path("requestBody").path("content");
    assertTrue(leaveContent.has("application/json"));
    assertTrue(leaveContent.has("multipart/form-data"));
    assertTrue(
        spec.path("paths")
            .path("/api/v1/leads/{leadId}/follow-up")
            .path("post")
            .path("requestBody")
            .path("content")
            .has("multipart/form-data"));
    assertTrue(
        spec.path("paths")
            .path("/api/v1/reports/export")
            .path("get")
            .path("responses")
            .path("200")
            .path("content")
            .has("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
    assertFalse(spec.toString().contains("passwordHash"));
    assertEquals(
        "binary",
        spec.path("paths")
            .path("/api/v1/reports/export")
            .path("get")
            .path("responses")
            .path("200")
            .path("content")
            .path("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
            .path("schema")
            .path("format")
            .asText());
    assertFalse(spec.toString().contains("integration-only"));
    mvc.perform(get("/swagger-ui/index.html")).andExpect(status().isOk());
    mvc.perform(get("/api/v1/leads")).andExpect(status().isUnauthorized());
  }

  @Test
  void masterAndCreateLeadPreserveFrontendContract() throws Exception {
    String auth = bearer("sales1");
    mvc.perform(get("/api/v1/master").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.productItems.length()").value(50))
        .andExpect(
            jsonPath("$.leadSources[0].id").value(lookup("lead_types", "CAMPAIGN").toString()));
    var request =
        Map.of(
            "referenceNo",
            "SYNTHETIC-NEW",
            "clientName",
            "Synthetic New",
            "customerCategoryId",
            lookup("customer_categories", "INDIVIDU"),
            "segmentId",
            lookup("segments", "LEADS_HO"),
            "productId",
            lookup("products", "TAB_HIJRAH"),
            "amount",
            200,
            "currencyCode",
            "IDR");
    var result =
        mvc.perform(
                post("/api/v1/leads")
                    .header("Authorization", auth)
                    .contentType("application/json")
                    .content(json.writeValueAsString(request)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.source").value("Own Lead"))
            .andExpect(jsonPath("$.sourceCode").value("OWN_LEAD"))
            .andReturn();
    String id = json.readTree(result.getResponse().getContentAsString()).path("leadId").asText();
    mvc.perform(get("/api/v1/leads/" + id).header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.pipeline.length()").value(1));
  }

  @Test
  void optionalSeedPreservesExistingNamesAndActivation() {
    UUID id = lookup("products", "TAB_HIJRAH");
    dsl.update(PRODUCTS)
        .set(PRODUCTS.NAME, "Edited fixture product")
        .set(PRODUCTS.IS_ACTIVE, false)
        .where(PRODUCTS.ID.eq(id))
        .execute();
    new ResourceDatabasePopulator(new ClassPathResource("db/seed/init_seed.sql"))
        .execute(dataSource);
    var row =
        dsl.select(PRODUCTS.NAME, PRODUCTS.IS_ACTIVE)
            .from(PRODUCTS)
            .where(PRODUCTS.ID.eq(id))
            .fetchOne();
    assertEquals("Edited fixture product", row.get(PRODUCTS.NAME));
    assertFalse(row.get(PRODUCTS.IS_ACTIVE));
    assertEquals(50, dsl.fetchCount(PRODUCTS));
  }

  @Test
  void hierarchyAndUnitScopeNeverGrantUnrestrictedHqAccess() throws Exception {
    UUID own = lead(rm1, branchA, today().plusDays(2), today().plusDays(5)),
        other = lead(outside, branchB, today().plusDays(2), today().plusDays(5));
    String hqAuth = bearer("hq");
    mvc.perform(get("/api/v1/leads/" + own).header("Authorization", hqAuth))
        .andExpect(status().isOk());
    mvc.perform(get("/api/v1/leads/" + other).header("Authorization", hqAuth))
        .andExpect(status().isForbidden());
    mvc.perform(get("/api/v1/leads/" + other).header("Authorization", bearer("regional")))
        .andExpect(status().isOk());
    mvc.perform(get("/api/v1/leads/" + own).header("Authorization", bearer("sales2")))
        .andExpect(status().isForbidden());
    dsl.deleteFrom(USER_MONITORING_SCOPES).where(USER_MONITORING_SCOPES.USER_ID.eq(hq)).execute();
    mvc.perform(get("/api/v1/leads/" + own).header("Authorization", hqAuth))
        .andExpect(status().isForbidden());
  }

  @Test
  void scopedTeamLeadListPreservesDefaultOwnershipAndRejectsUnscopedRequests() throws Exception {
    lead(rm1, branchA, today(), today().plusDays(5));
    lead(rm2, branchA, today(), today().plusDays(5));
    lead(outside, branchB, today(), today().plusDays(5));
    for (String actor : List.of("head", "hq")) {
      String auth = bearer(actor);
      mvc.perform(get("/api/v1/leads").header("Authorization", auth))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.length()").value(0));
      mvc.perform(get("/api/v1/leads").param("scope", "team").header("Authorization", auth))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.length()").value(2));
    }
    String auth = bearer("sales1");
    mvc.perform(get("/api/v1/leads").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(1));
    mvc.perform(get("/api/v1/leads").param("scope", "team").header("Authorization", auth))
        .andExpect(status().isForbidden());
    mvc.perform(get("/api/v1/leads").param("scope", "all").header("Authorization", auth))
        .andExpect(status().isBadRequest());
  }

  @Test
  void scopedHqCanReassignButCannotTransferOutsideItsUnit() throws Exception {
    UUID id = lead(rm1, branchA, today().plusDays(2), today().plusDays(5));
    String auth = bearer("hq");
    mvc.perform(
            post("/api/v1/leads/" + id + "/reassign")
                .header("Authorization", auth)
                .contentType("application/json")
                .content(json.writeValueAsString(Map.of("targetUserId", outside))))
        .andExpect(status().isForbidden());
    assertEquals(
        rm1,
        dsl.select(LEADS.ASSIGNED_TO_USER_ID)
            .from(LEADS)
            .where(LEADS.ID.eq(id))
            .fetchOne(LEADS.ASSIGNED_TO_USER_ID));
    mvc.perform(
            post("/api/v1/leads/" + id + "/reassign")
                .header("Authorization", auth)
                .contentType("application/json")
                .content(
                    json.writeValueAsString(
                        Map.of("targetUserId", rm2, "reason", "Synthetic transfer"))))
        .andExpect(status().isOk());
    assertEquals(1, dsl.fetchCount(LEAD_EVENTS, LEAD_EVENTS.LEAD_ID.eq(id)));
    mvc.perform(get("/api/v1/leads/" + id).header("Authorization", bearer("sales1")))
        .andExpect(status().isForbidden());
  }

  @Test
  void supervisorWithVacantSubordinateSeatsCanReadAnEmptyTeamList() throws Exception {
    dsl.update(USERS).set(USERS.IS_ACTIVE, false).where(USERS.ID.in(rm1, rm2)).execute();
    mvc.perform(get("/api/v1/leads").param("scope", "team").header("Authorization", bearer("head")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(0));
  }

  @Test
  void overdueDoesNotCloseAndExpiryClosesOnceWithoutGetSideEffects() throws Exception {
    UUID overdue = lead(rm1, branchA, today().minusDays(1), today().plusDays(5)),
        expired = lead(rm1, branchA, today().plusDays(2), today().minusDays(1)),
        inclusive = lead(rm1, branchA, today(), today());
    mvc.perform(get("/api/v1/leads").header("Authorization", bearer("sales1")))
        .andExpect(status().isOk());
    assertEquals(0, dsl.fetchCount(LEAD_EVENTS));
    String auth = bearer("sales1");
    mvc.perform(get("/api/v1/leads/" + overdue).header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.canEdit").value(false));
    mvc.perform(
            multipart("/api/v1/leads/" + overdue + "/follow-up")
                .param("activityType", "CALL")
                .param("activityResult", "HUBUNGI_LAGI_NANTI")
                .header("Authorization", auth))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("melewati tenggat")));
    mvc.perform(
            multipart("/api/v1/leads/" + overdue + "/activities")
                .param("activityType", "CALL")
                .param("activityResult", "HUBUNGI_LAGI_NANTI")
                .header("Authorization", auth))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("melewati tenggat")));
    mvc.perform(get("/api/v1/leads/" + expired).header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.canEdit").value(false));
    mvc.perform(get("/api/v1/leads/" + inclusive).header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.canEdit").value(true));
    assertEquals(
        lookup("statuses", "OPEN"),
        dsl.select(LEADS.CURRENT_STATUS_ID)
            .from(LEADS)
            .where(LEADS.ID.eq(expired))
            .fetchOne(LEADS.CURRENT_STATUS_ID));
    assertEquals(2, leads.closeExpired());
    assertEquals(0, leads.closeExpired());
    assertEquals(
        lookup("statuses", "CLOSED_BY_SYSTEM"),
        dsl.select(LEADS.CURRENT_STATUS_ID)
            .from(LEADS)
            .where(LEADS.ID.eq(overdue))
            .fetchOne(LEADS.CURRENT_STATUS_ID));
    assertEquals(
        lookup("statuses", "OPEN"),
        dsl.select(LEADS.CURRENT_STATUS_ID)
            .from(LEADS)
            .where(LEADS.ID.eq(inclusive))
            .fetchOne(LEADS.CURRENT_STATUS_ID));
    assertEquals(1, dsl.fetchCount(LEAD_EVENTS, LEAD_EVENTS.LEAD_ID.eq(expired)));
    assertEquals(1, dsl.fetchCount(LEAD_EVENTS, LEAD_EVENTS.LEAD_ID.eq(overdue)));
  }

  @Test
  void uploadIsPrivateAndReturnedUrlsWorkWithoutFrontendChanges() throws Exception {
    UUID id = lead(rm1, branchA, today().plusDays(1), today().plusDays(5));
    String auth = bearer("sales1");
    mvc.perform(
            multipart("/api/v1/leads/" + id + "/follow-up")
                .file(photo())
                .param("activityType", "VISIT")
                .param("activityResult", "HUBUNGI_LAGI_NANTI")
                .param("nextActionDate", today().plusDays(1).toString())
                .param("visitLocation", "Synthetic address")
                .param("visitLat", "-6.2")
                .param("visitLng", "106.8")
                .header("Authorization", auth))
        .andExpect(status().isOk());
    var response =
        mvc.perform(get("/api/v1/leads/" + id).header("Authorization", auth))
            .andExpect(status().isOk())
            .andReturn();
    JsonNode activity =
        json.readTree(response.getResponse().getContentAsString()).path("activities").get(0);
    String key = activity.path("photoKeys").get(0).asText(),
        url = activity.path("photoUrls").get(0).asText();
    var http = HttpClient.newHttpClient();
    assertEquals(
        403,
        http.send(
                HttpRequest.newBuilder(
                        URI.create(storageProperties.publicEndpoint() + "/mdirect-test/" + key))
                    .GET()
                    .build(),
                HttpResponse.BodyHandlers.discarding())
            .statusCode());
    var signed =
        http.send(
            HttpRequest.newBuilder(URI.create(url)).GET().build(),
            HttpResponse.BodyHandlers.ofByteArray());
    assertEquals(200, signed.statusCode());
    assertArrayEquals(photo().getBytes(), signed.body());
    assertEquals(
        "photo.png",
        storage
            .statObject(StatObjectArgs.builder().bucket("mdirect-test").object(key).build())
            .userMetadata()
            .get("original-filename"));
    assertEquals(1, dsl.fetchCount(ACTIVITIES));
    assertEquals(1, dsl.fetchCount(LEAD_ACTIVITIES));
    assertEquals(0, dsl.fetchCount(LEAD_EVENTS));
  }

  @Test
  void failedActivityRollsBackAndCompensatesUploadedObjects() throws Exception {
    UUID id = lead(rm1, branchA, today(), today().plusDays(5));
    jdbc.execute(
        "CREATE FUNCTION integration_reject_activity() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN"
            + " RAISE EXCEPTION 'Synthetic failure'; END $$");
    jdbc.execute(
        "CREATE TRIGGER integration_reject_activity BEFORE INSERT ON lead_activities FOR EACH ROW"
            + " EXECUTE FUNCTION integration_reject_activity()");
    try {
      var failure =
          assertThrows(
              RuntimeException.class,
              () -> activities.submit(rm1, id, followUp(), List.of(photo())));
      assertTrue(
          failure instanceof DataAccessException
              || failure instanceof org.jooq.exception.DataAccessException);
    } finally {
      jdbc.execute("DROP TRIGGER integration_reject_activity ON lead_activities");
      jdbc.execute("DROP FUNCTION integration_reject_activity()");
    }
    assertEquals(0, objectCount());
    assertEquals(0, dsl.fetchCount(ACTIVITIES));
    assertEquals(0, dsl.fetchCount(LEAD_ACTIVITIES));
    assertEquals(
        lookup("statuses", "OPEN"),
        dsl.select(LEADS.CURRENT_STATUS_ID)
            .from(LEADS)
            .where(LEADS.ID.eq(id))
            .fetchOne(LEADS.CURRENT_STATUS_ID));
  }

  @Test
  void secondaryAssignmentAllowsMonitoringButNotUnrelatedApprovalOrTransfer() throws Exception {
    UUID secondary = position(branchA, headPosition, "SECONDARY");
    dsl.insertInto(USER_ASSIGNMENTS)
        .set(USER_ASSIGNMENTS.USER_ID, outside)
        .set(USER_ASSIGNMENTS.POSITION_ID, secondary)
        .set(USER_ASSIGNMENTS.IS_PRIMARY, false)
        .set(USER_ASSIGNMENTS.VALID_FROM, OffsetDateTime.now().minusDays(1))
        .execute();
    UUID request =
        leaves
            .submit(
                outside,
                new LeaveRequest("ANNUAL_LEAVE", today(), today(), "Synthetic leave"),
                List.of())
            .leaveRequestId();
    var monitored =
        leaves.approvals(head).stream()
            .filter(r -> r.leaveRequestId().equals(request))
            .findFirst()
            .orElseThrow();
    assertFalse(monitored.canApprove());
    assertEquals(
        HttpStatus.FORBIDDEN,
        assertThrows(
                BusinessException.class,
                () -> leaves.decide(head, request, new LeaveDecisionRequest("APPROVED")))
            .status());
    UUID id = lead(rm1, branchA, today(), today().plusDays(5));
    mvc.perform(
            post("/api/v1/leads/" + id + "/reassign")
                .header("Authorization", bearer("head"))
                .contentType("application/json")
                .content(json.writeValueAsString(Map.of("targetUserId", outside))))
        .andExpect(status().isForbidden());
  }

  @Test
  void invalidRequestsAreRejectedBeforeAnyActivityOrMediaWrite() throws Exception {
    UUID id = lead(rm1, branchA, today(), today().plusDays(5));
    String auth = bearer("sales1");
    mvc.perform(
            post("/api/v1/leads")
                .header("Authorization", auth)
                .contentType("application/json")
                .content("{}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").isString());
    mvc.perform(
            multipart("/api/v1/leads/" + id + "/follow-up")
                .file(photo())
                .param("activityType", "VISIT")
                .param("activityResult", "HUBUNGI_LAGI_NANTI")
                .header("Authorization", auth))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").isString());
    assertEquals(0, dsl.fetchCount(ACTIVITIES));
    assertEquals(0, objectCount());
  }

  private UUID pendingLeave() {
    return leaves
        .submit(
            rm1, new LeaveRequest("ANNUAL_LEAVE", today(), today(), "Synthetic leave"), List.of())
        .leaveRequestId();
  }

  @Test
  void approvalUsesCurrentOccupantOfStoredSeatAndDeniesHqAndSelf() throws Exception {
    UUID id = pendingLeave();
    assertEquals(
        HttpStatus.FORBIDDEN,
        assertThrows(
                BusinessException.class,
                () -> leaves.decide(hq, id, new LeaveDecisionRequest("APPROVED")))
            .status());
    assertEquals(
        HttpStatus.FORBIDDEN,
        assertThrows(
                BusinessException.class,
                () -> leaves.decide(rm1, id, new LeaveDecisionRequest("APPROVED")))
            .status());
    UUID replacement = user("replacement", passwords.encode(PASSWORD));
    dsl.update(USER_ASSIGNMENTS)
        .set(USER_ASSIGNMENTS.VALID_UNTIL, OffsetDateTime.now())
        .where(USER_ASSIGNMENTS.ID.eq(headAssignment))
        .execute();
    assign(replacement, headPosition, OffsetDateTime.now());
    assertEquals(
        HttpStatus.FORBIDDEN,
        assertThrows(
                BusinessException.class,
                () -> leaves.decide(head, id, new LeaveDecisionRequest("APPROVED")))
            .status());
    leaves.decide(replacement, id, new LeaveDecisionRequest("APPROVED"));
    assertEquals(1, dsl.fetchCount(ATTENDANCE, ATTENDANCE.USER_ID.eq(rm1)));
    assertEquals(
        HttpStatus.CONFLICT,
        assertThrows(
                BusinessException.class,
                () -> leaves.decide(replacement, id, new LeaveDecisionRequest("REJECTED")))
            .status());
  }

  @Test
  void vacantApprovalSeatKeepsRequestPending() {
    UUID id = pendingLeave();
    dsl.update(USER_ASSIGNMENTS)
        .set(USER_ASSIGNMENTS.VALID_UNTIL, OffsetDateTime.now())
        .where(USER_ASSIGNMENTS.ID.eq(headAssignment))
        .execute();
    assertEquals(
        HttpStatus.FORBIDDEN,
        assertThrows(
                BusinessException.class,
                () -> leaves.decide(regional, id, new LeaveDecisionRequest("APPROVED")))
            .status());
    assertEquals(
        lookup("leave_statuses", "PENDING"),
        dsl.select(LEAVE_REQUESTS.STATUS_ID)
            .from(LEAVE_REQUESTS)
            .where(LEAVE_REQUESTS.ID.eq(id))
            .fetchOne(LEAVE_REQUESTS.STATUS_ID));
  }

  @Test
  void approvalAndJdbcAttendanceWriteShareOneTransaction() {
    UUID id = pendingLeave();
    jdbc.execute(
        "CREATE FUNCTION integration_reject_attendance() RETURNS trigger LANGUAGE plpgsql AS $$"
            + " BEGIN RAISE EXCEPTION 'Synthetic failure'; END $$");
    jdbc.execute(
        "CREATE TRIGGER integration_reject_attendance BEFORE INSERT ON attendance FOR EACH ROW"
            + " EXECUTE FUNCTION integration_reject_attendance()");
    try {
      assertThrows(
          DataAccessException.class,
          () -> leaves.decide(head, id, new LeaveDecisionRequest("APPROVED")));
    } finally {
      jdbc.execute("DROP TRIGGER integration_reject_attendance ON attendance");
      jdbc.execute("DROP FUNCTION integration_reject_attendance()");
    }
    assertEquals(
        lookup("leave_statuses", "PENDING"),
        dsl.select(LEAVE_REQUESTS.STATUS_ID)
            .from(LEAVE_REQUESTS)
            .where(LEAVE_REQUESTS.ID.eq(id))
            .fetchOne(LEAVE_REQUESTS.STATUS_ID));
    assertNull(
        dsl.select(LEAVE_REQUESTS.DECIDED_AT)
            .from(LEAVE_REQUESTS)
            .where(LEAVE_REQUESTS.ID.eq(id))
            .fetchOne(LEAVE_REQUESTS.DECIDED_AT));
    assertEquals(0, dsl.fetchCount(ATTENDANCE));
  }

  @Test
  void concurrentDecisionsHaveOneWinner() throws Exception {
    UUID id = pendingLeave();
    try (var pool = Executors.newFixedThreadPool(2)) {
      Callable<Boolean> action =
          () -> {
            try {
              leaves.decide(head, id, new LeaveDecisionRequest("APPROVED"));
              return true;
            } catch (BusinessException e) {
              assertEquals(HttpStatus.CONFLICT, e.status());
              return false;
            }
          };
      var results = pool.invokeAll(List.of(action, action));
      assertEquals(
          1,
          results.stream()
              .filter(
                  f -> {
                    try {
                      return f.get();
                    } catch (Exception e) {
                      throw new RuntimeException(e);
                    }
                  })
              .count());
    }
    assertEquals(1, dsl.fetchCount(ATTENDANCE));
  }

  private String adminToken() throws Exception {
    dsl.insertInto(USER_ROLES).set(USER_ROLES.USER_ID, hq)
        .set(USER_ROLES.ROLE_ID, lookup("roles", "ADMIN")).onConflictDoNothing().execute();
    return bearer("hq");
  }

  private JsonNode adminCall(String auth, String method, String path, Object body, int expected) throws Exception {
    var request = org.springframework.test.web.servlet.request.MockMvcRequestBuilders
        .request(org.springframework.http.HttpMethod.valueOf(method), "/api/v1" + path)
        .header("Authorization", auth);
    if (body != null) request.contentType("application/json").content(json.writeValueAsString(body));
    var result = mvc.perform(request).andExpect(status().is(expected)).andReturn().getResponse().getContentAsString();
    return result.isBlank() ? json.nullNode() : json.readTree(result);
  }

  private UUID recordId(JsonNode value) { return UUID.fromString(value.path("id").asText()); }

  @Test
  void adminCrudIsSeparateFromMonitoringAndMasterCodesRemainStable() throws Exception {
    String monitor = bearer("hq");
    adminCall(monitor, "GET", "/admin/users", null, 403);
    adminCall(bearer("head"), "GET", "/admin/organization-units", null, 403);
    String auth = adminToken();
    for (String module : List.of("users", "organization-units", "positions", "assignments", "customers",
        "targets", "content", "content-rules", "leads", "activities", "attendance", "leaves",
        "lead-comments", "sessions", "lead-events"))
      adminCall(auth, "GET", "/admin/" + module, null, 200);
    for (var resource : com.muamalat.mdirect.model.master.ManagedMaster.values())
      adminCall(auth, "GET", "/admin/master/" + resource.path, null, 200);
    adminCall(auth, "GET", "/admin/users?limit=201", null, 400);
    adminCall(auth, "GET", "/admin/master/not-a-table", null, 404);
    var product = Map.of("code", "TEST-PRODUCT", "name", "Synthetic product", "isActive", true);
    UUID id = recordId(adminCall(auth, "POST", "/admin/master/products", product, 201));
    adminCall(auth, "POST", "/admin/master/products", product, 409);
    adminCall(auth, "GET", "/admin/master/products/" + id, null, 200);
    adminCall(auth, "PUT", "/admin/master/products/" + id,
        Map.of("code", "CHANGED", "name", "Changed", "isActive", true), 409);
    adminCall(auth, "PUT", "/admin/master/products/" + id,
        Map.of("code", "TEST-PRODUCT", "name", "Changed", "isActive", false), 200);
    adminCall(auth, "DELETE", "/admin/master/products/" + id, null, 204);
    adminCall(auth, "GET", "/admin/master/products/" + id, null, 404);
    adminCall(auth, "DELETE", "/admin/master/roles/" + lookup("roles", "ADMIN"), null, 409);
    adminCall(auth, "PUT", "/admin/master/statuses/" + lookup("statuses", "OPEN"),
        Map.of("code", "OPEN", "name", "Open", "isActive", false, "statusClassId", lookup("status_classes", "OPEN")), 409);
  }

  @Test
  void userCrudHashesPasswordsManagesLinksAndRevokesSessions() throws Exception {
    String auth = adminToken();
    var target = adminCall(auth, "POST", "/admin/targets",
        Map.of("name", "Synthetic target", "targetValue", 30, "description", "Test", "isActive", true), 201);
    var user = new LinkedHashMap<String, Object>();
    user.put("username", "created-user"); user.put("salesAccount", "CREATED-USER");
    user.put("fullName", "Synthetic new user"); user.put("password", "synthetic-long-password");
    user.put("isActive", true); user.put("roleIds", List.of());
    user.put("monitoringUnitIds", List.of(branchA)); user.put("targetIds", List.of(recordId(target)));
    var created = adminCall(auth, "POST", "/admin/users", user, 201);
    UUID id = recordId(created);
    assertFalse(created.toString().contains("password"));
    String stored = dsl.select(USERS.PASSWORD_HASH).from(USERS).where(USERS.ID.eq(id)).fetchOne(USERS.PASSWORD_HASH);
    assertTrue(passwords.matches("synthetic-long-password", stored));
    var login = adminCall(auth, "POST", "/auth/login",
        Map.of("nik", "created-user", "password", "synthetic-long-password"), 200);
    String session = "Bearer " + login.path("token").asText();
    assertFalse(adminCall(auth, "GET", "/admin/sessions", null, 200).toString().contains("sessionTokenHash"));
    user.put("password", "synthetic-new-password");
    adminCall(auth, "PUT", "/admin/users/" + id, user, 200);
    adminCall(session, "GET", "/auth/me", null, 401);
    adminCall(auth, "DELETE", "/admin/users/" + id, null, 409);
    assertEquals(1, dsl.fetchCount(USER_MONITORING_SCOPES, USER_MONITORING_SCOPES.USER_ID.eq(id)));
    var self = new LinkedHashMap<>(user);
    self.put("username", "hq"); self.put("salesAccount", "HQ"); self.put("isActive", false);
    adminCall(auth, "PUT", "/admin/users/" + hq, self, 409);
    UUID unused = recordId(adminCall(auth, "POST", "/admin/users",
        Map.of("username", "unused", "salesAccount", "UNUSED", "fullName", "Unused",
            "password", "synthetic-long-password", "isActive", true, "roleIds", List.of(),
            "monitoringUnitIds", List.of(), "targetIds", List.of()), 201));
    adminCall(auth, "DELETE", "/admin/users/" + unused, null, 204);
    adminCall(auth, "DELETE", "/admin/targets/" + recordId(target), null, 204);
    assertEquals(0, dsl.fetchCount(USER_TARGETS));
  }

  @Test
  void organizationCrudRejectsCyclesAndOverlappingAssignments() throws Exception {
    String auth = adminToken();
    UUID unit = recordId(adminCall(auth, "POST", "/admin/organization-units",
        Map.of("parentUnitId", branchA, "code", "TEST-UNIT", "name", "Test unit", "address", "Synthetic address",
            "region", "Test region", "isActive", true), 201));
    adminCall(auth, "PUT", "/admin/organization-units/" + branchA,
        Map.of("parentUnitId", unit, "code", "BR-A", "name", "Branch A", "isActive", true), 409);
    UUID position = recordId(adminCall(auth, "POST", "/admin/positions",
        Map.of("organizationUnitId", unit, "reportsToPositionId", headPosition,
            "code", "TEST-POS", "name", "Test seat", "isActive", true), 201));
    var assignment = new LinkedHashMap<String, Object>();
    assignment.put("userId", rm1); assignment.put("positionId", position);
    assignment.put("isPrimary", false); assignment.put("validFrom", OffsetDateTime.now().minusMinutes(1));
    UUID id = recordId(adminCall(auth, "POST", "/admin/assignments", assignment, 201));
    var overlapping = new LinkedHashMap<>(assignment); overlapping.put("userId", rm2);
    adminCall(auth, "POST", "/admin/assignments", overlapping, 409);
    assignment.put("validUntil", OffsetDateTime.now().plusDays(1));
    adminCall(auth, "PUT", "/admin/assignments/" + id, assignment, 200);
    adminCall(auth, "DELETE", "/admin/positions/" + position, null, 409);
    adminCall(auth, "DELETE", "/admin/assignments/" + id, null, 204);
    adminCall(auth, "DELETE", "/admin/positions/" + position, null, 204);
    adminCall(auth, "DELETE", "/admin/organization-units/" + unit, null, 204);
  }

  @Test
  void customerAndLeadCrudProtectMembershipAndPipelineHistory() throws Exception {
    String auth = adminToken();
    UUID segment = lookup("segments", "LEADS_HO");
    var customer = new LinkedHashMap<String, Object>();
    customer.put("referenceNo", "SYNTHETIC-CRUD"); customer.put("name", "Synthetic customer");
    customer.put("customerCategoryId", lookup("customer_categories", "INDIVIDU"));
    customer.put("segmentIds", List.of(segment));
    UUID client = recordId(adminCall(auth, "POST", "/admin/customers", customer, 201));
    var lead = Map.of("customerId", client, "segmentId", segment, "productId", lookup("products", "TAB_HIJRAH"),
        "leadTypeId", lookup("lead_types", "CAMPAIGN"), "assignedToUserId", rm1,
        "amount", 200, "currencyCode", "IDR", "dueDate", today().plusDays(1), "expiredDate", today().plusDays(5));
    UUID id = recordId(adminCall(auth, "POST", "/admin/leads", lead, 201));
    adminCall(auth, "PUT", "/admin/leads/" + id, lead, 200);
    assertEquals(2, dsl.fetchCount(LEAD_EVENTS, LEAD_EVENTS.LEAD_ID.eq(id)));
    customer.put("segmentIds", List.of());
    adminCall(auth, "PUT", "/admin/customers/" + client, customer, 409);
    assertEquals(1, dsl.fetchCount(CUSTOMER_SEGMENTS, CUSTOMER_SEGMENTS.CUSTOMER_ID.eq(client)));
    adminCall(auth, "DELETE", "/admin/customers/" + client, null, 409);
    adminCall(auth, "DELETE", "/admin/leads/" + id, null, 409);
    UUID fresh = recordId(adminCall(auth, "POST", "/admin/leads", lead, 201));
    adminCall(auth, "DELETE", "/admin/leads/" + fresh, null, 204);
    UUID comment = recordId(adminCall(auth, "POST", "/admin/lead-comments", Map.of("leadId", id, "body", "Test comment"), 201));
    adminCall(auth, "PUT", "/admin/lead-comments/" + comment, Map.of("leadId", id, "body", "Edited comment"), 200);
    adminCall(auth, "DELETE", "/admin/lead-comments/" + comment, null, 204);
  }

  @Test
  void administrativeLeaveKeepsApprovalAtTheDirectSupervisorAndAttendanceConsistent() throws Exception {
    String auth = adminToken();
    var request = Map.of("applicantUserId", rm1, "leaveTypeId", lookup("leave_types", "ANNUAL_LEAVE"),
        "startDate", today().plusDays(3), "endDate", today().plusDays(4), "reason", "Synthetic leave",
        "attachmentKeys", List.of("leaves/synthetic.pdf"));
    UUID id = recordId(adminCall(auth, "POST", "/admin/leaves", request, 201));
    adminCall(auth, "PUT", "/admin/leaves/" + id, request, 200);
    adminCall(auth, "POST", "/leaves/" + id + "/decision", Map.of("decision", "APPROVED"), 403);
    adminCall(bearer("head"), "POST", "/leaves/" + id + "/decision", Map.of("decision", "APPROVED"), 200);
    adminCall(auth, "PUT", "/admin/leaves/" + id, request, 409);
    adminCall(auth, "DELETE", "/admin/leaves/" + id, null, 409);
    UUID generated = dsl.select(ATTENDANCE.ID).from(ATTENDANCE).where(ATTENDANCE.LEAVE_REQUEST_ID.eq(id))
        .orderBy(ATTENDANCE.ID).limit(1).fetchOne(ATTENDANCE.ID);
    adminCall(auth, "DELETE", "/admin/attendance/" + generated, null, 409);
    UUID pending = recordId(adminCall(auth, "POST", "/admin/leaves", request, 201));
    adminCall(auth, "DELETE", "/admin/leaves/" + pending, null, 204);
    var attendance = Map.of("userId", rm2, "businessDate", today().plusDays(5), "workModeId", lookup("work_modes", "WFH"));
    UUID att = recordId(adminCall(auth, "POST", "/admin/attendance", attendance, 201));
    adminCall(auth, "POST", "/admin/attendance", attendance, 409);
    adminCall(auth, "PUT", "/admin/attendance/" + att, attendance, 200);
    adminCall(auth, "DELETE", "/admin/attendance/" + att, null, 204);
  }

  @Test
  void multiLeadActivityCrudIsAtomicAndRestoresCurrentStatusesWhenDeletingLatest() throws Exception {
    String auth = adminToken();
    UUID first = lead(rm1, branchA, today(), today().plusDays(5));
    UUID second = lead(rm2, branchA, today(), today().plusDays(5));
    UUID pending = lookup("statuses", "PENDING"), open = lookup("statuses", "OPEN");
    var activity = new LinkedHashMap<String, Object>();
    activity.put("activityTypeId", lookup("activity_types", "CALL")); activity.put("performedBy", rm1);
    activity.put("occurredAt", OffsetDateTime.now().minusMinutes(1)); activity.put("description", "Synthetic call");
    activity.put("photoKeys", List.of("activities/synthetic.png"));
    activity.put("results", List.of(Map.of("leadId", first, "statusId", pending), Map.of("leadId", second, "statusId", open)));
    UUID id = recordId(adminCall(auth, "POST", "/admin/activities", activity, 201));
    assertEquals(2, dsl.fetchCount(LEAD_ACTIVITIES, LEAD_ACTIVITIES.ACTIVITY_ID.eq(id)));
    assertEquals(pending, leads.state(first, false).statusId());
    activity.put("results", List.of(Map.of("leadId", first, "statusId", open), Map.of("leadId", second, "statusId", pending)));
    adminCall(auth, "PUT", "/admin/activities/" + id, activity, 200);
    assertEquals(pending, leads.state(second, false).statusId());
    var invalid = new LinkedHashMap<>(activity);
    invalid.put("occurredAt", OffsetDateTime.now());
    invalid.put("results", List.of(Map.of("leadId", first, "statusId", pending), Map.of("leadId", second, "statusId", UUID.randomUUID())));
    adminCall(auth, "POST", "/admin/activities", invalid, 400);
    assertEquals(1, dsl.fetchCount(ACTIVITIES));
    assertEquals(open, leads.state(first, false).statusId());
    adminCall(auth, "DELETE", "/admin/activities/" + id, null, 204);
    assertEquals(0, dsl.fetchCount(ACTIVITIES));
    assertEquals(open, leads.state(first, false).statusId());
    assertEquals(open, leads.state(second, false).statusId());
  }

  @Test
  void contentCrudSegmentsDeliveryAndPreservesReadTrackingOnRedistribution() throws Exception {
    String auth = adminToken();
    UUID type = lookup("content_types", "NEWS");
    var content = Map.of("contentTypeId", type, "title", "Synthetic announcement", "body", "Test body",
        "mediaKeys", List.of("content/synthetic.pdf"), "publishedAt", OffsetDateTime.now().minusDays(1),
        "isFeatured", false, "isActive", true);
    UUID id = recordId(adminCall(auth, "POST", "/admin/content", content, 201));
    UUID rule = recordId(adminCall(auth, "POST", "/admin/content-rules",
        Map.of("contentItemId", id, "userId", rm1, "includeDescendants", false), 201));
    assertEquals(1, adminCall(auth, "POST", "/admin/content/" + id + "/distribute", null, 200).path("newDeliveries").asInt());
    String sales = bearer("sales1");
    assertEquals(1, adminCall(sales, "GET", "/content", null, 200).size());
    adminCall(bearer("outside"), "POST", "/content/" + id + "/read", null, 404);
    adminCall(sales, "POST", "/content/" + id + "/read", null, 204);
    assertEquals(0, adminCall(auth, "POST", "/admin/content/" + id + "/distribute", null, 200).path("newDeliveries").asInt());
    assertTrue(adminCall(auth, "GET", "/admin/content/" + id + "/deliveries", null, 200).get(0).path("data").path("isRead").asBoolean());
    adminCall(auth, "PUT", "/admin/content/" + id, content, 200);
    adminCall(auth, "DELETE", "/admin/content/" + id, null, 409);
    adminCall(auth, "DELETE", "/admin/content-rules/" + rule, null, 204);
    UUID draft = recordId(adminCall(auth, "POST", "/admin/content", content, 201));
    adminCall(auth, "DELETE", "/admin/content/" + draft, null, 204);
  }

  @Test
  void dashboardTeamVisitsAttendanceAndXlsxRemainCompatible() throws Exception {
    UUID id = lead(rm1, branchA, today(), today().plusDays(5));
    activities.submit(rm1, id, followUp(), List.of());
    String auth = bearer("head");
    mvc.perform(get("/api/v1/team").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.members.length()").value(2));
    mvc.perform(get("/api/v1/team/rms").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(2));
    mvc.perform(get("/api/v1/team/" + rm1 + "/leads").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.leads.length()").value(1));
    mvc.perform(get("/api/v1/team/visits").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(1));
    mvc.perform(get("/api/v1/dashboard/summary").header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.dailySummary.followUpActivities").value(1));
    String sales = bearer("sales1");
    mvc.perform(
            post("/api/v1/attendance/check-in")
                .header("Authorization", sales)
                .contentType("application/json")
                .content("{\"workMode\":\"WFH\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.workModeCode").value("WFH"));
    mvc.perform(
            post("/api/v1/attendance/check-in")
                .header("Authorization", sales)
                .contentType("application/json")
                .content("{\"workMode\":\"WFO\"}"))
        .andExpect(status().isConflict())
        .andExpect(
            jsonPath("$.message")
                .value("Status kehadiran hari ini sudah terkunci dan tidak dapat diubah lagi."));
    mvc.perform(
            post("/api/v1/attendance/check-in")
                .header("Authorization", sales)
                .contentType("application/json")
                .content("{\"workMode\":\"CUTI\"}"))
        .andExpect(status().isConflict())
        .andExpect(
            jsonPath("$.message")
                .value("Status kehadiran hari ini sudah terkunci dan tidak dapat diubah lagi."));
    mvc.perform(get("/api/v1/attendance/today").header("Authorization", sales))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.workModeCode").value("WFH"));
    var preview =
        mvc.perform(
                get("/api/v1/reports/preview")
                    .param("scope", "team")
                    .param("page", "0")
                    .param("size", "25")
                    .header("Authorization", auth))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalRows").value(1))
            .andExpect(jsonPath("$.totalAmount").value(100.25))
            .andExpect(jsonPath("$.page").value(0))
            .andExpect(jsonPath("$.size").value(25))
            .andExpect(jsonPath("$.totalPages").value(1))
            .andExpect(jsonPath("$.items.length()").value(1))
            .andExpect(jsonPath("$.items[0].salesAccount").value("SALES1"))
            .andExpect(jsonPath("$.items[0].upline").value("HEAD"))
            .andExpect(jsonPath("$.items[0].clientName").value("Synthetic Customer"))
            .andExpect(jsonPath("$.items[0].leadsType").value("Own Lead"))
            .andExpect(jsonPath("$.items[0].status").value("Pending"))
            .andReturn()
            .getResponse()
            .getContentAsString();
    var previewRow = json.readTree(preview).path("items").get(0);
    mvc.perform(
            get("/api/v1/reports/preview")
                .param("scope", "team")
                .param("leadsType", "OWN_LEAD")
                .header("Authorization", auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalRows").value(1));
    mvc.perform(
            get("/api/v1/reports/preview")
                .param("scope", "team")
                .header("Authorization", sales))
        .andExpect(status().isForbidden());
    mvc.perform(
            get("/api/v1/reports/export")
                .param("scope", "team")
                .header("Authorization", sales))
        .andExpect(status().isForbidden());
    var export =
        mvc.perform(
                get("/api/v1/reports/export").param("scope", "team").header("Authorization", auth))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsByteArray();
    try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(export))) {
      var sheet = workbook.getSheetAt(0);
      assertEquals("MyReport", sheet.getSheetName());
      assertEquals(17, sheet.getRow(0).getLastCellNum());
      assertEquals(1, sheet.getLastRowNum());
      assertEquals(
          previewRow.path("referenceNo").asText(),
          sheet.getRow(1).getCell(3).getStringCellValue());
      assertEquals(
          previewRow.path("clientName").asText(),
          sheet.getRow(1).getCell(4).getStringCellValue());
      assertEquals(
          previewRow.path("amount").asDouble(),
          sheet.getRow(1).getCell(13).getNumericCellValue(),
          0.001);
    }
  }
}
