"""Ubah render ikon (PNG transparan) jadi WebP 192/384: bayangan dilembutkan."""
from PIL import Image, ImageFilter
import glob, os, sys
src, dst = sys.argv[1], sys.argv[2]
for f in sorted(glob.glob(f'{src}/ikon-*.png')):
    n = os.path.basename(f)[5:-4]
    im = Image.open(f).convert('RGBA')
    a = im.getchannel('A')
    solid = a.point(lambda v: 255 if v >= 250 else 0)
    shadow_a = a.point(lambda v: 0 if v >= 250 else int(v * 0.38)).filter(ImageFilter.GaussianBlur(14))
    sh = Image.new('RGBA', im.size, (16, 24, 20, 0)); sh.putalpha(shadow_a)
    body = im.copy(); body.putalpha(solid.filter(ImageFilter.GaussianBlur(0.6)))
    out = Image.alpha_composite(sh, body)
    x0, y0, x1, y1 = solid.getbbox()
    m = int((x1 - x0) * 0.12)
    cx, cy = (x0 + x1) // 2 + m // 3, (y0 + y1) // 2 + m // 3
    w = max(x1 - x0, y1 - y0) + 2 * m
    c = out.crop((cx - w // 2, cy - w // 2, cx + w // 2, cy + w // 2))
    # pudarkan tepi supaya bayangan tidak terpotong lurus
    import numpy as np
    arr = np.asarray(c).astype(float)
    W = c.width; e = int(W * 0.07)
    ramp = np.clip(np.minimum.reduce([np.arange(W)[None, :] * np.ones((W, 1)), (W - 1 - np.arange(W))[None, :] * np.ones((W, 1)), np.arange(W)[:, None] * np.ones((1, W)), (W - 1 - np.arange(W))[:, None] * np.ones((1, W))]) / e, 0, 1)
    arr[..., 3] *= ramp
    c = Image.fromarray(arr.astype('uint8'), 'RGBA')
    for s in (192, 384):
        c.resize((s, s), Image.LANCZOS).save(f'{dst}/ikon-{n}-{s}.webp', quality=86, method=6)
    print(n, (x0, y0, x1, y1))
