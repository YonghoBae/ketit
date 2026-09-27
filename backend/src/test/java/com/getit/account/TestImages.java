package com.getit.account;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;

/** 테스트용 이미지 바이트. 실제 인코더로 만들어야 매직바이트 검증을 통과한다. */
final class TestImages {

    private TestImages() {
    }

    /** 가로가 긴 JPEG. 가운데 정사각 크롭이 실제로 일어나는지 보려고 정사각이 아니다. */
    static byte[] jpeg(int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        graphics.setColor(Color.RED);
        graphics.fillRect(0, 0, width, height);
        graphics.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "jpg", out);
        return out.toByteArray();
    }

    /** 알파 채널이 있는 PNG. JPEG로 옮길 때 투명부가 검게 나오는지 보는 용도다. */
    static byte[] pngWithAlpha(int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }

    /** 매직바이트는 JPEG인데 뒤가 잘린 바이트. ImageIO.read가 null을 돌려준다. */
    static byte[] truncatedJpeg() {
        return new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00, 0x01, 0x02, 0x03};
    }
}
