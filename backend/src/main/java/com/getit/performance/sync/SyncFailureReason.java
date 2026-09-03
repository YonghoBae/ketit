package com.getit.performance.sync;

public enum SyncFailureReason {
    REQUIRED_FIELD_MISSING,
    MALFORMED_RESPONSE,
    KOPIS_CALL_FAILED,
    PERSIST_FAILED
}
