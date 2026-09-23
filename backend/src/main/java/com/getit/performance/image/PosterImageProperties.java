package com.getit.performance.image;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("getit.poster")
public record PosterImageProperties(
        String cacheDir,
        List<String> allowedHosts,
        int maxSourceBytes) {

    public PosterImageProperties {
        cacheDir = cacheDir == null || cacheDir.isBlank() ? "./data/poster-cache" : cacheDir;
        allowedHosts = allowedHosts == null ? List.of("www.kopis.or.kr", "kopis.or.kr")
                : allowedHosts.stream().map(String::toLowerCase).toList();
        maxSourceBytes = maxSourceBytes <= 0 ? 20 * 1024 * 1024 : maxSourceBytes;
    }
}
