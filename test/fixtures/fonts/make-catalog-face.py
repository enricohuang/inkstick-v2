"""Build an original geometric CFF test face with fontTools 4.62.1."""
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen


glyphs = {
    ".notdef": (520, [(80, 0), (350, 0), (350, 500), (80, 500)]),
    "space": (260, []),
    "R": (710, [(30, 0), (210, 670), (650, 670), (500, 290),
                (630, 0), (470, 0), (340, 270), (270, 270), (180, 0)]),
    "i": (290, [(30, 0), (140, 475), (265, 475), (155, 0)]),
}


def outline(advance, points):
    pen = T2CharStringPen(advance, None)
    if points:
        pen.moveTo(points[0])
        for point in points[1:]:
            pen.lineTo(point)
        pen.closePath()
    return pen.getCharString()


font = FontBuilder(1000, isTTF=False)
font.setupGlyphOrder(list(glyphs))
font.setupCharacterMap({32: "space", 82: "R", 105: "i"})
font.setupCFF("SampleCatalog-Italic", {"FullName": "Sample Catalog Italic"},
              {name: outline(*glyph) for name, glyph in glyphs.items()}, {})
font.setupHorizontalMetrics({name: (advance, points[0][0] if points else 0)
                             for name, (advance, points) in glyphs.items()})
font.setupHorizontalHeader(ascent=820, descent=-220)
font.setupNameTable({
    "familyName": "Sample Catalog",
    "styleName": "Italic",
    "uniqueFontIdentifier": "Inkstick fixture 1 Sample Catalog Italic",
    "fullName": "Sample Catalog Italic",
    "psName": "SampleCatalog-Italic",
    "copyright": "Copyright 2026 Inkstick contributors",
    "licenseDescription": "Distributed under the Inkstick project MIT License.",
})
font.setupOS2(usWeightClass=650, fsSelection=1, sTypoAscender=820,
              sTypoDescender=-220, usWinAscent=820, usWinDescent=220)
font.setupPost(italicAngle=-12)
font.font["head"].macStyle = 2
font.font["head"].created = font.font["head"].modified = 3880617600
font.font.recalcTimestamp = False
font.save(Path(__file__).with_name("sample-catalog.otf"))
