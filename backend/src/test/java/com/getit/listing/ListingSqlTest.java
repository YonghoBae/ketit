package com.getit.listing;

import static org.assertj.core.api.Assertions.assertThat;

import com.getit.search.SearchRepository;
import java.lang.reflect.Field;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * PERF-LAST-005: 구매 가능 판정 술어는 한 곳에만 있어야 한다. 검색과 라스트콜이 서로
 * 다른 술어를 쓰면 같은 공연을 두고 화면마다 다른 건수가 나온다.
 */
class ListingSqlTest {

    @Test
    @DisplayName("검색 저장소는 자기 술어를 갖지 않고 ListingSql을 참조한다")
    void searchRepositoryReusesTheSharedPredicate() throws Exception {
        Field field = SearchRepository.class.getDeclaredField("AVAILABLE");
        field.setAccessible(true);
        assertThat(field.get(null)).isSameAs(ListingSql.AVAILABLE);
    }

    @Test
    @DisplayName("술어는 매물 별칭 l의 status와 deleted_at을 함께 본다")
    void predicateCoversStatusAndSoftDelete() {
        assertThat(ListingSql.AVAILABLE)
                .contains("l.status = 'AVAILABLE'")
                .contains("l.deleted_at IS NULL");
    }
}
