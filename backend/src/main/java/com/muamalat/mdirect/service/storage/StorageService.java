package com.muamalat.mdirect.service.storage;

import com.muamalat.mdirect.config.StorageProperties;
import com.muamalat.mdirect.exception.*;
import io.minio.*;
import io.minio.http.Method;
import java.io.InputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.slf4j.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class StorageService {
  private static final Logger log = LoggerFactory.getLogger(StorageService.class);
  private final MinioClient storage;
  private final MinioClient publicStorage;
  private final StorageProperties properties;

  public StorageService(
      @Qualifier("storageClient") MinioClient storage,
      @Qualifier("publicStorageClient") MinioClient publicStorage,
      StorageProperties properties) {
    this.storage = storage;
    this.publicStorage = publicStorage;
    this.properties = properties;
  }

  public List<String> upload(List<MultipartFile> files, String prefix, boolean imagesOnly) {
    var keys = new ArrayList<String>();
    for (var file : files) {
      if (file.isEmpty() || file.getSize() > properties.maxFileSize())
        throw BusinessException.badRequest("Ukuran file tidak valid atau melebihi batas upload.");
      String type = file.getContentType();
      if (imagesOnly
          && (type == null || !type.startsWith("image/") || type.equalsIgnoreCase("image/svg+xml")))
        throw BusinessException.badRequest("Foto harus berupa file gambar yang didukung.");
    }
    try {
      for (var file : files) {
        String original =
            Objects.requireNonNullElse(file.getOriginalFilename(), "file").replace('\\', '/');
        original = original.substring(original.lastIndexOf('/') + 1);
        String ext = "";
        int dot = original.lastIndexOf('.');
        if (dot >= 0 && original.substring(dot + 1).matches("[A-Za-z0-9]{1,10}"))
          ext = original.substring(dot).toLowerCase(Locale.ROOT);
        String key = prefix + "/" + UUID.randomUUID() + ext;
        keys.add(key);
        try (InputStream input = file.getInputStream()) {
          storage.putObject(
              PutObjectArgs.builder().bucket(properties.bucket()).object(key).stream(
                      input, file.getSize(), -1)
                  .contentType(
                      Objects.requireNonNullElse(file.getContentType(), "application/octet-stream"))
                  .userMetadata(
                      Map.of(
                          "original-filename", URLEncoder.encode(original, StandardCharsets.UTF_8)))
                  .build());
        }
      }
      return List.copyOf(keys);
    } catch (Exception e) {
      cleanup(keys);
      throw new StorageException(e);
    }
  }

  public List<String> urls(List<String> keys) {
    return keys.stream().map(this::url).toList();
  }

  public String url(String key) {
    if (key == null || key.isBlank()) return null;
    try {
      return publicStorage.getPresignedObjectUrl(
          GetPresignedObjectUrlArgs.builder()
              .bucket(properties.bucket())
              .object(key)
              .method(Method.GET)
              .expiry(
                  Math.toIntExact(
                      Math.max(1, Math.min(604800, properties.presignedUrlTtl().toSeconds()))))
              .build());
    } catch (Exception e) {
      throw new StorageException(e);
    }
  }

  public void cleanup(List<String> keys) {
    for (String key : keys) {
      try {
        storage.removeObject(
            RemoveObjectArgs.builder().bucket(properties.bucket()).object(key).build());
      } catch (Exception e) {
        log.error(
            "Could not compensate an uploaded object; cleanup required for key {} ({})",
            key,
            e.getClass().getSimpleName());
      }
    }
  }

  public static String fileName(String key) {
    if (key == null) return null;
    return key.substring(key.lastIndexOf('/') + 1);
  }
}
