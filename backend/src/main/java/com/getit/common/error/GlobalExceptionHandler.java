package com.getit.common.error;

import tools.jackson.databind.exc.MismatchedInputException;
import tools.jackson.databind.exc.UnrecognizedPropertyException;
import jakarta.validation.ConstraintViolation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

/**
 * 모든 오류 응답을 만드는 유일한 지점.
 *
 * <p>상태코드 규율의 정본은 docs/requirements/escrow-order-requirements.md §1.2다.
 * <ul>
 *   <li>스키마에 없는 필드 → 400 {@code MALFORMED_REQUEST}</li>
 *   <li>스키마에 있는 필드의 허용되지 않는 값 → 422 {@code VALIDATION_FAILED}</li>
 *   <li>타인 소유 리소스·역할 불일치 → 403 {@code FORBIDDEN} (존재를 은닉하지 않는다)</li>
 *   <li>없는 리소스·없는 기능 → 404</li>
 *   <li>상태·version·멱등 충돌 → 409</li>
 * </ul>
 *
 * <p>응답 본문에 서버 내부 사정을 담지 않는다(docs/conventions/rest-api-convention.md §8).
 * 스택트레이스와 원인은 로그로만 남긴다.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ErrorResponse> handleApi(ApiException e) {
        if (e.status().is5xxServerError()) {
            log.error("API 5xx: code={}", e.code(), e);
        } else {
            log.debug("API {}: code={} message={}", e.status().value(), e.code(), e.getMessage());
        }
        return ResponseEntity.status(e.status()).body(e.toResponse());
    }

    // ---- 400 형식 오류 -------------------------------------------------

    /**
     * 본문 파싱 실패. 스키마에 없는 필드가 실린 경우도 여기로 온다 —
     * {@code spring.jackson.deserialization.fail-on-unknown-properties=true}가 그것을 보장한다(§1.2 (a)).
     * 조용히 무시하면 요청자가 그 값이 반영됐다고 믿기 때문에 끊는다.
     */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleUnreadable(HttpMessageNotReadableException e) {
        if (e.getCause() instanceof UnrecognizedPropertyException unrecognized) {
            log.debug("스키마에 없는 필드: {}", unrecognized.getPropertyName());
            return respond(ErrorCode.MALFORMED_REQUEST);
        }
        // 스키마에 있는 필드의 값이 타입에 맞지 않는 경우(enum 오타, 문자열→숫자)는 형식 오류가 아니라
        // 값 오류다 — §1.2 (b)에 따라 422 + fieldErrors. ListingController.decode가 이미 같은 모양이다.
        if (e.getCause() instanceof MismatchedInputException mismatched) {
            return validationFailed(List.of(
                    new FieldErrorItem(fieldOf(mismatched), "INVALID_TYPE", "입력 형식을 확인해 주세요.")));
        }
        return respond(ErrorCode.MALFORMED_REQUEST);
    }

    /** 잭슨이 짚은 경로의 마지막 속성명. 배열 원소뿐이면 body로 둔다. */
    private static String fieldOf(MismatchedInputException e) {
        for (int i = e.getPath().size() - 1; i >= 0; i--) {
            String name = e.getPath().get(i).getPropertyName();
            if (name != null) {
                return name;
            }
        }
        return "body";
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ErrorResponse> handleMissingParam(MissingServletRequestParameterException e) {
        // 본문 없는 DELETE는 ?version= 으로 version을 보낸다(trade-api.md §1.4).
        if ("version".equals(e.getParameterName())) {
            return respond(ErrorCode.VERSION_REQUIRED);
        }
        return respond(ErrorCode.MALFORMED_REQUEST);
    }

    /**
     * 스프링이 바인딩하다 실패한 값. 쿼리 파라미터는 스키마에 있는 필드이므로 422이고(§1.2 (b)),
     * 경로 변수는 그런 리소스 경로 자체가 없는 것이므로 400으로 남긴다.
     */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> handleTypeMismatch(MethodArgumentTypeMismatchException e) {
        log.debug("파라미터 타입 불일치: {}", e.getName());
        if (e.getParameter().hasParameterAnnotation(PathVariable.class)) {
            return respond(ErrorCode.MALFORMED_REQUEST);
        }
        return validationFailed(List.of(new FieldErrorItem(e.getName(), "INVALID_TYPE", "입력 형식을 확인해 주세요.")));
    }

    // ---- 401 / 403 -----------------------------------------------------

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponse> handleAuthentication(AuthenticationException e) {
        return respond(ErrorCode.UNAUTHENTICATED);
    }

    /** 역할 불일치도 소유 불일치도 403이다(trade-api.md §1.1). */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException e) {
        return respond(ErrorCode.FORBIDDEN);
    }

    // ---- 404 / 415 -----------------------------------------------------

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorResponse> handleNoResource(NoResourceFoundException e, HttpServletRequest request) {
        return missingFeature(request);
    }

    /**
     * 존재하는 경로에 대한 잘못된 메서드. §1.11의 상태코드 목록에 405가 없고
     * "없는 기능은 404"이므로 404로 내린다.
     */
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorResponse> handleMethodNotSupported(HttpRequestMethodNotSupportedException e, HttpServletRequest request) {
        return missingFeature(request);
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ErrorResponse> handleMediaType(HttpMediaTypeNotSupportedException e, HttpServletRequest request) {
        return respond(isChat(request) ? ErrorCode.MALFORMED_REQUEST : ErrorCode.UNSUPPORTED_MEDIA_TYPE);
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    public ResponseEntity<ErrorResponse> handleMissingPart(MissingServletRequestPartException e) {
        return respond(ErrorCode.MALFORMED_REQUEST);
    }

    @ExceptionHandler(MultipartException.class)
    public ResponseEntity<ErrorResponse> handleMultipart(MultipartException e) {
        if (e instanceof MaxUploadSizeExceededException) {
            return ResponseEntity.status(413).body(new ErrorResponse(
                    "PAYLOAD_TOO_LARGE", "업로드 요청이 허용 용량을 초과했습니다.", List.of()));
        }
        return respond(ErrorCode.MALFORMED_REQUEST);
    }

    private ResponseEntity<ErrorResponse> missingFeature(HttpServletRequest request) {
        if (isChat(request)) {
            return ResponseEntity.status(404).body(new ErrorResponse(
                    "FEATURE_NOT_FOUND", "제공하지 않는 기능입니다.", List.of()));
        }
        return respond(ErrorCode.NOT_FOUND);
    }

    private boolean isChat(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.equals("/api/chat-rooms") || path.startsWith("/api/chat-rooms/");
    }

    // ---- 409 version 충돌 ----------------------------------------------

    /**
     * 낙관적 잠금 실패. 어떤 상태도 바꾸지 않고 409로 되돌린다
     * (docs/conventions/backend-spring-convention.md §5.1).
     */
    @ExceptionHandler(OptimisticLockingFailureException.class)
    public ResponseEntity<ErrorResponse> handleOptimisticLock(OptimisticLockingFailureException e) {
        log.debug("낙관적 잠금 실패", e);
        return respond(ErrorCode.VERSION_CONFLICT);
    }

    /**
     * 비관적 잠금 대기 타임아웃·데드락과 유니크 제약 경합. 코드 전반이 {@code SELECT … FOR UPDATE}를 쓰므로
     * 이것들은 장애가 아니라 정상적인 경합이다 — 낙관적 잠금과 같이 409로 되돌려 재시도를 유도한다.
     * 원인은 응답에 담지 않고 로그로만 남긴다.
     */
    @ExceptionHandler({DataIntegrityViolationException.class, PessimisticLockingFailureException.class})
    public ResponseEntity<ErrorResponse> handleConcurrency(Exception e) {
        log.warn("DB 경합", e);
        return respond(ErrorCode.VERSION_CONFLICT);
    }

    // ---- 422 값 검증 ---------------------------------------------------

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleBeanValidation(MethodArgumentNotValidException e) {
        List<FieldErrorItem> items = new ArrayList<>();
        for (FieldError fieldError : e.getBindingResult().getFieldErrors()) {
            String rule = fieldError.getCode();
            items.add(new FieldErrorItem(
                    fieldError.getField(),
                    rule == null ? "INVALID" : toSnakeUpper(rule),
                    fieldError.getDefaultMessage()));
        }
        return validationFailed(items);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ErrorResponse> handleConstraintViolation(ConstraintViolationException e) {
        List<FieldErrorItem> items = new ArrayList<>();
        for (ConstraintViolation<?> violation : e.getConstraintViolations()) {
            String path = violation.getPropertyPath().toString();
            int dot = path.lastIndexOf(46);
            String field = dot < 0 ? path : path.substring(dot + 1);
            items.add(new FieldErrorItem(field, "INVALID", violation.getMessage()));
        }
        return validationFailed(items);
    }

    // ---- 500 -----------------------------------------------------------

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnexpected(Exception e) {
        log.error("처리되지 않은 예외", e);
        return respond(ErrorCode.INTERNAL_ERROR);
    }

    private ResponseEntity<ErrorResponse> validationFailed(List<FieldErrorItem> items) {
        return ResponseEntity.status(ErrorCode.VALIDATION_FAILED.status())
                .body(ErrorResponse.validation(ErrorCode.VALIDATION_FAILED.defaultMessage(), items));
    }

    private ResponseEntity<ErrorResponse> respond(ErrorCode code) {
        return ResponseEntity.status(code.status()).body(ErrorResponse.of(code));
    }

    /** Bean Validation 애너테이션명(NotNull, Size…)을 대문자 SNAKE_CASE 오류코드로 바꾼다. */
    private static String toSnakeUpper(String camel) {
        StringBuilder out = new StringBuilder(camel.length() + 4);
        for (int i = 0; i < camel.length(); i++) {
            char c = camel.charAt(i);
            if (Character.isUpperCase(c) && i > 0) {
                out.append("_");
            }
            out.append(Character.toUpperCase(c));
        }
        return out.toString();
    }
}
