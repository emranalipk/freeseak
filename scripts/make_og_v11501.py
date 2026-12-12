#!/usr/bin/env python3
"""Generate the five v1.15.01 OG cards (1200x630) in the house style —
the same visual language as make_og_seo_v160.py (navy bg, wave rings,
fin, white title, light-blue subtitle, mint freeseak.com, trust pills).

Outputs:
  public/og/tone-image.png
  public/og/retouch-image.png
  public/og/privacy-guard.png
  public/og/passport-photo.png
  public/og/batch-image.png
"""
import os

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
BG = (15, 42, 82)        # #0F2A52
RING1 = (13, 35, 69)
RING2 = (18, 58, 87)
RING3 = (24, 70, 108)
FIN1 = (27, 74, 115)
FIN2 = (36, 85, 127)
TITLE = (255, 255, 255)
SUB = (169, 195, 233)    # #A9C3E9
MINT = (53, 208, 160)    # #35D0A0
PILL_BORDER = (95, 136, 196)
PILL_TEXT = (220, 232, 248)

FONT_DIR = "/usr/share/fonts/truetype/dejavu/"
SITE_FONT = ImageFont.truetype(FONT_DIR + "DejaVuSans-Bold.ttf", 30)
SUB_FONT = ImageFont.truetype(FONT_DIR + "DejaVuSans.ttf", 33)
PILL_FONT = ImageFont.truetype(FONT_DIR + "DejaVuSans.ttf", 26)

CARDS = [
    ("tone-image.png", "Curves & Levels",
     "Histogram-driven tone, pro darkroom control"),
    ("retouch-image.png", "Retouch Photo",
     "Blur, clone, sharpen, desaturate — brush by brush"),
    ("privacy-guard.png", "Photo Privacy Guard",
     "GPS & EXIF revealed, then redacted for good"),
    ("passport-photo.png", "Passport Photo Maker",
     "Official sizes at 300 DPI + print sheet"),
    ("batch-image.png", "Batch Image Tools",
     "One recipe, many photos, one zip"),
]


def make_card(filename: str, title: str, subtitle: str) -> None:
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)

    for cx, cy, r, col in [
        (1290, 260, 760, RING1),
        (1260, 290, 640, RING2),
        (1230, 320, 530, RING3),
    ]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)

    d.polygon([(700, 30), (960, 330), (560, 330)], fill=FIN1)
    d.polygon([(860, 170), (1050, 400), (760, 400)], fill=FIN2)
    d.ellipse([900, 470, 930, 500], fill=BG)

    size = 74
    f_title = ImageFont.truetype(FONT_DIR + "DejaVuSans-Bold.ttf", size)
    while d.textlength(title, font=f_title) > 1000 and size > 40:
        size -= 2
        f_title = ImageFont.truetype(FONT_DIR + "DejaVuSans-Bold.ttf", size)
    d.text((92, 66), title, font=f_title, fill=TITLE)
    d.text((94, 178), subtitle, font=SUB_FONT, fill=SUB)
    d.text((94, 268), "freeseak.com", font=SITE_FONT, fill=MINT)

    pills = ["100% free", "No sign-up", "Files never uploaded"]
    x = 92
    y = 430
    pad_x, pad_y = 26, 14
    for label in pills:
        tw = d.textlength(label, font=PILL_FONT)
        box = [x, y, x + tw + 2 * pad_x, y + 26 + 2 * pad_y]
        d.rounded_rectangle(
            box, radius=(26 + 2 * pad_y) // 2, outline=PILL_BORDER, width=3
        )
        d.text((x + pad_x, y + pad_y - 2), label, font=PILL_FONT,
               fill=PILL_TEXT)
        x = box[2] + 18

    out = os.path.join(os.path.dirname(__file__), "..", "public", "og",
                       filename)
    im.save(out, "PNG")
    print(f"wrote {os.path.normpath(out)}")


for fname, ttl, sub in CARDS:
    make_card(fname, ttl, sub)
