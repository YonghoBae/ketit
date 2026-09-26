package com.getit.search;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 줄거리 임베딩을 채운다({@code PERF-SYNOP-003}). 줄거리는 마이그레이션이 넣고 임베딩은 비워 두므로
 * ({@code PERF-SYNOP-002}), 이 작업이 설정 모델로 만든 벡터가 없는 행을 찾아 채운다. 설정 모델과
 * 이름이 다른 벡터도 대상이다 — 모델을 바꾸면 전부 다시 만들어진다.
 *
 * <p>호출은 트랜잭션 밖에서 하고 행마다 한 문장으로 쓴다. 실패한 행은 그대로 남아 다음 실행이
 * 다시 시도한다. 실행 중 재시도 루프는 없다({@code PERF-BATCH-007}과 같은 이유).
 */
@Component
public class SynopsisEmbeddingJob {
    private static final Duration CALL_LIMIT = Duration.ofSeconds(10);

    private final JdbcClient jdbc;
    private final OpenAiEmbeddingClient embeddings;
    private final ThemeResolver themes;
    private final int batchSize;
    private final AtomicBoolean running = new AtomicBoolean();

    public SynopsisEmbeddingJob(JdbcClient jdbc, OpenAiEmbeddingClient embeddings, ThemeResolver themes,
            @Value("${getit.search.synopsis-embedding.batch-size:50}") int batchSize) {
        this.jdbc = jdbc;
        this.embeddings = embeddings;
        this.themes = themes;
        this.batchSize = batchSize;
    }

    @Scheduled(
            initialDelayString = "${getit.search.synopsis-embedding.initial-delay:PT30S}",
            fixedDelayString = "${getit.search.synopsis-embedding.interval:PT10M}")
    public void schedule() {
        // 스케줄러는 한 스레드이고 결제 대사·매물 만료가 같이 쓴다. 호출 수십 번을 여기서 기다리지 않는다.
        if (!running.compareAndSet(false, true)) return;
        Thread.startVirtualThread(() -> {
            try {
                run();
            } finally {
                running.set(false);
            }
        });
    }

    /** 이번 실행에서 벡터를 쓴 행 수. */
    int run() {
        record Row(long id, String title, String genre, String synopsis) {
        }
        List<Row> rows = jdbc.sql("""
                        SELECT id, title, genre, synopsis FROM performance
                        WHERE synopsis IS NOT NULL
                          AND (synopsis_embedding_model IS NULL OR synopsis_embedding_model <> :model)
                        ORDER BY id LIMIT :batch
                        """)
                .param("model", embeddings.model()).param("batch", batchSize)
                .query((rs, n) -> new Row(rs.getLong("id"), rs.getString("title"), rs.getString("genre"), rs.getString("synopsis")))
                .list();
        int written = 0;
        for (Row row : rows) {
            // 제목·장르·줄거리를 잇는다(PERF-SYNOP-003). 검증 실측이 이 형태였다.
            float[] vector = embeddings.embed(row.title() + " (" + row.genre() + "). " + row.synopsis(), CALL_LIMIT);
            if (vector == null) continue;
            // 그사이 마이그레이션이 줄거리를 바꿨으면 옛 줄거리의 벡터를 쓰지 않는다.
            written += jdbc.sql("""
                            UPDATE performance SET synopsis_embedding = :vector, synopsis_embedding_model = :model
                            WHERE id = :id AND synopsis = :synopsis
                            """)
                    .param("vector", OpenAiEmbeddingClient.toBytes(vector)).param("model", embeddings.model())
                    .param("id", row.id()).param("synopsis", row.synopsis())
                    .update();
        }
        if (written > 0) themes.invalidate();
        return written;
    }
}
