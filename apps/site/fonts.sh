#!/bin/sh
# Run sh apps/site/fonts.sh with uv, or set FONTTOOLS_BIN to a local fonttools 4.69.1 bin directory.
# The Worker caches fonts for a year. Change the version in styles.css and layout.mjs too.
set -eu
TEXT='U+0020-007E,U+00A0-00FF,U+2013,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026'
MONO="$TEXT,U+203A,U+2190-2193,U+21B5,U+21E5,U+21E7,U+224B,U+2303,U+2318,U+2325,U+2500-259F,U+25B8,U+25BE,U+25C6-25C7,U+25CB,U+25CE-25CF,U+25D4,U+2668,U+2713,U+2756,U+276F,U+2800-28FF"
cd "$(dirname "$0")"
tool() {
  if [ -n "${FONTTOOLS_BIN:-}" ]; then "$FONTTOOLS_BIN/$@"
  else uvx --quiet --from 'fonttools[woff]==4.69.1' "$@"
  fi
}
subset() {
  tool pyftsubset "../web/public/fonts/$1.woff2" --output-file="public/fonts/$2.woff2" \
    --flavor=woff2 --unicodes="$3" --layout-features="$4" --no-hinting --desubroutinize
}
subset OpenMonoNerd-Regular mono-3 "$MONO" ''
subset OpenMonoNerd-Bold mono-bold-3 "$MONO" ''
subset IBMPlexSans-Regular-Latin1 sans-1 "$TEXT" kern,liga,mark
subset IBMPlexSans-Bold-Latin1 sans-bold-1 "$TEXT" kern,liga,mark

# OpenMono lacks the mission and prompt signs. Keep both at one cell so a
# platform fallback font can't push the preview into the next column.
tool python - <<'PY'
from fontTools.ttLib import TTFont
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from pathlib import Path
import re

frames = ''.join(path.read_text() for path in Path('terminal').glob('*.ansi'))
chars = set(re.sub(r'\x1b\[[\d;]*m|\n', '', frames.replace('♨︎', '♨')))
for path in Path('public/fonts').glob('mono*-3.woff2'):
    font = TTFont(path, recalcTimestamp=False)
    cmap = font.getBestCmap()
    cell = font['hmtx'][cmap[32]][0]
    def add(code, pen, left):
        name = f'uni{code:04X}'
        font['glyf'][name] = pen.glyph()
        font['hmtx'][name] = (cell, left)
        for table in font['cmap'].tables:
            if table.isUnicode():
                table.cmap[code] = name

    if 0x2756 not in cmap:
        diamond = font.getGlyphSet()[cmap[0x25c6]]
        pen = TTGlyphPen(None)
        for x, y in [(0, 152), (0, -152), (-152, 0), (152, 0)]:
            diamond.draw(TransformPen(pen, (.5, 0, 0, .5, 150 + x, 170 + y)))
        add(0x2756, pen, 24)
    if 0x2668 not in cmap:
        pen = TTGlyphPen(None)
        # Three plumes above an open oval. Coordinates are in font units.
        stroke = 80 if 'bold' in path.name else 56
        for x, y in [(156, 608), (300, 686), (444, 608)]:
            pen.moveTo((x, 207))
            pen.qCurveTo((x + 18, 311), (x - 29, 401))
            pen.qCurveTo((x - 103, 535), (x + 17, y))
            pen.qCurveTo((x - 66 + stroke, 505), (x + stroke - 23, 421))
            pen.qCurveTo((x + 94, 300), (x, 207))
            pen.closePath()
        pen.moveTo((116, 251))
        pen.qCurveTo((40, 91), (300, 91))
        pen.qCurveTo((560, 91), (484, 251))
        pen.qCurveTo((574, 204), (574, 147))
        pen.qCurveTo((574, 91 - stroke), (300, 91 - stroke))
        pen.qCurveTo((26, 91 - stroke), (26, 147))
        pen.qCurveTo((26, 204), (116, 251))
        pen.closePath()
        add(0x2668, pen, 26)
    font.save(path)
    font = TTFont(path)
    cmap = font.getBestCmap()
    for char in chars:
        if ord(char) not in cmap or font['hmtx'][cmap[ord(char)]][0] != cell:
            raise ValueError(f'{path} needs {char} at one cell wide')
PY
wc -c public/fonts/*.woff2
