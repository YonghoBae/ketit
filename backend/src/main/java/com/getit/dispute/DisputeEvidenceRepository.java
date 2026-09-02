package com.getit.dispute;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DisputeEvidenceRepository extends JpaRepository<DisputeEvidence, Long> {

    List<DisputeEvidence> findByDisputeIdOrderByIdAsc(Long disputeId);

    /**
     * 증빙은 <b>그 분쟁 소속일 때만</b> 찾는다. id만으로 조회하면 다른 분쟁의 증빙 id를 끼워
     * 넣어 남의 파일을 받아 갈 수 있다(order-api.md §4).
     */
    Optional<DisputeEvidence> findByIdAndDisputeId(Long id, Long disputeId);
}
