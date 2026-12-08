package com.fraudguard.integration.storage.service;

/** Caller authorizes the object before reading or writing its tenant-bound file. */
public interface ProtectedFileStorage {
    String store(String context, byte[] content);

    byte[] read(String context, String reference);
}
