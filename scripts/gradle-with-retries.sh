#!/usr/bin/env bash
# Retry Android Gradle tasks only when Maven/network failures are transient.
# Gradle's local dependency cache is retained between attempts on the runner.
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <gradle-task> [gradle-args...]" >&2
  exit 2
fi

TASK="$1"
shift
GRADLE_BIN="${GRADLE_BIN:-android/gradlew}"
MAX_ATTEMPTS="${GRADLE_RETRY_ATTEMPTS:-5}"
BASE_DELAY="${GRADLE_RETRY_BASE_DELAY_SECONDS:-20}"

for ((attempt = 1; attempt <= MAX_ATTEMPTS; attempt++)); do
  LOG_FILE="$(mktemp "${RUNNER_TEMP:-/tmp}/aurora-gradle.XXXXXX.log")"
  echo "Running Gradle task '$TASK' (attempt $attempt/$MAX_ATTEMPTS)."

  set +e
  "$GRADLE_BIN" -p android "$TASK" --no-daemon "$@" 2>&1 | tee "$LOG_FILE"
  status=${PIPESTATUS[0]}
  set -e

  if [[ "$status" -eq 0 ]]; then
    rm -f "$LOG_FILE"
    exit 0
  fi

  # Do not retry compilation/configuration errors. Retry only known transient
  # repository throttling, server errors, and network transport failures.
  if ! grep -Eiq \
    'status code 429|HTTP 429|Too Many Requests|status code 5(02|03|04)|HTTP 5(02|03|04)|timed out|Read timed out|Connection reset|Temporary failure|UnknownHostException|ConnectException|No route to host' \
    "$LOG_FILE"; then
    echo "Gradle failed for a non-transient reason; not retrying." >&2
    rm -f "$LOG_FILE"
    exit "$status"
  fi

  rm -f "$LOG_FILE"
  if [[ "$attempt" -ge "$MAX_ATTEMPTS" ]]; then
    echo "Gradle exhausted $MAX_ATTEMPTS attempts after transient dependency/network failures." >&2
    exit "$status"
  fi

  delay=$((BASE_DELAY * attempt))
  echo "Transient Maven/network failure detected. Retrying in ${delay}s; cached dependencies will be reused." >&2
  sleep "$delay"
done

exit 1
