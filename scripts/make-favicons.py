#!/usr/bin/env python3
"""
Favicon set (spec section 14): a "K" monogram set in Anonymous Pro, light on
the badge's dark tile.

    python3 scripts/make-favicons.py

Writes public/favicon.ico (16 + 32 + 48), favicon-16x16.png, favicon-32x32.png,
apple-touch-icon.png (180), android-chrome-192x192.png and -512x512.png.
"""
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts/.cache"
FONT = CACHE / "AnonymousPro-Regular.ttf"
FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/anonymouspro/AnonymousPro-Regular.ttf"
LETTER = "K"
INK = (232, 232, 232)   # #e8e8e8
TILE = (37, 37, 37)     # #252525


def render(size: int) -> Image.Image:
    scale = 4  # supersample
    s = size * scale
    image = Image.new("RGB", (s, s), TILE)
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype(str(FONT), int(s * 0.78))
    left, top, right, bottom = draw.textbbox((0, 0), LETTER, font=font)
    x = (s - (right - left)) / 2 - left
    y = (s - (bottom - top)) / 2 - top
    draw.text((x, y), LETTER, font=font, fill=INK)
    return image.resize((size, size), Image.LANCZOS)


def main():
    if not FONT.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(FONT_URL, FONT)
    public = ROOT / "public"
    for name, size in [("favicon-16x16.png", 16), ("favicon-32x32.png", 32), ("apple-touch-icon.png", 180),
                       ("android-chrome-192x192.png", 192), ("android-chrome-512x512.png", 512)]:
        render(size).save(public / name)
    render(48).save(public / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print("favicons written to public/")


if __name__ == "__main__":
    main()
