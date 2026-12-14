#!/usr/bin/env python3
"""Generate the per-door OG cards (1200x630) for the v1.16.04 landing
doors, in the house style shared with make_og_seo_v160.py: navy bg,
layered wave rings, bold white title, light-blue subtitle, mint
freeseak.com, trust pills. One card per landing door, from the door
registry (title auto-shrinks to fit, the subtitle is the door's short).

Outputs: public/doors/<slug>.png for every live landing door.
"""
import os
import re

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
BG = (15, 42, 82)
RING1 = (13, 35, 69)
RING2 = (18, 58, 87)
RING3 = (24, 70, 108)
FIN1 = (27, 74, 115)
FIN2 = (36, 85, 127)
TITLE = (255, 255, 255)
SUB = (169, 195, 233)
MINT = (53, 208, 160)
PILL_BORDER = (95, 136, 196)
PILL_TEXT = (220, 232, 248)

FONT_DIR = "/usr/share/fonts/truetype/dejavu/"
SITE_FONT = ImageFont.truetype(FONT_DIR + "DejaVuSans-Bold.ttf", 30)
PILL_FONT = ImageFont.truetype(FONT_DIR + "DejaVuSans.ttf", 26)

DOORS_FILE = "src/lib/doors.ts"


def landing_doors():
    """parse the registry: live landing doors (slug, title, short)."""
    src = open(DOORS_FILE, encoding="utf-8").read()
    doors = []
    blocks = [m.group(0) for m in re.finditer(r"\{\s*id: \"([^\"]+)\",[\s\S]*?\n  \},", src)]
    for b in blocks:
        if 'type: "landing"' not in b or 'status: "live"' not in b:
            continue
        slug = re.search(r'slug: "([^"]+)"', b)
        title = re.search(r'title: "([^"]+)"', b)
        short = re.search(r'short:\s*\n?\s*"([^"]+)"', b) or re.search(r'short: "([^"]+)"', b)
        if slug and title and short:
            doors.append((slug.group(1), title.group(1), short.group(1)))
    return doors


def title_font_for(size):
    return ImageFont.truetype(FONT_DIR + "DejaVuSans-Bold.ttf", size)


def draw_card(path, title, subtitle):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    # the layered rings, right side
    cx, cy = W + 130, H // 2
    for r, col in [(330, RING1), (250, RING2), (170, RING3)]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
    # the shark fin
    d.polygon([(W - 120, H), (W - 40, H - 300), (W + 60, H)], fill=FIN1)
    d.polygon([(W - 60, H), (W + 10, H - 190), (W + 90, H)], fill=FIN2)

    # the title, shrinking to fit the 760px column
    size = 54
    while size > 30:
        f = title_font_for(size)
        if d.textlength(title, font=f) <= 760:
            break
        size -= 2
    d.text((70, 120), title, font=f, fill=TITLE)

    # the subtitle, wrapped at ~62 chars per line, max 3 lines
    words = subtitle.split()
    lines, line = [], ""
    for w_ in words:
        if len(line) + len(w_) + 1 <= 62:
            line = f"{line} {w_}".strip()
        else:
            lines.append(line)
            line = w_
    if line:
        lines.append(line)
    sub = ImageFont.truetype(FONT_DIR + "DejaVuSans.ttf", 30)
    y = 120 + size + 26
    for ln in lines[:3]:
        d.text((70, y), ln, font=sub, fill=SUB)
        y += 42

    # the mint brand
    d.text((70, H - 96), "freeseak.com", font=SITE_FONT, fill=MINT)

    # the trust pills
    pills = ["No upload", "Free forever", "In your browser"]
    x = 70
    for p in pills:
        wpx = d.textlength(p, font=PILL_FONT)
        d.rounded_rectangle([x, H - 52, x + wpx + 34, H - 8], radius=16, outline=PILL_BORDER, width=2)
        d.text((x + 17, H - 44), p, font=PILL_FONT, fill=PILL_TEXT)
        x += wpx + 52

    img.save(path, "PNG")
    return os.path.getsize(path)


def main():
    os.makedirs("public/doors", exist_ok=True)
    total = 0
    for slug, title, short in landing_doors():
        size = draw_card(f"public/doors/{slug}.png", title, short)
        total += 1
        print(f"  public/doors/{slug}.png  {size//1024} KB  · {title[:48]}")
    print(f"{total} door OG cards generated")


if __name__ == "__main__":
    main()
