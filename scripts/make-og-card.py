#!/usr/bin/env python3
"""
Social card (spec section 14): a 1200 x 630 JPEG screenshot of the finished
home page in the dark theme, after the intro.

    npm run build && npm start      # in another terminal
    python3 scripts/make-og-card.py [http://localhost:3000]

Needs: pip install playwright pillow && playwright install chromium
"""
import io
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=2, color_scheme="dark")
    page.goto(URL + "/", wait_until="networkidle")
    page.wait_for_function("!document.documentElement.hasAttribute('data-signature-intro')", timeout=10000)
    page.wait_for_function("document.querySelector('figure canvas')?.dataset.visible === 'true'", timeout=10000)
    page.wait_for_timeout(1200)  # the domain suffix and the ASCII art finish fading in
    png = page.screenshot()
    browser.close()

Image.open(io.BytesIO(png)).convert("RGB").resize((1200, 630), Image.LANCZOS).save(
    ROOT / "public/og-card.jpg", "JPEG", quality=88, optimize=True, progressive=True
)
print("Wrote public/og-card.jpg")
