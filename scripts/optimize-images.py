"""
Make compressed web copies of the industry images.

  frontend/public/images/<Name>.png  ->  frontend/public/images/web/<Name>.webp  (1200 px wide, transparency kept)

The site loads the .webp first and falls back to the .png, so run this after adding or replacing a PNG:
  python3 scripts/optimize-images.py
Needs Pillow (pip install pillow). The original PNGs are never changed.
"""
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'frontend', 'public', 'images')
OUT = os.path.join(SRC, 'web')
WIDTH = 1200

os.makedirs(OUT, exist_ok=True)
total_in = total_out = 0
for name in sorted(os.listdir(SRC)):
    if not name.lower().endswith('.png'):
        continue
    src = os.path.join(SRC, name)
    dst = os.path.join(OUT, os.path.splitext(name)[0] + '.webp')
    if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src) and '--force' not in sys.argv:
        continue
    im = Image.open(src).convert('RGBA')
    if im.width > WIDTH:
        im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
    im.save(dst, 'WEBP', quality=80, method=6)
    a, b = os.path.getsize(src), os.path.getsize(dst)
    total_in, total_out = total_in + a, total_out + b
    print(f'{name}: {a // 1024} KB -> {b // 1024} KB')
print(f'Done. {total_in // 1024} KB -> {total_out // 1024} KB' if total_in else 'All web copies are up to date.')
