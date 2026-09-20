package com.getit.account;

import java.nio.charset.StandardCharsets;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * 솔라피 API Key 인증 헤더. 형식의 정본은 docs/integrations/solapi-sms-contract.md §2다.
 *
 * <pre>
 * Authorization: HMAC-SHA256 apiKey=&lt;키&gt;, date=&lt;ISO-8601&gt;, salt=&lt;난수&gt;, signature=&lt;hex&gt;
 * signature = HMAC-SHA256(apiSecret, date + salt)
 * </pre>
 *
 * <p>{@code date}와 {@code salt}는 매 요청마다 새로 만든다 — 서명을 재사용하면 재전송 공격의
 * 창이 열린다. 제공자가 시각 오차를 검사하므로 서버 시계가 어긋나면 인증이 실패한다.
 */
final class SolapiSignature {

    private static final String ALGORITHM = "HmacSHA256";
    private static final int SALT_BYTES = 16;

    private final SecureRandom random = new SecureRandom();

    /** 헤더 값 한 줄을 만든다. {@code apiSecret}은 이 클래스 밖으로 나가지 않는다. */
    String authorizationHeader(String apiKey, String apiSecret, Instant now) {
        String date = DateTimeFormatter.ISO_INSTANT.format(now);
        String salt = HexFormat.of().formatHex(randomBytes());
        return "HMAC-SHA256 apiKey=%s, date=%s, salt=%s, signature=%s"
                .formatted(apiKey, date, salt, sign(apiSecret, date + salt));
    }

    static String sign(String apiSecret, String data) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(new SecretKeySpec(apiSecret.getBytes(StandardCharsets.UTF_8), ALGORITHM));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException | java.security.InvalidKeyException e) {
            throw new IllegalStateException("솔라피 서명을 만들 수 없습니다.", e);
        }
    }

    private byte[] randomBytes() {
        byte[] salt = new byte[SALT_BYTES];
        random.nextBytes(salt);
        return salt;
    }
}
