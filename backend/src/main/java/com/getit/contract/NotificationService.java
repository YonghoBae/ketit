package com.getit.contract;

/**
 * 알림 발행. <b>구현은 BE-1(계정·알림), 호출은 BE-2·BE-3 전부다.</b>
 *
 * <p>세 영역이 각자 {@code notification}에 INSERT 하면 커밋 경계 규칙이 세 벌이 된다.
 * 그 규칙이 까다로워서 한 곳에 모은다.
 *
 * <h2>커밋 경계</h2>
 * <b>웹 알림 원본과 발송 대기 항목을 결과 트랜잭션 안에서 저장하고, 발송은 그 트랜잭션 밖에서
 * 스케줄러가 한다</b>({@code AP-NOTIFY-001}). 호출자는 그냥 자기 트랜잭션 안에서 부르면 되고
 * 발송을 기다리지 않는다. 롤백된 트랜잭션은 알림도 대기 항목도 남기지 않는다.
 *
 * <p>발송 결과는 저장하지 않는다. 웹 푸시와 SMS는 보조 채널이고 거래 상태의 원본이 아니며,
 * 실패해도 웹 알림함에 같은 내용이 남는다({@code AP-NOTIFY-002}).
 */
public interface NotificationService {

    /**
     * 알림 한 건을 발행한다.
     *
     * <p><b>{@code body}에 제공자 원문 payload·카드번호·CVC·기관 인증정보·내부 결제 식별자를
     * 넣지 않는다</b>(trade-api.md §1.8). 사용자에게 보여줄 문구와 행동 안내만 담는다.
     *
     * @param userId 수신자
     * @param type   알림 종류(체결·결제 실패·확인 대기·정산·환불 등)
     * @param refId  관련 리소스 PK. 주로 {@code order.id} 또는 {@code agent.id}. 없으면 {@code null}
     * @param title  제목
     * @param body   본문
     * @param path   상세 화면 경로(예 {@code /trade/9107}). SMS 링크와 푸시 클릭 대상에 함께 쓴다.
     *               없으면 {@code null}
     */
    void notify(Long userId, String type, Long refId, String title, String body, String path);

    /**
     * 웹 알림함에만 한 건을 남긴다. 채팅처럼 메시지마다 SMS를 보내면 안 되는 소식에 쓴다.
     * 호출자의 트랜잭션에 참여하므로 롤백되면 알림도 남지 않는다.
     */
    void notifyInApp(Long userId, String type, Long refId, String title, String body);
}
