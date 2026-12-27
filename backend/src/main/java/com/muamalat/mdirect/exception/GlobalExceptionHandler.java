package com.muamalat.mdirect.exception;

import com.muamalat.mdirect.dto.response.common.MessageResponse;
import java.time.format.DateTimeParseException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@RestControllerAdvice
public class GlobalExceptionHandler {
  private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

  @ExceptionHandler(BusinessException.class)
  ResponseEntity<MessageResponse> business(BusinessException e) {
    return ResponseEntity.status(e.status()).body(new MessageResponse(e.getMessage()));
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  ResponseEntity<MessageResponse> validation(MethodArgumentNotValidException e) {
    var errors = e.getBindingResult().getFieldErrors();
    String message =
        errors.isEmpty()
            ? "Input tidak valid."
            : errors.getFirst().getField() + ": " + errors.getFirst().getDefaultMessage();
    return ResponseEntity.badRequest().body(new MessageResponse(message));
  }

  @ExceptionHandler({
    HttpMessageNotReadableException.class,
    MethodArgumentTypeMismatchException.class,
    DateTimeParseException.class,
    org.springframework.web.bind.MissingServletRequestParameterException.class,
    org.springframework.validation.BindException.class
  })
  ResponseEntity<MessageResponse> invalid(Exception e) {
    return ResponseEntity.badRequest().body(new MessageResponse("Format input tidak valid."));
  }

  @ExceptionHandler(MaxUploadSizeExceededException.class)
  ResponseEntity<MessageResponse> uploadSize(Exception e) {
    return ResponseEntity.status(413)
        .body(new MessageResponse("Ukuran media melebihi batas upload."));
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  ResponseEntity<MessageResponse> conflict(DataIntegrityViolationException e) {
    log.warn("Database constraint rejected an operation: {}", e.getClass().getSimpleName());
    return ResponseEntity.status(409)
        .body(
            new MessageResponse(
                "Data bertentangan dengan aturan atau telah berubah. Muat ulang dan coba lagi."));
  }

  @ExceptionHandler(StorageException.class)
  ResponseEntity<MessageResponse> storage(StorageException e) {
    log.error("Object storage operation failed: {}", e.getCause().getClass().getSimpleName());
    return ResponseEntity.status(503).body(new MessageResponse(e.getMessage()));
  }

  @ExceptionHandler({DataAccessException.class, org.jooq.exception.DataAccessException.class})
  ResponseEntity<MessageResponse> database(RuntimeException e) {
    log.error("Database operation failed: {}", e.getClass().getSimpleName());
    return ResponseEntity.internalServerError()
        .body(new MessageResponse("Tidak dapat memproses data saat ini."));
  }
}
