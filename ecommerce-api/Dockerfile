# ---------- Build stage ----------
FROM maven:3-eclipse-temurin-27 AS build
WORKDIR /app

COPY pom.xml .
COPY src ./src

RUN mvn -B -DskipTests clean package

# ---------- Runtime stage ----------
# Ubuntu 24.04 LTS (noble) is the supported Temurin JRE base, without extra
# OS tooling such as pebble that shipped on the rolling Ubuntu base.
FROM eclipse-temurin:21-jre-noble AS runtime
WORKDIR /app

RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system spring \
    && useradd --system --gid spring spring

COPY --from=build /app/target/ecommerce-api-*.jar app.jar

USER spring:spring

EXPOSE 8080

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "/app/app.jar"]
