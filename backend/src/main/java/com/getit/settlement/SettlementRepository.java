package com.getit.settlement;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SettlementRepository extends JpaRepository<Settlement, Long> {

    /** 주문당 정산 하나({@code ux_settlement_order}). 확정 재시도가 두 번째를 만들지 않게 한다. */
    Optional<Settlement> findByOrderId(Long orderId);
}
