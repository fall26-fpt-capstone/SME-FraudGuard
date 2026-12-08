package com.fraudguard.integration.storage.service;

import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class DocumentFiles {
    public static final int MAX_BYTES = 2097152;

    private DocumentFiles() {}

    public static void validate(String name, byte[] content) {
        if (content == null || content.length > MAX_BYTES)
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Document exceeds 2 MiB");
        if (name == null || name.length() > 200 || name.contains("/") || name.contains("\\")
                || name.chars().anyMatch(c -> c < 32 || c == 127)
                || !name.toLowerCase(Locale.ROOT).matches(".+\\.(pdf|docx|txt|png|jpe?g)")
                || content.length == 0)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Provide a named PDF, DOCX, TXT, PNG or JPEG document up to 2 MiB");
    }
}
