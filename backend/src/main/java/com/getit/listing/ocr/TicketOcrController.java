package com.getit.listing.ocr;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.security.CurrentUserProvider;
import java.io.IOException;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartHttpServletRequest;

@RestController
public class TicketOcrController {
    static final int MAX_BYTES = 5_242_880;
    private final TicketOcrService service;
    private final CurrentUserProvider currentUser;
    private final OcrRateLimit rateLimit;

    public TicketOcrController(TicketOcrService service, CurrentUserProvider currentUser, OcrRateLimit rateLimit) {
        this.service = service; this.currentUser = currentUser; this.rateLimit = rateLimit;
    }

    @PostMapping(value = "/api/listings/ocr-autofill", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public OcrResponse extract(MultipartHttpServletRequest request) {
        long user = currentUser.requireUserId();
        if (!request.getParameterMap().isEmpty() || request.getMultiFileMap().size() != 1
                || request.getFiles("image").size() != 1) throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        var image = request.getFile("image");
        if (image == null) throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        if (image.getSize() > MAX_BYTES) throw imageError("IMAGE_TOO_LARGE");
        byte[] bytes;
        try (var stream = image.getInputStream()) { bytes = stream.readNBytes(MAX_BYTES + 1); }
        catch (IOException e) { throw ApiException.of(ErrorCode.MALFORMED_REQUEST); }
        if (bytes.length > MAX_BYTES) throw imageError("IMAGE_TOO_LARGE");
        String mime;
        if (bytes.length >= 3 && bytes[0] == (byte) 255 && bytes[1] == (byte) 216 && bytes[2] == (byte) 255) mime = "image/jpeg";
        else if (bytes.length >= 8 && bytes[0] == (byte) 137 && bytes[1] == 80 && bytes[2] == 78 && bytes[3] == 71
                && bytes[4] == 13 && bytes[5] == 10 && bytes[6] == 26 && bytes[7] == 10) mime = "image/png";
        else throw imageError("IMAGE_TYPE_NOT_ALLOWED");
        rateLimit.acquire(user, Instant.now());
        return service.extract(bytes, mime);
    }

    private static ApiException imageError(String code) {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, code, "5MB 이하의 JPEG 또는 PNG 이미지를 선택해 주세요.");
    }
}
