package com.getit.notify;

/**
 * 알림 전달 수단 하나. 구현을 추가하는 것이 채널을 늘리는 유일한 방법이며,
 * {@link NotificationPublisher}와 {@link NotificationDeliveryWorker}는 바뀌지 않는다.
 *
 * <p>{@link #canSend}는 대기줄 등록 시점과 발송 시점에 각각 한 번 불린다. 등록 시점 판정은
 * 보낼 수 없는 채널의 줄을 애초에 만들지 않기 위한 것이고, 발송 시점 판정은 그 사이에 회원이
 * 설정을 바꾼 경우를 걸러낸다.
 *
 * <p><b>{@link #canSend}는 호출자의 트랜잭션 안에서 불린다</b> — {@link NotificationPublisher}가
 * 알림을 저장하는 바로 그 트랜잭션이다({@code AP-NOTIFY-002}). 그래서 이 회원 테이블의 컬럼 하나
 * 읽는 것처럼 값싼 로컬 조회만 해야 한다. 여기서 외부 호출이나 무거운 조회를 하면 결제·주문
 * 확정처럼 이미 성공한 트랜잭션이 알림 판정 때문에 실패할 수 있다.
 *
 * <p>반대로 {@link #send}는 그 트랜잭션이 끝난 뒤 스케줄러가 부른다. 그래서 DB를 자유롭게
 * 읽어도 되고 외부 제공자를 호출해도 된다.
 */
public interface NotificationChannel {

    /** 대기줄의 {@code channel} 컬럼에 저장되는 값. 값 목록의 정본은 ERD §3이다. */
    String name();

    /** 이 회원에게 이 수단으로 보낼 수 있는가. */
    boolean canSend(Long userId);

    /**
     * 실제 발송. 실패는 {@link RuntimeException}으로 던진다 — 호출자가 재시도를 관리한다.
     *
     * <p>예외를 삼키면 실패한 줄이 성공으로 지워져 알림이 조용히 사라진다.
     */
    void send(Long userId, NotificationDelivery delivery);
}
