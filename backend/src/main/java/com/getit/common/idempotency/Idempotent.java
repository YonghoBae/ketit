package com.getit.common.idempotency;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * 이 엔드포인트는 {@code Idempotency-Key} 헤더를 요구한다.
 *
 * <p>정본은 docs/api/trade-api.md §1.5·§1.6이다. <b>금전을 움직이는 모든 변경</b>에 붙인다 —
 * 카드 승인, 빌링키 등록·교체·해지, 1원 인증, 정산·환불 생성과 대사.
 *
 * <p>헤더가 없으면 400 {@code IDEMPOTENCY_KEY_REQUIRED}, 같은 키·다른 지문은
 * 409 {@code IDEMPOTENCY_KEY_REUSED}, 처리 중이면 409 {@code IDEMPOTENCY_REQUEST_IN_PROGRESS}다.
 * 같은 키·같은 지문은 저장된 원 응답을 그대로 재생하며, <b>재생은 version·상태 검사보다 앞선다.</b>
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface Idempotent {

    /** 논리 명령명. {@code idempotency_record.operation}에 그대로 저장한다(예: {@code CREATE_AUTOMATIC_PURCHASE}). */
    String operation();

    /** 대상 리소스 종류. {@code idempotency_record.resource_type}이다(예: {@code AGENT}, {@code REFUND}). */
    String resourceType();

    /**
     * 기존 리소스를 대상으로 하는 명령이면 그 PK를 담은 경로 변수명을 적는다(예: {@code orderId}).
     * 그러면 스코프 키가 {@code <resourceType>:<id>}가 된다.
     *
     * <p>비워 두면 생성 명령으로 보고 스코프 키가 {@code CREATE:<정규 라우트 템플릿>}이 된다
     * (ERD §3.19, trade-api.md §1.5).
     */
    String idPathVariable() default "";
}
