# 1) frontend
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# 2) binary Rust (frontend tertanam via rust-embed)
FROM rust:1-slim-trixie AS rust
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY src src
COPY seed.json ./
COPY --from=web /web/dist web/dist
# data game yang dibaca server dan browser
COPY --from=web /web/src/games/mancing.json web/src/games/mancing.json
RUN cargo build --release

# 3) runtime kecil
FROM debian:trixie-slim
COPY --from=rust /app/target/release/kubiku-games /usr/local/bin/kubiku-games
ENV ADDR=0.0.0.0:8080 DB_PATH=/data/kubiku.db
VOLUME /data
EXPOSE 8080
USER 1000:1000
CMD ["kubiku-games"]
