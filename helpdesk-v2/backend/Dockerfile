FROM rust:1.89-slim AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y pkg-config libssl-dev && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock* ./
COPY src ./src
COPY migrations ./migrations
COPY assets ./assets
RUN cargo build --release

FROM debian:bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y ca-certificates && rm -rf /var/lib/apt/lists/* \
    && useradd -r -s /bin/false helpdesk \
    && mkdir -p /app/uploads && chown -R helpdesk:helpdesk /app
COPY --from=builder /app/target/release/helpdesk_backend /app/helpdesk_backend
COPY --from=builder /app/migrations /app/migrations
USER helpdesk
EXPOSE 8080
CMD ["/app/helpdesk_backend"]
