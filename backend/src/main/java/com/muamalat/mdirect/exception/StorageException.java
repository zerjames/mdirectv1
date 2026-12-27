package com.muamalat.mdirect.exception;

public class StorageException extends RuntimeException {
  public StorageException(Throwable cause) {
    super("Penyimpanan media tidak tersedia.", cause);
  }
}
