package com.getit.performance.image;

import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/poster-images")
public class PosterImageController {
    private final PosterImageService service;

    public PosterImageController(PosterImageService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<org.springframework.core.io.Resource> get(
            @RequestParam String url,
            @RequestParam(defaultValue = "320") int width,
            @RequestParam(defaultValue = "webp") String format) {
        PosterImageService.CachedPoster poster = service.read(url, width, format);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(poster.contentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic().immutable())
                .eTag(poster.etag())
                .body(poster.resource());
    }
}
