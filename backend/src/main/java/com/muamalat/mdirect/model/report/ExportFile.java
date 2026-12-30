package com.muamalat.mdirect.model.report;

public record ExportFile(String fileName, String contentType, byte[] bytes, int rowCount) {}
