# Multi-stage build — works for all four services.
# Usage:
#   docker build --build-arg SERVICE_NAME=api-gateway       -t api-gateway:latest .
#   docker build --build-arg SERVICE_NAME=order-service     -t order-service:latest .
#   docker build --build-arg SERVICE_NAME=inventory-service -t inventory-service:latest .
#   docker build --build-arg SERVICE_NAME=payment-service   -t payment-service:latest .

ARG SERVICE_NAME

# ---- Stage 1: Dependency download (cached layer) ----
FROM maven:3.9.6-eclipse-temurin-17-alpine AS deps
WORKDIR /build

# Copy parent pom + all child poms first so Maven can download deps without source
COPY pom.xml .
COPY auth-service/pom.xml      auth-service/
COPY api-gateway/pom.xml       api-gateway/
COPY order-service/pom.xml     order-service/
COPY inventory-service/pom.xml inventory-service/
COPY payment-service/pom.xml   payment-service/

ARG SERVICE_NAME
RUN mvn dependency:go-offline -pl ${SERVICE_NAME} -am -q

# ---- Stage 2: Build ----
FROM deps AS builder
ARG SERVICE_NAME
COPY ${SERVICE_NAME}/src ./${SERVICE_NAME}/src
RUN mvn package -pl ${SERVICE_NAME} -am -DskipTests -q

# ---- Stage 3: Runtime ----
FROM eclipse-temurin:17-jre-alpine AS runtime

RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser
WORKDIR /app

ARG SERVICE_NAME

COPY --from=builder --chown=appuser:appgroup \
    /build/${SERVICE_NAME}/target/*.jar app.jar

EXPOSE 8080

ENV JAVA_OPTS="-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0 \
               -Djava.security.egd=file:/dev/./urandom"

ENTRYPOINT ["sh", "-c", "java ${JAVA_OPTS} -jar app.jar"]
