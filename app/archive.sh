#!/bin/bash
# Adds the files in ../data/seal to the branch "archive" without downloading what is already there. Usage: archive.sh <data folder> <repository address>
set -euo pipefail
D=$(cd "$1" && pwd); URL=$2; [ -d "$D/seal" ] || exit 0
W=$(mktemp -d); cd "$W"; git init -q; git config user.name "swiss wind"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"; git remote add origin "$URL"
code=0; git ls-remote --exit-code origin refs/heads/archive >/dev/null || code=$?
P=""; if [ "$code" = 0 ]; then git fetch -q --depth 1 --filter=blob:none origin archive; P=$(git rev-parse FETCH_HEAD); git read-tree "$P"; elif [ "$code" != 2 ]; then exit 1; fi
cd "$D/seal"; n=0
while IFS= read -r -d '' f; do f=${f#./}
  case "$f" in stations.csv|README.md) t=$f; h=$(git --git-dir="$W/.git" hash-object -w "$f");; *) t=$f.xz; h=$(xz -9e -c "$f" | git --git-dir="$W/.git" hash-object -w --stdin);; esac
  # a finished day is never overwritten: a second version gets its own name
  if [ "$t" != stations.csv ] && [ "$t" != README.md ] && git --git-dir="$W/.git" ls-files --cached | grep -qxF "$t"; then t="${t%.xz}.$(date -u +%s).xz"; fi
  git --git-dir="$W/.git" update-index --add --cacheinfo "100644,$h,$t"; n=$((n+1))
done < <(find . -type f -print0)
cd "$W"; T=$(git write-tree --missing-ok); C=$(git commit-tree "$T" ${P:+-p "$P"} -m "Kept $(date -u +%F): $n files")
git push -q origin "$C:refs/heads/archive"
rm -rf "$D/seal" "$W"; echo "archive: $n files added"
