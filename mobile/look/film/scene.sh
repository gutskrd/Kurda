#!/usr/bin/env bash
# Dresses the practice server for the film and writes the walk through its lesson, LOOK_LESSON of the road.
set -euo pipefail
cd "$(dirname "$0")/../../.."
export LOOK_API=http://localhost:3000 LOOK_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres
node mobile/look/book.mjs
npx tsx mobile/look/film/scene.mts
node mobile/look/film/lesson.mjs "$LOOK_LESSON"
