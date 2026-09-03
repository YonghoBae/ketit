package com.getit.performance.sync;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class SeatGradePriceParser {

    private static final Pattern PAIR = Pattern.compile(
            "^\\s*(.+?)[\\s:]+([0-9][0-9,]*)\\s*원\\s*$");
    private static final Pattern FRAGMENT_SEPARATOR = Pattern.compile("(?<=원)\\s*,\\s*");

    public Result parse(String guidance) {
        if (guidance == null || guidance.isBlank()) {
            return Result.failed();
        }

        Map<String, Integer> prices = new LinkedHashMap<>();
        for (String fragment : FRAGMENT_SEPARATOR.split(guidance.trim(), -1)) {
            Matcher matcher = PAIR.matcher(fragment);
            if (!matcher.matches()) {
                return Result.failed();
            }
            String grade = matcher.group(1).trim();
            if (grade.isEmpty()) {
                return Result.failed();
            }

            int price;
            try {
                price = Integer.parseInt(matcher.group(2).replace(",", ""));
            } catch (NumberFormatException e) {
                return Result.failed();
            }

            Integer previous = prices.putIfAbsent(grade, price);
            if (previous != null && previous != price) {
                return Result.failed();
            }
        }
        return prices.isEmpty() ? Result.failed() : new Result(true, Map.copyOf(prices));
    }

    public record Result(boolean parsed, Map<String, Integer> prices) {
        public Result {
            prices = Map.copyOf(prices);
        }

        public static Result failed() {
            return new Result(false, Map.of());
        }
    }
}
