// GETIT 배포 파이프라인. 손배포(S15P21B105-103)에서 검증한 명령을 그대로 옮긴 것이다.
//
// Jenkins는 컨테이너 안에서 돌지만 호스트의 docker socket과 docker CLI를 마운트받아
// 이미지 빌드와 기동을 호스트 데몬에서 한다. 그래서 경로 규칙이 하나 있다 —
// compose의 상대 볼륨 경로(./nginx.conf, ./web)는 docker 데몬이 해석하므로 배포
// 디렉터리를 컨테이너 안에서도 호스트와 같은 경로(/home/ubuntu/getit)로 본다.
//
// 테스트는 여기서 돌리지 않는다. Testcontainers가 테스트마다 MySQL을 띄우는데 socket
// 공유 방식에서는 주소가 어긋난다. 리포 규약대로 사람이 돌리고 MR 본문에 적는다
// (docs/conventions/git-convention.md).
pipeline {
    agent any

    options {
        timestamps()
        // 배포는 겹치면 안 된다. 두 빌드가 같은 compose 프로젝트를 동시에 바꾼다.
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
        timeout(time: 30, unit: 'MINUTES')
    }

    environment {
        // 호스트와 컨테이너에서 같은 경로여야 한다. 위 주석의 이유.
        DEPLOY_DIR = '/home/ubuntu/getit'
        // 워크스페이스를 호스트 경로로 옮긴 값. 여기서 띄우는 node 컨테이너의 볼륨은
        // 데몬이 해석하므로 컨테이너 안의 경로(/var/jenkins_home/...)로는 마운트되지 않는다.
        WORKSPACE_ON_HOST = "${env.WORKSPACE.replace('/var/jenkins_home', '/home/ubuntu/jenkins-data')}"
    }

    stages {
        stage('프론트엔드 빌드') {
            steps {
                // 서버에 node를 설치하지 않는다. 목업 스위치를 끄고 API_BASE_URL을 비워
                // 같은 오리진으로 호출하게 만든다(nginx가 /api를 프록시한다).
                sh '''
                    docker run --rm \
                      --user 1000:1000 \
                      -e npm_config_cache=/tmp/.npm \
                      -e VITE_API_BASE_URL= \
                      -e VITE_USE_MOCK_API=false \
                      -v "${WORKSPACE_ON_HOST}/frontend":/app \
                      -w /app \
                      node:22-alpine \
                      sh -c "npm ci && npm run build"
                '''
            }
        }

        stage('백엔드 테스트') {
            steps {
                // Testcontainers가 테스트마다 MySQL을 띄운다. Jenkins가 컨테이너 안에 있어서
                // 두 가지가 필요했다.
                //
                //   1) --network host — 없으면 Ryuk이 172.17.0.1:32768에 못 붙는다. 컨테이너가
                //      호스트의 게시 포트로 되돌아오는 경로를 ufw가 막기 때문이다. 방화벽을
                //      열어 주는 대신 네트워크를 호스트와 공유해 localhost로 닿게 한다.
                //   2) docker socket — 테스트가 스스로 MySQL 컨테이너를 띄운다.
                //
                // Gradle 배포본과 의존성은 이름 있는 볼륨에 캐시한다. 첫 실행만 느리다.
                //
                // 재시도를 두지 않는다. 실패는 실패로 남겨 배포를 막는다 — 플래키 테스트를
                // 재시도로 덮으면 진짜 회귀도 같이 덮인다. 유일하게 흔들렸던
                // OfferConcurrencyTest는 S15P21B105-105에서 기대값을 고쳤다.
                sh '''
                    docker run --rm \
                      --network host \
                      -v /var/run/docker.sock:/var/run/docker.sock \
                      -v "${WORKSPACE_ON_HOST}/backend":/src \
                      -v getit-gradle-cache:/gradle-home \
                      -w /src \
                      -e GRADLE_USER_HOME=/gradle-home \
                      eclipse-temurin:21-jdk \
                      ./gradlew --no-daemon cleanTest test
                '''
            }
            post {
                always {
                    junit allowEmptyResults: true,
                          testResults: 'backend/build/test-results/test/*.xml'
                }
            }
        }

        stage('배포 파일 동기화') {
            steps {
                // rsync가 Jenkins 이미지에 없어서 tar로 옮긴다. build·.gradle은 이미지
                // 빌드가 컨테이너 안에서 다시 만들므로 보내지 않는다.
                sh '''
                    set -e
                    rm -rf "${DEPLOY_DIR}/backend"
                    mkdir -p "${DEPLOY_DIR}/backend"
                    tar -c --exclude=./build --exclude=./.gradle --exclude=./data \
                        --exclude=./.env -C backend . | tar -x -C "${DEPLOY_DIR}/backend"

                    # deploy/.env는 서버에만 있는 실제 키다. 절대 덮어쓰지 않는다.
                    mkdir -p "${DEPLOY_DIR}/deploy"
                    cp deploy/docker-compose.yml deploy/nginx.conf deploy/.env.example \
                       "${DEPLOY_DIR}/deploy/"

                    # web 디렉터리는 지우지 않고 내용만 비운다. nginx 컨테이너가 이 디렉터리를
                    # 바인드 마운트로 붙잡고 있어서, 디렉터리를 삭제·재생성하면 컨테이너는
                    # 사라진 옛 inode를 계속 보게 되고 빈 디렉터리를 서빙해 403이 된다
                    # (실제로 빌드 4에서 그렇게 됐다. nginx 재시작으로 복구했다).
                    mkdir -p "${DEPLOY_DIR}/deploy/web"
                    find "${DEPLOY_DIR}/deploy/web" -mindepth 1 -delete
                    cp -r frontend/dist/. "${DEPLOY_DIR}/deploy/web/"
                '''
            }
        }

        stage('컨테이너 기동') {
            steps {
                // .env가 없으면 여기서 멈추는 편이 낫다. 없는 채로 올리면 DB 비밀번호가
                // 빈 값이 되어 MySQL이 새 자격증명으로 뜨고, 그때부터 백엔드가 붙지 못한다.
                sh '''
                    set -e
                    test -f "${DEPLOY_DIR}/deploy/.env" \
                      || { echo "deploy/.env가 없다. 서버에서 먼저 만든다."; exit 1; }
                    cd "${DEPLOY_DIR}/deploy"
                    docker compose --env-file .env up -d --build
                '''
            }
        }

        stage('점검') {
            steps {
                // 컨테이너가 떴다는 것과 애플리케이션이 뜬 것은 다르다. Flyway 검증이나
                // 엔티티 매핑이 어긋나면 기동 중에 죽는데, compose는 성공으로 끝난다.
                sh '''
                    set -e
                    # Jenkins 컨테이너는 배포 compose 네트워크에 없다. 컨테이너 이름으로는
                    # 못 닿으므로 공개 주소로 확인한다 — 사용자가 실제로 쓰는 경로와 같다.
                    for i in $(seq 1 40); do
                        body=$(curl -fsS -m 5 http://j15b105.p.ssafy.io/actuator/health 2>/dev/null || true)
                        case "$body" in
                            *'"status":"UP"'*) echo "health OK: $body"; exit 0 ;;
                        esac
                        sleep 5
                    done
                    echo "health 응답이 200 UP이 되지 않았다."
                    docker logs --tail 60 getit-backend
                    exit 1
                '''
            }
        }
    }

    post {
        failure {
            sh 'docker compose -f "${DEPLOY_DIR}/deploy/docker-compose.yml" ps || true'
        }
    }
}
