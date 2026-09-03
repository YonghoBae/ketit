package com.getit.performance.sync;

import java.time.Duration;
import java.util.concurrent.locks.LockSupport;
import org.springframework.stereotype.Component;

/** KOPIS의 초당 호출 제한을 넘지 않도록 프로세스 내 호출 간격을 직렬화한다. */
@Component
class KopisRequestThrottler {

    private final long intervalNanos;
    private long nextRequestNanos;

    KopisRequestThrottler(KopisProperties properties) {
        Duration interval = properties.getMinRequestInterval();
        this.intervalNanos = Math.max(0L, interval == null ? 0L : interval.toNanos());
    }

    synchronized void awaitPermit() {
        long now = System.nanoTime();
        long waitNanos = nextRequestNanos - now;
        if (waitNanos > 0) {
            LockSupport.parkNanos(waitNanos);
        }
        nextRequestNanos = System.nanoTime() + intervalNanos;
    }
}
