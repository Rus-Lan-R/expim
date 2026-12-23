#!/usr/bin/env bash
# Installed independently of the release as the deploy key's only allowed command.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
revision=${SSH_ORIGINAL_COMMAND:-}
if [[ ! "$revision" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Expected a commit SHA" >&2
  exit 64
fi

exec 9>.deploy.lock
flock -w 90 9
stage=$(mktemp -d .stage.XXXXXXXX)
trap 'rm -rf "$stage"' EXIT
git clone --quiet --depth 1 --single-branch --branch main --no-tags \
  https://github.com/Rus-Lan-R/expim.git "$stage/src"
if [[ $(git -C "$stage/src" rev-parse HEAD) != "$revision" ]]; then
  echo "This commit is no longer at the tip of main" >&2
  exit 1
fi

if [[ ! -d releases/$revision ]]; then
  mkdir "$stage/app"
  git -C "$stage/src" archive HEAD server.mjs server public package.json | tar -xf - -C "$stage/app"
  mv "$stage/app" "releases/$revision"
fi

export APP_USER="$(id -u):$(id -g)"
start() {
  REVISION="$1" docker compose -f compose.yaml up -d --wait --wait-timeout 75
}
check_public() {
  local site=https://expim-demo.warnify.org
  for attempt in {1..10}; do
    if curl -fsS --max-time 8 "$site/healthz" |
      python3 -c 'import json,sys; sys.exit(json.load(sys.stdin)["revision"] != sys.argv[1])' "$1" &&
      curl -fsS --max-time 8 "$site/api/report" |
      python3 -c 'import json,sys; sys.exit(sum(s["profit"] for s in json.load(sys.stdin)["sales"]) != 161000)'; then
      return 0
    fi
    sleep 3
  done
  return 1
}

previous=$(cat current 2>/dev/null || true)
if start "$revision" && check_public "$revision"; then
  printf '%s\n' "$revision" > "$stage/current"
  mv "$stage/current" current
  echo "Published $revision"
else
  if [[ "$previous" =~ ^[0-9a-f]{40}$ && "$previous" != "$revision" && -d releases/$previous ]]; then
    echo "Restoring $previous" >&2
    start "$previous" && check_public "$previous"
  fi
  exit 1
fi

# Keep the previous release for rollback. SQLite data lives outside releases/.
for dir in releases/*; do
  if [[ "$dir" =~ ^releases/[0-9a-f]{40}$ && "$dir" != "releases/$revision" && "$dir" != "releases/$previous" ]]; then
    rm -rf -- "$dir"
  fi
done
