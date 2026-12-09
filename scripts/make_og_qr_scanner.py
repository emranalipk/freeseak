#!/usr/bin/env python3
"""Generate public/og/qr-scanner.png (1200x630) in the house OG style:
navy bg, layered wave rings + shark fin on the right, bold white title,
light-blue subtitle, mint freeseak.com, three trust pills."""
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
BG = (15, 42, 82)        # #0F2A52
RING1 = (13, 35, 69)     # darkest crescent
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
f_title = ImageFont.truetype(FONT_DIR + "DejaVuSans-Bold.ttf", 74)
f_sub = ImageFont.truetype(FONT_DIR + "DejaVuSans.ttf", 33)
f_site = ImageFont.truetype(FONT_DIR + "DejaVuSans-Bold.ttf", 30)
f_pill = ImageFont.truetype(FONT_DIR + "DejaVuSans.ttf", 26)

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

# left column text
d.text((92, 66), "QR Code Scanner", font=f_title, fill=TITLE)
d.text((94, 178), "Read any code before you trust it", font=f_sub, fill=SUB)
d.text((94, 268), "freeseak.com", font=f_site, fill=MINT)

# trust pills along the bottom
pills = ["100% free", "No sign-up", "Files never uploaded"]
x = 92
y = 430
pad_x, pad_y = 26, 14
for label in pills:
    tw = d.textlength(label, font=f_pill)
    box = [x, y, x + tw + 2 * pad_x, y + 26 + 2 * pad_y]
    d.rounded_rectangle(box, radius=(26 + 2 * pad_y) // 2, outline=PILL_BORDER, width=3)
    d.text((x + pad_x, y + pad_y - 2), label, font=f_pill, fill=PILL_TEXT)
    x = box[2] + 22

im.save("public/og/qr-scanner.png", "PNG")
print("saved public/og/qr-scanner.png", im.size)
