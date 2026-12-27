package com.muamalat.mdirect.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("app.storage")
public record StorageProperties(
    String endpoint,
    String publicEndpoint,
    String accessKey,
    String secretKey,
    String bucket,
    Duration presignedUrlTtl,
    long maxFileSize) {
  @Override
  public String toString() {
    return "StorageProperties[bucket=" + bucket + ", endpoint=" + endpoint + "]";
  }
}
