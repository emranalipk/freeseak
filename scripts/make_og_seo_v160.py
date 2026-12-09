#!/usr/bin/env python3
"""Generate the six v1.6.0 OG cards (1200x630) in the house style:
navy bg, layered wave rings + shark fin on the right, bold white title,
light-blue subtitle, mint freeseak.com, three trust pills.

Outputs:
  public/og/wifi-qr-code-generator.png
  public/og/qr-code-menu-generator.png
  public/og/wedding-qr-code-generator.png
  public/og/vcard-qr-code-generator.png
  public/og/event-qr-code-generator.png
  public/og/guide-animated-qr.png

Same visual language as make_og_qr_scanner.py; titles auto-shrink to fit.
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
    ("wifi-qr-code-generator.png", "Wi-Fi QR Code Generator",
     "Guests join with one scan — free, forever"),
    ("qr-code-menu-generator.png", "QR Code Menu Generator",
     "Static menu codes that never expire"),
    ("wedding-qr-code-generator.png", "Wedding QR Code Generator",
     "RSVP, registry, guest Wi-Fi & photo albums"),
    ("vcard-qr-code-generator.png", "vCard QR Code Generator",
     "One scan saves your contact card"),
    ("event-qr-code-generator.png", "Event QR Code Generator",
     "Posters, tickets, schedules & guest Wi-Fi"),
    ("guide-animated-qr.png", "How Animated QR Codes Work",
     "A GIF encoder, built from scratch"),
]


def make_card(filename: str, title: str, subtitle: str) -> None:
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)

    # layered wave rings sweeping in from the right edge
    for cx, cy, r, col in [
        (1290, 260, 760, RING1),
        (1260, 290, 640, RING2),
        (1230, 320, 530, RING3),
    ]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)

    # stylised shark fin + second fin + eye dot
    d.polygon([(700, 30), (960, 330), (560, 330)], fill=FIN1)
    d.polygon([(860, 170), (1050, 400), (760, 400)], fill=FIN2)
    d.ellipse([900, 470, 930, 500], fill=BG)

    # title — auto-shrink to fit the left column (max ~1000 px wide)
    size = 74
    f_title = ImageFont.truetype(FONT_DIR + "DejaVuSans-Bold.ttf", size)
    while d.textlength(title, font=f_title) > 1000 and size > 40:
        size -= 2
        f_title = ImageFont.truetype(FONT_DIR + "DejaVuSans-Bold.ttf", size)
    d.text((92, 66), title, font=f_title, fill=TITLE)
    d.text((94, 178), subtitle, font=SUB_FONT, fill=SUB)
    d.text((94, 268), "freeseak.com", font=SITE_FONT, fill=MINT)

    # trust pills along the bottom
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
