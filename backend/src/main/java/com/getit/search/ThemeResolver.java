package com.getit.search;

import com.getit.listing.ListingSql;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * 줄거리·분위기·주제를 공연 최대 열 개로 확정한다(search-api.md §5.8, {@code SRCH-BOT-022}~{@code 024}).
 *
 * <p>슬롯 호출과 <b>동시에</b> 시작한다. 차례로 부르면 중앙값이 1.7초에서 3.6초로 늘었다
 * (verification §6). 그래서 {@code themeQuery}를 모르는 채로 요청 문장 전체로 돌고, 슬롯 결과에
 * 주제가 없으면 호출자가 결과를 버린다 — 주제 없는 질문에도 임베딩·재정렬이 한 번씩 나가는 것이
 * 그 대가다.
 *
 * <p>벡터 저장소를 두지 않는다. 줄거리가 있는 공연은 수천 건 이하라 메모리에서 전수 비교해도
 * 몇 ms다. 목록은 {@link #CACHE_TTL}마다 다시 읽고, 임베딩 작업이 새 벡터를 쓰면 바로 비운다.
 */
@Component
public class ThemeResolver {
    private static final Logger log = LoggerFactory.getLogger(ThemeResolver.class);
    private static final Duration CACHE_TTL = Duration.ofMinutes(5);
    /** 재정렬에 넘기는 후보 수. 실측 실패는 대부분 정답이 상위 20에 들지 못한 경우였다. */
    private static final int CANDIDATES = 30;
    private static final int PICKS = 10;
    /** 유사도 순으로 매물 존재를 확인할 앞쪽 폭. 매물 없는 공연이 앞을 채워도 후보가 모자라지 않게 넉넉히 본다. */
    private static final int AVAILABILITY_PROBE = 200;
    private static final int SYNOPSIS_CHARS = 500;

    record Entry(long performanceId, String title, String genre, String synopsis, float[] vector) {
    }

    /** {@code picks}가 비었으면 맞는 공연이 없다(NOT_FOUND). {@code unavailable}이면 판정을 못 했다. */
    record Outcome(List<Entry> picks, boolean unavailable) {
        static final Outcome UNAVAILABLE = new Outcome(List.of(), true);
    }

    private final JdbcClient jdbc;
    private final OpenAiEmbeddingClient embeddings;
    private final OpenAiSearchClient model;
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();
    private final Duration deadline;
    private volatile Cached cache;

    private record Cached(List<Entry> entries, Instant loadedAt) {
    }

    public ThemeResolver(JdbcClient jdbc, OpenAiEmbeddingClient embeddings, OpenAiSearchClient model,
            @Value("${getit.search.theme.deadline:PT5S}") Duration deadline) {
        this.jdbc = jdbc;
        this.embeddings = embeddings;
        this.model = model;
        this.deadline = deadline;
    }

    Instant deadlineFrom(Instant start) {
        return start.plus(deadline);
    }

    /** 요청 문장으로 해석을 시작한다. 기다리는 쪽은 {@link #await}다. */
    CompletableFuture<Outcome> start(String sentence, Instant until) {
        return CompletableFuture.supplyAsync(() -> resolve(sentence, until), executor);
    }

    /** 마감까지만 기다린다. 넘으면 판정을 못 한 것이다({@code SRCH-BOT-024}). */
    Outcome await(CompletableFuture<Outcome> pending, Instant until) {
        try {
            long wait = Math.max(0, Duration.between(Instant.now(), until).toMillis()) + 200;
            return pending.get(wait, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Outcome.UNAVAILABLE;
        } catch (Exception e) {
            pending.cancel(true);
            return Outcome.UNAVAILABLE;
        }
    }

    private Outcome resolve(String sentence, Instant until) {
        List<Entry> entries = entries();
        if (entries.isEmpty()) return new Outcome(List.of(), false);
        float[] query = embeddings.embed(sentence, remaining(until));
        if (query == null) return Outcome.UNAVAILABLE;

        List<Entry> ranked = entries.stream()
                .sorted(Comparator.comparingDouble((Entry e) -> -cosine(query, e.vector())))
                .limit(AVAILABILITY_PROBE).toList();
        Set<Long> available = available(ranked.stream().map(Entry::performanceId).toList());
        List<Entry> candidates = ranked.stream().filter(e -> available.contains(e.performanceId()))
                .limit(CANDIDATES).toList();
        if (candidates.isEmpty()) return new Outcome(List.of(), false);

        List<String> listing = candidates.stream().map(e -> e.title() + " (" + e.genre() + "): "
                + (e.synopsis().length() > SYNOPSIS_CHARS ? e.synopsis().substring(0, SYNOPSIS_CHARS) : e.synopsis())).toList();
        List<Integer> order = model.rank(sentence, listing, remaining(until));
        if (order == null) {
            // 재정렬이 답하지 않으면 임베딩 순서로 물러난다(SRCH-BOT-024).
            return new Outcome(candidates.stream().limit(PICKS).toList(), false);
        }
        return new Outcome(order.stream().map(candidates::get).toList(), false);
    }

    private static Duration remaining(Instant until) {
        return Duration.between(Instant.now(), until);
    }

    /** 매물이 있는 공연만 후보다 — 매물 없는 공연을 고르면 결과가 없다(SRCH-BOT-022). */
    private Set<Long> available(List<Long> ids) {
        if (ids.isEmpty()) return Set.of();
        return Set.copyOf(jdbc.sql("SELECT DISTINCT s.performance_id FROM listing l "
                        + "JOIN performance_session s ON s.id = l.session_id "
                        + "WHERE s.performance_id IN (:ids) AND " + ListingSql.AVAILABLE)
                .param("ids", ids).query(Long.class).list());
    }

    private List<Entry> entries() {
        Cached cached = cache;
        if (cached != null && Duration.between(cached.loadedAt(), Instant.now()).compareTo(CACHE_TTL) < 0) {
            return cached.entries();
        }
        try {
            // 설정된 모델과 이름이 같은 벡터만 쓴다 — 다른 모델의 벡터와는 비교가 성립하지 않는다(PERF-SYNOP-004).
            List<Entry> loaded = jdbc.sql("""
                            SELECT id, title, genre, synopsis, synopsis_embedding FROM performance
                            WHERE synopsis IS NOT NULL AND synopsis_embedding_model = :model
                            """)
                    .param("model", embeddings.model())
                    .query((rs, n) -> new Entry(rs.getLong("id"), rs.getString("title"), rs.getString("genre"),
                            rs.getString("synopsis"), OpenAiEmbeddingClient.fromBytes(rs.getBytes("synopsis_embedding"))))
                    .list();
            cache = new Cached(List.copyOf(loaded), Instant.now());
            return cache.entries();
        } catch (RuntimeException e) {
            log.warn("줄거리 색인을 읽지 못해 주제 해석을 건너뛴다", e);
            return new ArrayList<>();
        }
    }

    void invalidate() {
        cache = null;
    }

    private static double cosine(float[] a, float[] b) {
        if (a.length != b.length) return -1;
        double dot = 0, na = 0, nb = 0;
        for (int i = 0; i < a.length; i++) {
            dot += a[i] * b[i];
            na += a[i] * a[i];
            nb += b[i] * b[i];
        }
        return na == 0 || nb == 0 ? -1 : dot / Math.sqrt(na * nb);
    }
}
