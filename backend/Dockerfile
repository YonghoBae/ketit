# 빌드는 컨테이너 안에서 한다. 서버에 JDK도 Gradle도 깔지 않기 위해서다.
# 테스트는 Testcontainers가 별도 MySQL을 띄우므로 이미지 빌드에서는 돌리지 않는다
# (backend-spring-convention.md §8). 테스트는 배포 전 사람이 로컬에서 돌린다.
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
# 래퍼와 의존성 선언만 먼저 넣어 Gradle 배포본·의존성 레이어를 캐시한다.
COPY gradlew settings.gradle build.gradle ./
COPY gradle gradle
RUN ./gradlew --no-daemon dependencies || true
COPY src src
RUN ./gradlew --no-daemon -x test bootJar

FROM eclipse-temurin:21-jre
WORKDIR /app
# 증빙(GETIT_EVIDENCE_ROOT)과 채팅 이미지(CHAT_IMAGE_DIR)의 기본 상대 경로가 ./data 밑이라
# 작업 디렉터리를 /app으로 고정하고 /app/data를 볼륨으로 받는다.
COPY --from=build /src/build/libs/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
