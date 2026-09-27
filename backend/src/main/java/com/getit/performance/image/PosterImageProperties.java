package com.getit.performance.image;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("getit.poster")
public record PosterImageProperties(
        String cacheDir,
        List<String> allowedHosts,
        int maxSourceBytes,
        /** 디스크 캐시 총량 상한. 넘으면 오래 안 쓴 파일부터 지운다. */
        long maxCacheBytes) {

    public PosterImageProperties {
        cacheDir = cacheDir == null || cacheDir.isBlank() ? "./data/poster-cache" : cacheDir;
        allowedHosts = allowedHosts == null ? List.of("www.kopis.or.kr", "kopis.or.kr")
                : allowedHosts.stream().map(String::toLowerCase).toList();
        maxSourceBytes = maxSourceBytes <= 0 ? 20 * 1024 * 1024 : maxSourceBytes;
        maxCacheBytes = maxCacheBytes <= 0 ? 2L * 1024 * 1024 * 1024 : maxCacheBytes;
    }
}
