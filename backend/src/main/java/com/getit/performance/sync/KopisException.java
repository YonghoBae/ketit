package com.getit.performance.sync;

public class KopisException extends RuntimeException {

    private final SyncFailureReason reason;

    public KopisException(SyncFailureReason reason, String message) {
        super(message);
        this.reason = reason;
    }

    public KopisException(SyncFailureReason reason, String message, Throwable cause) {
        super(message, cause);
        this.reason = reason;
    }

    public SyncFailureReason getReason() {
        return reason;
    }
}
