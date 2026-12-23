package com.muamalat.mdirect.config;

import io.minio.MinioClient;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.*;

@Configuration
@EnableConfigurationProperties(StorageProperties.class)
public class StorageConfig {
  @Bean("storageClient")
  public MinioClient storageClient(StorageProperties p) {
    return client(p.endpoint(), p);
  }

  @Bean("publicStorageClient")
  public MinioClient publicStorageClient(StorageProperties p) {
    return client(p.publicEndpoint(), p);
  }

  private MinioClient client(String endpoint, StorageProperties p) {
    return MinioClient.builder()
        .endpoint(endpoint)
        .credentials(p.accessKey(), p.secretKey())
        .region("us-east-1")
        .build();
  }
}
