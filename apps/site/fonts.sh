#!/bin/sh
# Makes the four fonts in public/fonts. Run: sh apps/site/fonts.sh   (needs uv and the network)
#
# A page may use only the characters in this list. tests/site.test.mjs names any other character.
# The Worker tells browsers to keep /fonts/* for a year, so raise VERSION when a file changes,
# and change the names in styles.css and layout.mjs.
set -eu
VERSION=1
TEXT='U+0020-007E,U+00A0-00FF,U+2013,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026'
MONO="$TEXT,U+203A,U+2190-2193,U+21E7,U+2303,U+2318,U+2325,U+2500-259F,U+25B8,U+25C6-25C7,U+25CB,U+25CF,U+2800-28FF"
cd "$(dirname "$0")"
from=../web/public/fonts
subset() {
  uvx --quiet --from 'fonttools[woff]==4.69.1' pyftsubset "$from/$1.woff2" --output-file="public/fonts/$2-$VERSION.woff2" \
    --flavor=woff2 --unicodes="$3" --layout-features="$4" --no-hinting --desubroutinize
}
subset OpenMonoNerd-Regular mono "$MONO" ''
subset OpenMonoNerd-Bold mono-bold "$MONO" ''
subset IBMPlexSans-Regular-Latin1 sans "$TEXT" kern,liga,mark
subset IBMPlexSans-Bold-Latin1 sans-bold "$TEXT" kern,liga,mark
wc -c public/fonts/*.woff2
