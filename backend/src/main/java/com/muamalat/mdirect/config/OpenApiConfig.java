package com.muamalat.mdirect.config;

import io.swagger.v3.oas.models.*;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.*;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.security.*;
import java.util.*;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.*;

@Configuration
public class OpenApiConfig {
  @Bean
  OpenAPI openApi() {
    return new OpenAPI()
        .info(
            new Info()
                .title("M-Direct API")
                .version("v1")
                .description(
                    "Login melalui /api/v1/auth/login, salin token respons, lalu gunakan Authorize."
                        + " Monitoring tidak otomatis memberikan hak approval. Foto maksimal 6"
                        + " MB/file dan request multipart maksimal 12 MB."))
        .components(
            new Components()
                .addSecuritySchemes(
                    "bearerAuth",
                    new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP)
                        .scheme("bearer")
                        .bearerFormat("JWT")));
  }

  @Bean
  OpenApiCustomizer apiContract() {
    return api -> {
      // Register together with its references so springdoc retains the shared error schema.
      api.getComponents()
          .addSchemas("ApiError", new ObjectSchema().addProperty("message", new StringSchema()));
      api.getPaths()
            .forEach(
                (path, item) ->
                    item.readOperationsMap()
                        .forEach(
                            (method, operation) -> {
                              boolean publicEndpoint =
                                  path.equals("/api/v1/auth/login")
                                      || path.equals("/api/v1/health");
                              operation.setSecurity(
                                  publicEndpoint
                                      ? List.of()
                                      : List.of(new SecurityRequirement().addList("bearerAuth")));
                              addError(operation, "400", "Input atau data master tidak valid.");
                              if (!path.equals("/api/v1/health"))
                                addError(
                                    operation, "401", "Kredensial atau session login tidak valid.");
                              if (!publicEndpoint)
                                addError(
                                    operation,
                                    "403",
                                    "Tidak memiliki hak atas data atau aksi ini.");
                              if (path.contains("{"))
                                addError(operation, "404", "Data tidak ditemukan.");
                              if (method != PathItem.HttpMethod.GET)
                                addError(
                                    operation,
                                    "409",
                                    "Data berubah atau bertentangan dengan aturan bisnis.");
                              addError(operation, "500", "Operasi database tidak dapat diproses.");
                              if (path.contains("follow-up")
                                  || path.contains("leaves")
                                  || path.contains("/leads/{")
                                  || path.contains("visits")) {
                                addError(operation, "503", "Object storage tidak dapat diakses.");
                              }
                              if (method == PathItem.HttpMethod.POST
                                  && (path.endsWith("/follow-up") || path.equals("/api/v1/leaves")))
                                addError(operation, "413", "Media melebihi batas upload.");
                            }));
    };
  }

  private static void addError(Operation operation, String code, String description) {
    operation
        .getResponses()
        .addApiResponse(
            code,
            new ApiResponse()
                .description(description)
                .content(
                    new Content()
                        .addMediaType(
                            "application/json",
                            new MediaType()
                                .schema(new Schema<>().$ref("#/components/schemas/ApiError")))));
  }
}
