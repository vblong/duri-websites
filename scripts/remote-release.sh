#!/usr/bin/env bash
# Runs on the VPS (streamed over SSH by the GitHub Actions deploy workflow).
# Usage: remote-release.sh <prepare|activate|rollback> <base-dir> <salon-slug> [release-id]
#
# Layout: <base>/<slug>/releases/<release-id>/ and <base>/<slug>/current -> releases/<release-id>
set -euo pipefail

die() { echo "error: $*" >&2; exit 1; }

cmd="${1:-}"; base="${2:-}"; slug="${3:-}"; id="${4:-}"

[[ "$cmd" =~ ^(prepare|activate|rollback)$ ]] || die "unknown command '$cmd'"
[[ "$base" == /* ]] || die "base dir must be absolute"
[[ "$slug" =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "invalid salon slug '$slug'"
if [[ "$cmd" != "rollback" ]]; then
  [[ "$id" =~ ^[A-Za-z0-9][A-Za-z0-9_-]*$ ]] || die "invalid release id '$id'"
fi

site="$base/$slug"
releases="$site/releases"
keep=5

current_id() {
  [[ -L "$site/current" ]] || return 0
  basename "$(readlink "$site/current")"
}

switch_to() {
  # Atomic: build a temporary symlink, then rename it over "current".
  ln -sfn "releases/$1" "$site/current.tmp"
  mv -T "$site/current.tmp" "$site/current"
  echo "current -> releases/$1"
}

case "$cmd" in
  prepare)
    mkdir -p "$releases/$id"
    ;;

  activate)
    [[ -f "$releases/$id/index.html" ]] || die "release $id has no index.html; not activating"
    switch_to "$id"
    # Keep the newest releases and never delete the active one.
    active="$(current_id)"
    mapfile -t stale < <(ls -1 "$releases" | sort -r | tail -n +$((keep + 1)))
    for r in "${stale[@]}"; do
      [[ "$r" == "$active" ]] || rm -rf -- "${releases:?}/$r"
    done
    ;;

  rollback)
    active="$(current_id)"
    [[ -n "$active" ]] || die "no active release for $slug"
    previous=""
    while IFS= read -r r; do
      [[ "$r" == "$active" ]] && break
      previous="$r"
    done < <(ls -1 "$releases" | sort)
    [[ -n "$previous" ]] || die "no release older than $active"
    [[ -f "$releases/$previous/index.html" ]] || die "release $previous is incomplete"
    switch_to "$previous"
    ;;
esac
