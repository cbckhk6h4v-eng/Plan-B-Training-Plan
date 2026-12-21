"""Write qr.svg and qr.png: a QR code that opens the Bergen download page.

Run from the repo root: python3 tools/make_qr.py   (needs: pip install qrcode pillow)
Only rerun it if the site address changes; the files are committed.
"""
import qrcode
from PIL import Image, ImageDraw, ImageFont

URL = "https://cbckhk6h4v-eng.github.io/Plan-B-Training-Plan/download.html"
INK, PAPER = "#14201a", "#ffffff"

qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_Q, border=0)
qr.add_data(URL)
qr.make(fit=True)
m = qr.get_matrix()
n = len(m)
q = 4  # quiet zone, in modules

# SVG: one path, one unit per module, so it stays sharp at any size.
d = "".join(f"M{x+q} {y+q}h1v1h-1z" for y, row in enumerate(m) for x, v in enumerate(row) if v)
open("qr.svg", "w").write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n+2*q} {n+2*q}" shape-rendering="crispEdges">'
    f'<title>QR code: {URL}</title><rect width="100%" height="100%" fill="{PAPER}"/><path fill="{INK}" d="{d}"/></svg>\n')

# PNG for sharing in messages or printing: code, then the name and address underneath.
s = 24
W = (n + 2 * q) * s
img = Image.new("RGB", (W, W + 170), PAPER)
dr = ImageDraw.Draw(img)
for y, row in enumerate(m):
    for x, v in enumerate(row):
        if v:
            dr.rectangle([(x + q) * s, (y + q) * s, (x + q + 1) * s - 1, (y + q + 1) * s - 1], fill=INK)
def font(px, bold=False):
    for f in (["DejaVuSans-Bold.ttf"] if bold else ["DejaVuSans.ttf"]):
        try: return ImageFont.truetype(f, px)
        except OSError: pass
    return ImageFont.load_default()
dr.text((W / 2, W - 10), "Bergen", fill=INK, font=font(64, True), anchor="mt")
dr.text((W / 2, W + 80), "Hills & BACs prep. Scan to install.", fill="#5a685f", font=font(34), anchor="mt")
img.save("qr.png")
print(f"{n}x{n} modules -> qr.svg, qr.png ({W}x{W+170})")
