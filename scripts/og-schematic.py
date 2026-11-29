"""Make the site's social preview cards (1200 by 630).

An essay's card sets its line schematic beside its title. The schematic is
rendered from the site's own component (see scripts/render-schematic.mjs), so
the card always matches the page. The site's own card sets Derek's name and
what he does beside his portrait. Run from the repo root:

    python scripts/og-schematic.py

Writes public/media/blog/the-last-frontier-card.png and public/og.png.
"""
import os
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
BG_TOP, BG_BOTTOM = (19, 22, 25), (10, 12, 14)
GRID = (24, 27, 30)
WHITE, MUTED, STEEL = (245, 246, 247), (154, 166, 176), (91, 103, 114)

CARD = {
    "schematic": "last-frontier",
    "title": "The Last Frontier",
    "subtitle": "A parent\u2019s grief in the age of AI",
    "byline": "Derek Belfield  \u00b7  derekbelfield.com",
    "out": "public/media/blog/the-last-frontier-card.png",
}


# The card for the site itself: every page that has no card of its own.
SITE = {
    "portrait": "public/media/derek.png",
    "title": "Derek Belfield",
    "lines": ["Technical Program Manager", "and AI enablement"],
    "small": ["14 years in aviation, payments", "and consumer products"],
    "byline": "derekbelfield.com",
    "out": "public/og.png",
}

FONTS = "C:/Windows/Fonts/"


def ground():
    """The page's dark surface with its faint grid."""
    im = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / (H - 1)
        d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(BG_TOP, BG_BOTTOM)))
    for gx in range(0, W, 48):
        d.line([(gx, 0), (gx, H)], fill=GRID)
    for gy in range(0, H, 48):
        d.line([(0, gy), (W, gy)], fill=GRID)
    return im


def site_card():
    im = ground()
    face = Image.open(SITE["portrait"]).convert("RGBA")
    height = 540
    face = face.resize((round(face.width * height / face.height), height), Image.LANCZOS)
    im.paste(face, (W - face.width - 36, H - height), face)

    d = ImageDraw.Draw(im)
    x = 76
    d.text((x, 150), SITE["title"], font=ImageFont.truetype(FONTS + "seguisb.ttf", 78), fill=WHITE)
    y = 268
    for line in SITE["lines"]:
        d.text((x + 2, y), line, font=ImageFont.truetype(FONTS + "segoeui.ttf", 36), fill=WHITE)
        y += 48
    y += 22
    for line in SITE["small"]:
        d.text((x + 2, y), line, font=ImageFont.truetype(FONTS + "segoeui.ttf", 27), fill=MUTED)
        y += 38
    d.text((x + 2, 536), SITE["byline"], font=ImageFont.truetype(FONTS + "segoeui.ttf", 24), fill=STEEL)
    im.save(SITE["out"], optimize=True)
    print("wrote", SITE["out"], im.size)


def main():
    site_card()
    im = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / (H - 1)
        d.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(BG_TOP, BG_BOTTOM)))
    # The site's faint grid.
    for gx in range(0, W, 48):
        d.line([(gx, 0), (gx, H)], fill=GRID)
    for gy in range(0, H, 48):
        d.line([(0, gy), (W, gy)], fill=GRID)

    # The schematic, rendered by the site's component and set on the left.
    tmp = os.path.join(tempfile.mkdtemp(), "schematic.png")
    subprocess.run(["node", "scripts/render-schematic.mjs", CARD["schematic"], tmp, "740"], check=True, shell=os.name == "nt")
    art = Image.open(tmp).convert("RGBA")
    im.paste(art, (-40, (H - art.height) // 2), art)

    d = ImageDraw.Draw(im)
    fonts = "C:/Windows/Fonts/"
    title = ImageFont.truetype(fonts + "seguisb.ttf", 66)
    sub = ImageFont.truetype(fonts + "segoeui.ttf", 31)
    small = ImageFont.truetype(fonts + "segoeui.ttf", 24)
    x = 648
    d.text((x, 214), CARD["title"], font=title, fill=WHITE)
    d.text((x + 2, 306), CARD["subtitle"], font=sub, fill=MUTED)
    d.text((x + 2, 392), CARD["byline"], font=small, fill=STEEL)
    im.save(CARD["out"], optimize=True)
    print("wrote", CARD["out"], im.size)


if __name__ == "__main__":
    main()
