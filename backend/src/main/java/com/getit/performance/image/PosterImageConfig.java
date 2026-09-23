package com.getit.performance.image;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(PosterImageProperties.class)
class PosterImageConfig {
}
