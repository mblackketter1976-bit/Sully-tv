#!/usr/bin/env bash
# Publish the schedule and its matching channel index together, or not at all.
# Other bots push to the same branch, so rebase and retry. Never force-push.
set -euo pipefail
branch="${1:-main}"
git add data/tv-guide.json data/channel-index.json
if git diff --cached --quiet; then echo "Nothing new to publish"; exit 0; fi
python3 scripts/build_channel_index.py --check
git commit -q -m "Refresh sourced TV Guide program listings"
for attempt in 1 2 3 4 5; do
  git fetch -q origin "$branch"
  if ! git rebase -q FETCH_HEAD; then
    git rebase --abort || true
    echo "::error::The schedule conflicts with a newer commit. Nothing was published."; exit 1
  fi
  # A link approved meanwhile may need a channel this index lacks. Stop instead of publishing a mismatch.
  if ! python3 scripts/build_channel_index.py --check; then
    echo "::error::The channel index no longer matches the branch. Nothing was published."; exit 1
  fi
  if git push -q origin "HEAD:$branch"; then echo "Published on attempt $attempt"; exit 0; fi
  sleep "${PUBLISH_RETRY_SECONDS:-$((attempt * 3))}"
done
echo "::error::Could not publish after 5 attempts."; exit 1
