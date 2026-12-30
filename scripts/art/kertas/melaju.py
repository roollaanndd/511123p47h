"""Lapisan jalan yang bergerak di kepala Beranda Apps Mitra (v2.98.0).

Mobilnya diam di tengah layar; bukit, pohon, dan jalannya yang lewat dengan
kecepatan berbeda. Tiap lapisan satu petak selebar PERIODE yang ujung kiri dan
kanannya bertemu persis, jadi bisa diulang tanpa sambungan. Menghasilkan
public/art/melaju: jauh, tengah, dekat, jalan, mobil, roda.

    pip install bpy shapely pillow numpy
    export SORA_TTF=/lokasi/Sora-Bold.ttf
    python scripts/art/kertas/melaju.py             # semua, kualitas akhir
    python scripts/art/kertas/melaju.py jalan pre   # satu gambar, pratinjau
"""

import os
import sys
import tempfile

import bpy
import numpy as np
from PIL import Image, ImageFilter
from shapely import affinity
from shapely.geometry import Polygon

import bukit as b

k = b.k
OUT = k.OUT.parent / "melaju"

TINGGI = 168
PERIODE = 756  # 4,5 kali tingginya, jadi lebar petaknya bulat di layar
KIRI = 195 - PERIODE / 2
KANAN = KIRI + PERIODE
TEPI = 8  # dirender lebih lebar lalu dipotong, supaya kedua ujungnya sama terang


def ulang(titik):
    """Titik satu petak ditambah tetangganya di kiri dan kanan."""
    return [(x + g * PERIODE, *sisa) for g in (-1, 0, 1) for x, *sisa in titik]


def lereng(titik, z, warna):
    P = k.smoothpath([(*b.pt(x, y), 0) for x, y in ulang(titik)], 16)
    g = Polygon([(p.x, p.y) for p in P] + [b.pt(KANAN + 700, 2000), b.pt(KIRI - 700, 2000)]).buffer(0)
    k.sheet(g, z, "k" + warna, warna)


def kotak(x0, y0, x1, y1):
    (a, c), (d, e) = b.pt(x0, y0), b.pt(x1, y1)
    return k.sbox(min(a, d), min(c, e), max(a, d), max(c, e))


def pohon(daftar, z):
    for i, (x, y, s, warna) in enumerate(sorted(ulang(daftar), key=lambda p: p[2])):
        k.treep(*b.pt(x, y), s, z + 0.01 * (i % 3), warna)


def rumah(daftar, z):
    """Rumah kertas beratap genteng."""
    for x, y, s in ulang(daftar):
        k.sheet(kotak(x - 8 * s, y - 11 * s, x + 8 * s, y + 1), z, "dinding", "#F4F1E4", 0.03, 0.004)
        atap = Polygon([b.pt(x - 11 * s, y - 10 * s), b.pt(x, y - 20 * s), b.pt(x + 11 * s, y - 10 * s)])
        k.sheet(atap, z + 0.03, "atap", "#D0693F", 0.03, 0.005)
        k.sheet(kotak(x - 2.4 * s, y - 7 * s, x + 2.4 * s, y + 1), z + 0.03, "pintu", "#8A6B49", 0.01, 0.002)


def tangkap(z):
    b.penangkap(k.sbox(-12, -6, 12, 6), z)


def gambar_jauh():
    b.mulai(TINGGI)
    # Gunung di kejauhan, lalu dua punggung bukit tua.
    lereng([(-150, 60), (-60, 52), (10, 44), (70, 22), (104, 8), (122, 8), (158, 24), (230, 48), (330, 56), (430, 40), (500, 34), (560, 48)], -0.70, "#17683B")
    lereng([(-160, 66), (-70, 58), (40, 66), (150, 62), (250, 54), (350, 62), (450, 58), (540, 66)], -0.57, "#1E7F45")
    return PERIODE, TINGGI


def gambar_tengah():
    b.mulai(TINGGI)
    tangkap(-0.12)
    lereng([(-150, 82), (-50, 74), (60, 82), (170, 88), (290, 76), (390, 70), (490, 80)], 0, "#3E9A48")
    pohon([(-120, 82, 0.30, "#0F5A2E"), (-104, 82, 0.22, "#0B4A25"), (96, 86, 0.28, "#0F5A2E"), (300, 78, 0.32, "#0B4A25"), (318, 78, 0.23, "#0F5A2E"), (470, 81, 0.26, "#0F5A2E")], 0.03)
    rumah([(-20, 78, 0.62), (404, 74, 0.7)], 0.03)
    return PERIODE, TINGGI


def gambar_dekat():
    b.mulai(TINGGI)
    tangkap(-0.12)
    lereng([(-160, 98), (-60, 92), (50, 97), (170, 90), (280, 96), (390, 91), (500, 97)], 0, "#83C04C")
    pohon([(-140, 101, 0.40, "#177A3C"), (20, 100, 0.34, "#0F5A2E"), (44, 101, 0.26, "#177A3C"), (232, 97, 0.38, "#0F5A2E"), (430, 97, 0.42, "#177A3C"), (456, 99, 0.28, "#0F5A2E")], 0.03)
    return PERIODE, TINGGI


def gambar_jalan():
    b.mulai(TINGGI)
    tangkap(-0.12)
    jauh = 2 * PERIODE
    # Bahu jalan, aspal, garis putus, lalu rumput depan.
    k.sheet(kotak(KIRI - jauh, 105.5, KANAN + jauh, 160), 0, "bahu", "#F1F4E6", 0.03, 0.005)
    k.sheet(kotak(KIRI - jauh, 108, KANAN + jauh, 160), 0.025, "aspal", "#3C4E45", 0.02, 0.004)
    garis = PERIODE / 14
    for i in range(-14, 28):
        x = KIRI + i * garis
        k.sheet(kotak(x, 117.4, x + garis * 0.52, 119.6), 0.045, "garis", "#F1F4E6", 0.008, 0.002)
    lereng([(-170, 130), (-60, 128), (60, 130.5), (180, 128), (300, 130), (420, 128), (520, 130)], 0.10, "#CFE8A3")
    # Patok kilometer di tepi jauh jalan.
    for x, in ulang([(-96,), (156,), (408,)]):
        k.sheet(kotak(x - 2.4, 98.5, x + 2.4, 108), 0.03, "patok", "#FFFFFF", 0.03, 0.006)
        k.sheet(kotak(x - 2.4, 98.5, x + 2.4, 101.6), 0.045, "pucuk", "#F2C14E", 0.03, 0.006)
    return PERIODE, TINGGI


MOBIL = 0.46  # ukuran mobil; jarak rodanya 0,92 kali angka ini
AS_Y = 0.17


def gambar_mobil():
    """Badan mobil dan bayangannya. Rodanya gambar sendiri supaya bisa berputar."""
    b.mulai(60)
    dasar = set(bpy.data.objects)
    k.carp(*b.pt(195, 50), MOBIL, 0.03, "#FFFFFF", "#0A3319")
    for o in set(bpy.data.objects) - dasar:
        if any(m and m.name.startswith(("cw", "cwh")) for m in o.data.materials):
            o.visible_camera = False
    tangkap(-0.02)
    return 100, 60


def gambar_roda():
    b.mulai(24)
    ban = b.bulat(195, 12, 0.155 * MOBIL * 100)
    k.sheet(ban, 0, "ban", "#1B1E1C", 0.04, 0.008)
    # Lima lubang di pelek, supaya putarannya terlihat.
    pelek = b.bulat(195, 12, 0.10 * MOBIL * 100)
    x, y = b.pt(195, 12)
    for a in range(5):
        lubang = k.circ(x, y + 0.029, 0.0098)
        pelek = pelek.difference(affinity.rotate(lubang, a * 72, origin=(x, y)))
    k.sheet(pelek, 0.03, "pelek", "#F3F3F1", 0.02, 0.002)
    return 24, 24


def bersih(im):
    """Bayangan penangkap berbintik halus: ratakan, lalu buang yang tak terlihat."""
    a = np.asarray(im).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3]
    bayang = rgb.max(axis=2) < 10
    halus = np.asarray(im.getchannel("A").filter(ImageFilter.GaussianBlur(2.2))).astype(np.float32)
    al = np.where(bayang & (al < 235), np.minimum(halus, al + 14), al)
    al = np.where(al < 7, 0, al)
    rgb = np.where((bayang | (al == 0))[..., None], 0, rgb)
    return Image.fromarray(np.dstack([rgb, al]).round().astype(np.uint8), "RGBA")


GAMBAR = {
    "jauh": (gambar_jauh, 504), "tengah": (gambar_tengah, 504), "dekat": (gambar_dekat, 504),
    "jalan": (gambar_jalan, 504), "mobil": (gambar_mobil, 240), "roda": (gambar_roda, 96),
}

if __name__ == "__main__":
    pratinjau = "pre" in sys.argv[1:]
    OUT.mkdir(parents=True, exist_ok=True)
    for nama in [a for a in sys.argv[1:] if a in GAMBAR] or list(GAMBAR):
        buat, tinggi = GAMBAR[nama]
        w, h = buat()
        png = os.path.join(tempfile.gettempdir(), f"melaju-{nama}.png")
        tepi = TEPI if w == PERIODE else 0
        k.ortho((0, 0, 0), 0, 0, (max(w, h) + 2 * tepi) / 100, 12)
        s = (1.5 if h > 100 else 3) if pratinjau else tinggi / h
        k.render(png, round((w + 2 * tepi) * s), round(h * s), 16 if pratinjau else 96, transparent=True, view="Standard")
        if tepi:
            im = Image.open(png)
            im.crop((round(tepi * s), 0, round(tepi * s) + round(w * s), im.height)).save(png)
        if pratinjau:
            print(png)
            continue
        bersih(Image.open(png).convert("RGBA")).save(OUT / f"{nama}.webp", quality=74, method=6, alpha_quality=92)
