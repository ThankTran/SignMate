#!/usr/bin/env bash
# Run after the reviewed PR has been merged into main.
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(git branch --show-current)" = main || { echo 'Switch to main before deploying.' >&2; exit 1; }
git diff --quiet && git diff --cached --quiet || { echo 'Commit tracked changes before deploying.' >&2; exit 1; }
git pull --ff-only origin main

# Video datasets are deliberately excluded from Git and Docker images.
# Prepare them on the host, where Compose mounts them read-only into VSL.
python3 fast-api-trans-vsl/scripts/download_kaggle_dataset.py --lessons
python3 fast-api-trans-vsl/scripts/download_kaggle_dataset.py --lessons --check

cd backend
./dc build frontend
./dc up -d --no-deps --force-recreate --wait --wait-timeout 120 frontend vsl
./dc ps
echo "Deployed $(git rev-parse HEAD) with lesson media ready."
