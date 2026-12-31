#!/usr/bin/env bash
# Build frontend lalu binary Rust (frontend ikut tertanam di dalam binary).
set -euo pipefail
cd "$(dirname "$0")"
(cd web && npm ci && npm run build)
cargo build --release
echo "Selesai: target/release/kubiku-games"
