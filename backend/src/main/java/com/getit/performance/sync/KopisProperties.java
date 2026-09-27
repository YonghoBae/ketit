package com.getit.performance.sync;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("getit.kopis")
public class KopisProperties {

    private boolean enabled;
    private String apiKey = "";
    private String baseUrl = "http://www.kopis.or.kr/openApi/restful";
    private int dailyCallBudget = 2000;
    private int pageSize = 100;
    private int lookaheadDays = 6;
    private Duration minRequestInterval = Duration.ofMillis(500);
    /** 매일 04:00(Asia/Seoul). PERF-BATCH-001의 야간 적재다. 한 번에 약 450회 이내 호출이라 dailyCallBudget 안에 든다. */
    private String cron = "0 0 4 * * *";
    /** 한 실행에서 갱신 패스가 다시 읽을 최대 건수. 0이면 갱신을 하지 않는다. */
    private int refreshLimit = 200;
    /** 갱신 대상으로 삼을 공연 시작일의 지평(일). 오늘부터 이 날짜 안에 시작하는 것만 본다. */
    private int refreshHorizonDays = 30;

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getApiKey() {
        return apiKey;
    }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public int getDailyCallBudget() {
        return dailyCallBudget;
    }

    public void setDailyCallBudget(int dailyCallBudget) {
        this.dailyCallBudget = dailyCallBudget;
    }

    public int getPageSize() {
        return pageSize;
    }

    public void setPageSize(int pageSize) {
        this.pageSize = pageSize;
    }

    public int getLookaheadDays() {
        return lookaheadDays;
    }

    public void setLookaheadDays(int lookaheadDays) {
        this.lookaheadDays = lookaheadDays;
    }

    public Duration getMinRequestInterval() {
        return minRequestInterval;
    }

    public void setMinRequestInterval(Duration minRequestInterval) {
        this.minRequestInterval = minRequestInterval;
    }

    public String getCron() {
        return cron;
    }

    public void setCron(String cron) {
        this.cron = cron;
    }

    public int getRefreshLimit() {
        return refreshLimit;
    }

    public void setRefreshLimit(int refreshLimit) {
        this.refreshLimit = refreshLimit;
    }

    public int getRefreshHorizonDays() {
        return refreshHorizonDays;
    }

    public void setRefreshHorizonDays(int refreshHorizonDays) {
        this.refreshHorizonDays = refreshHorizonDays;
    }

    public void validate() {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("KOPIS_API_KEY가 설정되지 않았습니다.");
        }
        if (dailyCallBudget < 1) {
            throw new IllegalStateException("KOPIS 일일 호출 예산은 1 이상이어야 합니다.");
        }
        if (pageSize < 1 || pageSize > 100) {
            throw new IllegalStateException("KOPIS 페이지 크기는 1 이상 100 이하여야 합니다.");
        }
        if (lookaheadDays < 0) {
            throw new IllegalStateException("KOPIS 조회 기간은 0 이상이어야 합니다.");
        }
        if (refreshLimit < 0) {
            throw new IllegalStateException("KOPIS 갱신 상한은 0 이상이어야 합니다.");
        }
        if (refreshHorizonDays < 0) {
            throw new IllegalStateException("KOPIS 갱신 지평은 0 이상이어야 합니다.");
        }
    }
}
