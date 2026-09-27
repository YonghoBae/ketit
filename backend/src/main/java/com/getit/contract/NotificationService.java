package com.getit.contract;

import java.time.Instant;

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
     * 웹 알림함에만 한 건을 남긴다. 외부 전달 채널로 보내지 않을 소식에 쓴다.
     * 호출자의 트랜잭션에 참여하므로 롤백되면 알림도 남지 않는다.
     */
    void notifyInApp(Long userId, String type, Long refId, String title, String body);

    /**
     * 채팅 메시지를 웹 알림함에 남기고, 구독한 기기에는 웹 푸시로도 보낸다.
     *
     * <p>SMS는 메시지마다 발송하지 않는다. 같은 방에서 연달아 온 메시지는 발송 대기줄에서
     * 한 건으로 합쳐지고, 푸시를 누르면 해당 채팅방으로 이동한다.
     */
    void notifyChatMessage(Long userId, Long roomId, String title, String body);

    /**
     * 채팅방 읽음에 맞춰 그 방의 안 읽은 채팅 알림을 읽음으로 바꾼다({@code OFFER-CHAT-013}).
     *
     * <p>호출자(방 읽음) 트랜잭션에 얹힌다. 읽음 마커가 롤백되면 알림 읽음도 함께 되돌아간다.
     * 이미 읽었거나 숨긴 알림은 건드리지 않는다 — 처음 읽은 시각을 덮어쓰지 않는다
     * ({@code ACC-NOTIF-001}).
     *
     * @param createdBefore 이 시각 <b>전에</b> 만든 알림만 읽음으로 한다. 아직 안 읽은 첫 메시지의
     *                      생성 시각을 넘긴다. {@code null}이면 그 방의 채팅 알림 전부다
     */
    void markChatRoomRead(Long userId, Long roomId, Instant createdBefore);

    /**
     * 웹 알림함에 한 건 남기고, 구독한 기기에는 웹 푸시로도 보낸다. <b>문자는 보내지 않는다.</b>
     *
     * <p>{@link #notify}와 고르는 것이 하나다 — 문자로 보낼 값어치가 있는 소식인가. 결제·정산·
     * 분쟁처럼 놓치면 돈이 걸리는 것은 {@link #notify}로, 앱 안에서 이어지는 소식은 이것으로
     * 보낸다. 나머지 규약(커밋 경계·본문 비밀값 금지)은 {@link #notify}와 같다.
     *
     * @param path 푸시를 눌렀을 때 열 화면 경로
     */
    void notifyPush(Long userId, String type, Long refId, String title, String body, String path);
}
