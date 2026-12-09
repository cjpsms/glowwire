#!/bin/sh
# Joins src/ parts into the single-file game index.html
cd "$(dirname "$0")"
{
  cat src/00-head.html
  echo '<script type="module">'
  for f in src/*.js; do echo "// ===== $(basename "$f") ====="; cat "$f"; done
  echo '</script>'
  cat src/99-tail.html
} > index.html
echo "built index.html ($(wc -c < index.html) bytes)"
