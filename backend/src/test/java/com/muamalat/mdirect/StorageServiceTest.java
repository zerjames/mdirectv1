package com.muamalat.mdirect;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.muamalat.mdirect.config.StorageProperties;
import com.muamalat.mdirect.exception.*;
import com.muamalat.mdirect.service.storage.StorageService;
import io.minio.*;
import java.io.IOException;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class StorageServiceTest {
  private StorageService service(MinioClient client) {
    return new StorageService(
        client,
        mock(MinioClient.class),
        new StorageProperties(
            "http://storage:9000",
            "http://localhost:9010",
            "test-access",
            "test-secret",
            "test-bucket",
            Duration.ofMinutes(15),
            6));
  }

  private MockMultipartFile file(String name, byte[] bytes) {
    return new MockMultipartFile("photos", name, "image/png", bytes);
  }

  @Test
  void oversizedUploadIsRejectedBeforeStorageChanges() {
    var client = mock(MinioClient.class);
    assertThrows(
        BusinessException.class,
        () ->
            service(client)
                .upload(List.of(file("oversized.png", new byte[7])), "activities", true));
    verifyNoInteractions(client);
  }

  @Test
  void aFailedBatchCompensatesPreviouslyUploadedAndAttemptedKeys() throws Exception {
    var client = mock(MinioClient.class);
    when(client.putObject(any(PutObjectArgs.class)))
        .thenReturn(null)
        .thenThrow(new IOException("synthetic upload failure"));
    assertThrows(
        StorageException.class,
        () ->
            service(client)
                .upload(
                    List.of(file("one.png", new byte[] {1}), file("two.png", new byte[] {2})),
                    "activities",
                    true));
    verify(client, times(2)).removeObject(any(RemoveObjectArgs.class));
  }

  @Test
  void failedCleanupDoesNotHideOriginalUploadError() throws Exception {
    var client = mock(MinioClient.class);
    when(client.putObject(any(PutObjectArgs.class)))
        .thenThrow(new IOException("synthetic upload failure"));
    doThrow(new IOException("synthetic cleanup failure"))
        .when(client)
        .removeObject(any(RemoveObjectArgs.class));
    var failure =
        assertThrows(
            StorageException.class,
            () ->
                service(client)
                    .upload(List.of(file("one.png", new byte[] {1})), "activities", true));
    assertEquals("synthetic upload failure", failure.getCause().getMessage());
  }
}
