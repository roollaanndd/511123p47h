"""Kepala kartu email SurePath: sepuluh adegan kertas berlapis untuk public/email/kartu-*.jpg.

Bahan, cahaya dan potongan kertasnya memakai scripts/art/kertas/kertas.py, supaya
satu keluarga dengan ilustrasi di Apps Mitra. Tiap adegan 600 x 340 px (disimpan 2x).
Bagian bawah gambar menyatu dengan warna bingkai kartu di
supabase/functions/_shared/emailDesigns.ts (WARNA di bawah harus sama).

Dijalankan di luar CI, dengan Python yang punya Blender sebagai modul:
    pip install bpy shapely pillow numpy fonttools brotli
    export SORA_TTF=/lokasi/Sora-800.ttf      # huruf "Rp" (lisensi OFL)
    python scripts/art/email/adegan.py               # semua adegan
    python scripts/art/email/adegan.py polis pre     # satu adegan, pratinjau cepat

Berkas disimpan di browser dan proxy email selama setahun. Kalau gambarnya diganti,
naikkan VERSI di sini dan di emailDesigns.ts; jangan menimpa berkas lama.
"""

import math
import os
import sys
import tempfile
from pathlib import Path

AKAR = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(AKAR / "scripts/art/kertas"))

import kertas as k  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402
from shapely import affinity  # noqa: E402
from shapely.geometry import LineString, Polygon, box  # noqa: E402
from shapely.ops import unary_union  # noqa: E402

VERSI = 1
OUT = AKAR / "public/email"
W, H = 600, 340

# Warna bingkai kartu per jenis (sama dengan `bingkai` di emailDesigns.ts).
WARNA = {
    "polis": "#124624",
    "sambutan": "#9A3D17",
    "keamanan": "#0B3326",
    "pengajuan": "#0C4A40",
    "perbaikan": "#63402A",
    "pembayaran": "#43490F",
    "pengingat": "#4F1F38",
    "klaim": "#2C4A43",
    "kabar": "#7A2440",
    "laporan": "#2B3A33",
}

_pap = k.pap


def pap(name, col):
    m = _pap(name, col)
    m.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.12
    return m


k.pap = pap


def pt(x, y):
    return ((x - W / 2) / 100, (H / 2 - y) / 100)


def titik(ps):
    return [pt(*p) for p in ps]


def lembar(g, z, c, th=0.035, bev=0.007):
    k.sheet(g, z, "e" + c, c, th, bev)


def bulat(x, y, r, n=120):
    return k.circ(*pt(x, y), r / 100, n)


def kotak(x0, y0, x1, y1, r=0):
    a, b = pt(x0, y1), pt(x1, y0)
    g = box(a[0], a[1], b[0], b[1])
    r = min(r, 0.49 * abs(x1 - x0), 0.49 * abs(y1 - y0))
    return g.buffer(-r / 100).buffer(r / 100, quad_segs=12) if r else g


def garis(ps, tebal):
    return LineString(titik(ps)).buffer(tebal / 200, quad_segs=10)


def halus(ctrl, n=24):
    return [(p.x, p.y) for p in k.smoothpath([(*pt(x, y), 0) for x, y in ctrl], n)]


def lereng(ctrl, z, c, th=0.035):
    g = Polygon(halus(ctrl) + [pt(1100, 900), pt(-500, 900)]).buffer(0)
    lembar(g, z, c, th)
    return g


def putar(g, a, x, y):
    return affinity.rotate(g, a, origin=pt(x, y))


def langit(warna, cx, cy, jari=(330, 262, 200, 144)):
    """Terowongan kertas: lembar luar paling dekat, makin dalam makin terang."""
    besar, z = box(-7, -6, 7, 6), 0
    for r, c in zip(jari, warna):
        lembar(besar.difference(bulat(cx, cy, r, 180)), z, c, 0.03, 0.006)
        z -= 0.05
    lembar(besar, z, warna[-1])


def tumpuk(g, z, warna, langkah, dz=0.045, th=0.035):
    """Lembar bawah lebih lebar; warna dari atas ke bawah."""
    for i, c in enumerate(warna):
        lembar(g.buffer(langkah * i / 100, quad_segs=14) if i else g, z - dz * i, c, th)


def jendela(g, z, warna, langkah=5, dz=0.045):
    """Bingkai bertingkat ke dalam. Mengembalikan bidang dasar dan tinggi z-nya."""
    for i, c in enumerate(warna):
        luar = g.buffer(-langkah * i / 100, quad_segs=14) if i else g
        lembar(luar.difference(g.buffer(-langkah * (i + 1) / 100, quad_segs=14)), z - dz * i, c)
    return g.buffer(-langkah * (len(warna) - 0.5) / 100, quad_segs=14), z - dz * len(warna)


def awan(x, y, s, c="#FFF9EC", z=0.02):
    g = unary_union(
        [bulat(x + a * s, y + b * s, r * s) for a, b, r in ((-26, 3, 11), (-10, -5, 16), (10, -1, 13), (26, 4, 9))]
        + [kotak(x - 30 * s, y + 2 * s, x + 30 * s, y + 13 * s)]
    )
    lembar(g.buffer(0.03).buffer(-0.03), z, c, 0.035, 0.008)


def bintang(x, y, r, n=5, dalam=0.46):
    P = []
    for i in range(2 * n):
        a = math.radians(-90 + 180 * i / n)
        q = r if i % 2 == 0 else r * dalam
        P.append(pt(x + q * math.cos(a), y + q * math.sin(a)))
    return Polygon(P).buffer(-0.004).buffer(0.012)


def pohon(x, y, s, z, c="#0F5A2E"):
    k.treep(*pt(x, y), s, z, c)


def rumah(x, y, s, z, atap="#E2683C"):
    lembar(kotak(x - 8 * s, y - 11 * s, x + 8 * s, y + 1), z, "#FFF9EA", 0.03, 0.004)
    lembar(Polygon(titik([(x - 11 * s, y - 10 * s), (x, y - 20 * s), (x + 11 * s, y - 10 * s)])), z + 0.03, atap, 0.03, 0.005)
    lembar(kotak(x - 2.4 * s, y - 7 * s, x + 2.4 * s, y + 1), z + 0.03, "#8A6B49", 0.01, 0.002)


def mobil(x, y, s, z, c="#FFFFFF", balik=False, r=0):
    k.carp(*pt(x, y), s, z, c, "#0A3319", balik, r)


def bunga(x, y, r, z, c, inti="#FFD45C", n=6):
    X, Y = pt(x, y)
    for i in range(n):
        a = 2 * math.pi * i / n + 0.3
        q = affinity.scale(k.circ(0, 0, r * 0.0052, 40), 1.3, 0.85, origin=(0, 0))
        q = affinity.translate(affinity.rotate(q, math.degrees(a), origin=(0, 0)), X + r * 0.0062 * math.cos(a), Y + r * 0.0062 * math.sin(a))
        lembar(q, z + 0.004 * i, c, 0.02, 0.004)
    lembar(bulat(x, y, r * 0.36, 40), z + 0.05, inti, 0.025, 0.005)


def daun(x, y, p, l, r, z, c):
    k.leafp(*pt(x, y), p / 100, l / 100, r, z, c)


def rumpun(x, y, z, s, arah, cs):
    for i, (a, l) in enumerate(zip(arah, (30, 38, 26, 34, 24))):
        daun(x + i * 3 * s, y, l * s, 6.2 * s, a, z + 0.012 * i, cs[i % len(cs)])


def perisai(x, y, t):
    """Perisai SurePath sederhana; t = tinggi dalam px."""
    s = t / 100 / 1.15
    return affinity.translate(affinity.scale(Polygon(k.shield(1)), s, s, origin=(0, 0)), *pt(x, y))


def centang(x, y, s, z, c="#FFFFFF", tebal=9):
    lembar(garis([(x - 17 * s, y + 1 * s), (x - 5 * s, y + 13 * s), (x + 18 * s, y - 13 * s)], tebal * s), z, c, 0.035, 0.009)


def koin(x, y, r, z, teks=True, terang="#F7C64B", tua="#D99A2B"):
    lembar(bulat(x, y, r), z, terang, 0.05, 0.012)
    lembar(bulat(x, y, r * 0.84).difference(bulat(x, y, r * 0.76)), z + 0.04, tua, 0.02, 0.004)
    if teks:
        t = k.text("Rp", r / 100 * 0.86, 0.012, pap("e" + tua, tua), None, "sora")
        k.place(t, (*pt(x, y), z + 0.045))


def jalur(ctrl, lebar, z, c, dalam=None):
    P = halus(ctrl, 30)
    b = []
    for i, (px, py) in enumerate(P):
        t = i / (len(P) - 1) * (len(lebar) - 1)
        a = min(int(t), len(lebar) - 2)
        b.append(k.circ(px, py, (lebar[a] + (lebar[a + 1] - lebar[a]) * (t - a)) / 200, 24))
    g = unary_union([p.union(q).convex_hull for p, q in zip(b, b[1:])]).simplify(0.001)
    lembar(g.intersection(dalam) if dalam is not None else g, z, c, 0.02, 0.004)


def putus(ctrl, tebal, z, c, seg=10, sela=8):
    from shapely.ops import substring

    L, d = LineString(halus(ctrl, 30)), 0
    while d < L.length - seg / 200:
        lembar(substring(L, d, min(d + seg / 100, L.length)).buffer(tebal / 200), z, c, 0.02, 0.004)
        d += (seg + sela) / 100


def pesawat(x, y, s, r, z):
    pp = lambda q: affinity.translate(affinity.rotate(affinity.scale(Polygon(q), s, s, origin=(0, 0)), r, origin=(0, 0)), *pt(x, y))
    for q, dz, c in (
        ([(0.62, 0.42), (-0.18, -0.12), (-0.10, -0.52)], 0, "#5F9F41"),
        ([(0.62, 0.42), (-0.10, -0.52), (0.06, -0.20)], 0.04, "#2B7A43"),
        ([(0.62, 0.42), (-0.72, 0.06), (-0.18, -0.12)], 0.07, "#FFFFFF"),
        ([(0.62, 0.42), (0.06, -0.20), (0.30, -0.36)], 0.07, "#FFFFFF"),
    ):
        lembar(pp(q), z + dz, c, 0.03, 0.004)


def dokumen(cx, cy, w, h, sudut, z, kepala="#2B7A43", isi=None, latar="#FFFFFF", garisan=((0.62, 0), (0.86, 1), (0.74, 1))):
    """Selembar surat dengan beberapa baris. `isi` dipanggil untuk tambahan."""
    P = lambda g: putar(g, sudut, cx, cy)
    x0, y0 = cx - w / 2, cy - h / 2
    lembar(P(kotak(x0, y0, x0 + w, y0 + h, 9)), z, latar, 0.04, 0.010)
    y = y0 + 20
    for pan, jenis in garisan:
        lembar(P(kotak(x0 + 16, y, x0 + 16 + (w - 32) * pan, y + (9 if jenis == 0 else 6.5), 3)), z + 0.03, kepala if jenis == 0 else "#D5DFC9", 0.012, 0.003)
        y += 17 if jenis == 0 else 13
    if isi:
        isi(P, x0, y0, y)


def depan(c, z=0.34):
    """Bukit terdepan sewarna bingkai kartu, lalu tepi terang di belakangnya."""
    lereng([(-60, 304), (40, 296), (160, 306), (300, 312), (430, 304), (540, 293), (660, 302)], z, c)


def dasar_hijau(z=0.14, a="#3E9A48", b="#83C04C", ya=0, yb=0):
    lereng([(-60, 238 + ya), (60, 226 + ya), (170, 236 + ya), (300, 246 + ya), (430, 232 + ya), (540, 222 + ya), (660, 234 + ya)], z, a)
    return lereng([(-60, 276 + yb), (50, 266 + yb), (180, 272 + yb), (310, 284 + yb), (430, 274 + yb), (550, 262 + yb), (660, 270 + yb)], z + 0.1, b)


# ── Adegan ──────────────────────────────────────────────────────────────────
HIJAU = ("#177A3C", "#3E9A48", "#0F5A2E")


def polis():
    langit(["#7FBF52", "#9FD069", "#C0E089", "#DDEDAE", "#F5F4CB"], 300, 172)
    awan(92, 122, 0.95)
    awan(512, 92, 1.05)
    lereng([(-60, 236), (40, 214), (120, 196), (200, 216), (300, 232), (400, 214), (490, 192), (570, 212), (660, 226)], 0.0, "#5FAF4C")
    g = perisai(300, 160, 214)
    tumpuk(g, 0.30, ["#FFFFFF", "#8DC63F", "#0F4724"], 7, 0.06)
    d = g.buffer(-0.12, quad_segs=14)
    lembar(d, 0.34, "#187038", 0.035)
    lembar(d.intersection(box(-9, -9, pt(300, 0)[0], 9)), 0.37, "#8DC63F", 0.03)
    centang(300, 156, 2.1, 0.43)
    dasar_hijau(0.46)
    pohon(70, 238, 0.52, 0.52, "#0F5A2E")
    pohon(98, 240, 0.38, 0.53, "#177A3C")
    pohon(560, 230, 0.5, 0.52, "#0F5A2E")
    rumah(502, 270, 1.7, 0.62)
    rumah(462, 276, 1.15, 0.63, "#F0A02E")
    pohon(536, 268, 0.42, 0.62, "#177A3C")
    mobil(136, 292, 0.86, 0.66)
    depan(WARNA["polis"], 0.80)
    rumpun(14, 312, 0.86, 1.0, (38, 14, -8, -30, 52), HIJAU)
    bunga(38, 306, 12, 0.92, "#FFB52E", "#FFFDF2")
    bunga(566, 300, 12, 0.92, "#F4785C")


def sambutan():
    langit(["#F0713F", "#F58A4B", "#FAA65C", "#FDC271", "#FEDC93"], 300, 190)
    awan(86, 134, 1.0, "#FFF3DC")
    awan(520, 118, 1.05, "#FFF3DC")
    lereng([(-60, 240), (60, 222), (150, 212), (240, 226), (360, 228), (450, 210), (540, 222), (660, 232)], 0.0, "#4FA04A")
    # Umbul-umbul di atas pintu
    tali = [(24 + i * 552 / 40, 62 + 44 * (1 - (2 * i / 40 - 1) ** 2) * 0.9 - 24) for i in range(41)]
    lembar(garis(tali, 2.2), 0.06, "#FFF6E0", 0.02, 0.004)
    for i in range(3, 12):
        j = 2 + i * 3.3
        a = min(int(j), 39)
        x = tali[a][0] + (tali[a + 1][0] - tali[a][0]) * (j - a)
        y = tali[a][1] + (tali[a + 1][1] - tali[a][1]) * (j - a)
        lembar(Polygon(titik([(x - 11, y), (x + 11, y), (x, y + 24)])).buffer(-0.01).buffer(0.02), 0.08, ("#187038", "#FFF6E0", "#8DC63F", "#FFD45C")[i % 4], 0.025, 0.004)
    # Pintu melengkung: jendela ke pagi yang cerah
    pintu = unary_union([bulat(300, 158, 62), kotak(238, 158, 362, 292)])
    lembar(pintu.buffer(0.15, quad_segs=16).difference(pintu), 0.24, "#0F4724")
    lembar(pintu.buffer(0.09, quad_segs=16).difference(pintu), 0.29, "#FFFFFF")
    d, z = jendela(pintu, 0.32, ["#FFF6E0", "#E2EFCB", "#C3E08F"], 4.5, 0.05)
    lembar(d, z, "#FEEFB9")
    lembar(bulat(300, 158, 30), z + 0.03, "#FFC93F", 0.025, 0.008)
    for yy, c, dz in ((188, "#A9D568", 0.05), (208, "#5F9F41", 0.075), (232, "#2B7A43", 0.10)):
        P = Polygon(halus([(180, yy + 6), (250, yy - 4), (300, yy + 3), (350, yy - 6), (420, yy + 4)]) + [pt(420, 330), pt(180, 330)]).buffer(0)
        lembar(P.intersection(d), z + dz, c, 0.025)
    # Daun pintu terbuka ke kanan
    daunp = Polygon(titik([(372, 292), (372, 118), (392, 112), (412, 122), (424, 140), (424, 304)])).buffer(-0.02).buffer(0.05)
    lembar(daunp, 0.34, "#187038")
    lembar(daunp.buffer(-0.08), 0.375, "#1F8443", 0.02, 0.005)
    lembar(bulat(384, 214, 5), 0.41, "#FFD45C", 0.03, 0.008)
    dasar_hijau(0.42, "#4FA04A", "#8CC653", 16, 6)
    jalur([(302, 206), (308, 214), (294, 226), (304, 242), (300, 262)], [3, 6, 11, 18, 26], z + 0.125, "#FFF9EC", d)
    jalur([(300, 250), (305, 264), (300, 282), (284, 302), (276, 332)], [26, 33, 46, 66, 92], 0.545, "#FFF9EC")
    pohon(82, 262, 0.62, 0.58, "#0F5A2E")
    pohon(114, 266, 0.44, 0.59, "#177A3C")
    pohon(528, 258, 0.6, 0.58, "#0F5A2E")
    rumah(168, 278, 1.5, 0.60, "#F0A02E")
    rumah(476, 274, 1.6, 0.60)
    depan(WARNA["sambutan"], 0.74)
    rumpun(20, 312, 0.80, 1.0, (38, 14, -8, -30, 52), HIJAU)
    rumpun(556, 308, 0.80, 1.0, (34, 8, -14, -36, 50), HIJAU)
    bunga(52, 302, 14, 0.90, "#FFD45C", "#F0713F")
    bunga(88, 312, 9, 0.90, "#FFF6E0", "#FFB52E")
    bunga(546, 300, 14, 0.90, "#FFF6E0", "#FFB52E")
    bunga(512, 312, 9, 0.90, "#FFD45C", "#F0713F")


def keamanan():
    langit(["#0F4030", "#15513C", "#1D644A", "#287A5A", "#38916C"], 300, 176)
    for x, y, r, c in ((232, 40, 5, "#FFD45C"), (404, 34, 4, "#F9E7B0"), (470, 96, 5.4, "#FFD45C"), (110, 110, 5, "#F9E7B0"), (66, 162, 3.6, "#CFE8A3"), (548, 150, 4, "#F9E7B0"), (182, 74, 3.4, "#CFE8A3"), (430, 150, 3.2, "#CFE8A3"), (170, 168, 4.2, "#FFD45C"), (372, 66, 3, "#CFE8A3")):
        lembar(bintang(x, y, r), 0.05, c, 0.03, 0.004)
    lembar(bulat(530, 66, 30).difference(bulat(516, 58, 27)), 0.08, "#F9E7B0", 0.035, 0.008)
    lereng([(-60, 238), (50, 222), (140, 206), (230, 222), (320, 232), (410, 216), (500, 200), (580, 218), (660, 228)], 0.02, "#17573E")
    # Gembok kertas
    batang = LineString(titik([(264, 150)] + [(300 - 36 * math.cos(math.pi * t / 24), 112 - 36 * math.sin(math.pi * t / 24)) for t in range(25)] + [(336, 150)]))
    lembar(batang.buffer(0.125), 0.14, "#0B3326")
    lembar(batang.buffer(0.085), 0.20, "#FFF6E0", 0.04, 0.012)
    badan = kotak(236, 138, 364, 246, 20)
    tumpuk(badan, 0.34, ["#FFC93F", "#FFFDF2", "#0B3326"], 6, 0.055)
    lembar(kotak(248, 150, 352, 234, 13), 0.38, "#FFD66B", 0.025)
    lembar(unary_union([bulat(300, 184, 13), Polygon(titik([(294, 188), (306, 188), (311, 216), (289, 216)])).buffer(0.02)]), 0.41, "#0F4724", 0.03, 0.006)
    lereng([(-60, 254), (60, 244), (170, 252), (300, 258), (430, 248), (540, 240), (660, 250)], 0.46, "#1F6B49")
    lereng([(-60, 282), (50, 274), (180, 278), (310, 288), (430, 280), (550, 270), (660, 276)], 0.56, "#134D37")
    for a in ((74, 252, 0.52, "#0F4030"), (104, 256, 0.38, "#17573E"), (536, 246, 0.56, "#0F4030"), (506, 250, 0.36, "#17573E")):
        pohon(a[0], a[1], a[2], 0.52, a[3])
    rumah(156, 278, 1.45, 0.62, "#C8553A")
    rumah(446, 278, 1.45, 0.62, "#C8553A")
    lembar(kotak(148, 266, 153, 271), 0.67, "#FFD45C", 0.01, 0.002)
    lembar(kotak(438, 266, 443, 271), 0.67, "#FFD45C", 0.01, 0.002)
    depan(WARNA["keamanan"], 0.70)


def pengajuan():
    langit(["#1F8F78", "#41A590", "#72BFAD", "#A5D7C8", "#D8EFE5"], 312, 170)
    awan(84, 140, 0.95)
    awan(536, 76, 0.9)
    lereng([(-60, 240), (50, 220), (140, 206), (230, 224), (330, 232), (430, 214), (520, 200), (660, 226)], 0.0, "#2F9A66")
    dokumen(258, 176, 150, 196, 8, 0.16, "#F2C14E", latar="#FFF6E0")

    def isi(P, x0, y0, y):
        f = kotak(x0 + 16, y + 4, x0 + 140, y + 76, 8)
        lembar(P(f), 0.31, "#CFE6A6", 0.012, 0.003)
        lembar(P(kotak(x0 + 16, y + 48, x0 + 140, y + 76, 8).union(kotak(x0 + 16, y + 48, x0 + 140, y + 60))), 0.325, "#5F9F41", 0.012, 0.003)
        lembar(P(bulat(x0 + 116, y + 22, 9)), 0.325, "#F2C14E", 0.012, 0.003)
        cx, cy = P(k.circ(*pt(x0 + 74, y + 65), 0.01)).centroid.coords[0]
        k.carp(cx, cy, 0.50, 0.35, "#FFFFFF", "#0A3319", False, -5)

    dokumen(328, 160, 156, 206, -5, 0.28, "#187038", isi)
    lembar(bulat(398, 232, 25), 0.44, "#FFFFFF", 0.04, 0.012)
    lembar(bulat(398, 232, 20), 0.48, "#8DC63F", 0.035, 0.010)
    lembar(garis([(398, 220), (398, 232), (407, 238)], 5), 0.52, "#FFFFFF", 0.03, 0.007)
    pesawat(496, 122, 0.72, 4, 0.30)
    putus([(424, 252), (478, 246), (520, 204), (490, 146)], 4, 0.12, "#FFFDF2")
    dasar_hijau(0.54, "#3E9A48", "#83C04C", 10, 4)
    pohon(84, 252, 0.6, 0.60, "#0F5A2E")
    pohon(116, 256, 0.42, 0.61, "#177A3C")
    pohon(552, 244, 0.5, 0.60, "#0F5A2E")
    rumah(170, 278, 1.4, 0.70, "#F0A02E")
    rumah(504, 270, 1.5, 0.70)
    depan(WARNA["pengajuan"], 0.84)
    rumpun(18, 312, 0.90, 1.0, (38, 14, -8, -30, 52), HIJAU)
    bunga(566, 300, 12, 0.96, "#FFB52E", "#FFFDF2")


def perbaikan():
    langit(["#C98A5E", "#D9A077", "#E7B995", "#F2D3B7", "#FBEBDB"], 300, 172)
    awan(88, 140, 0.95, "#FFF7EC")
    awan(518, 88, 1.0, "#FFF7EC")
    lereng([(-60, 238), (50, 222), (140, 210), (230, 226), (330, 232), (430, 216), (520, 204), (660, 226)], 0.0, "#8FB56A")

    def isi(P, x0, y0, y):
        lembar(P(kotak(x0 + 10, y - 1, x0 + 158, y + 19, 6)), 0.235, "#FFD98A", 0.012, 0.003)
        lembar(P(kotak(x0 + 18, y + 6, x0 + 118, y + 12.5, 3)), 0.25, "#B9742A", 0.012, 0.003)
        for i, p in enumerate((0.86, 0.6, 0.78)):
            lembar(P(kotak(x0 + 16, y + 30 + 13 * i, x0 + 16 + 136 * p, y + 36.5 + 13 * i, 3)), 0.235, "#D5DFC9", 0.012, 0.003)

    dokumen(286, 162, 168, 210, 4, 0.20, "#187038", isi)
    # Pensil: tinggal dibetulkan
    P = lambda g: putar(g, -38, 392, 176)
    lembar(P(kotak(382, 98, 402, 212, 3)), 0.40, "#3E9A48", 0.05, 0.010)
    lembar(P(kotak(389, 98, 395, 212)), 0.44, "#8DC63F", 0.02, 0.004)
    lembar(P(Polygon(titik([(382, 211), (402, 211), (392, 236)]))), 0.40, "#F6DDB4", 0.05, 0.008)
    lembar(P(Polygon(titik([(388.6, 227.5), (395.4, 227.5), (392, 236)]))), 0.44, "#3A2A1E", 0.03, 0.004)
    lembar(P(kotak(381, 84, 403, 101, 4)), 0.41, "#F08A78", 0.05, 0.010)
    lereng([(-60, 252), (60, 242), (170, 250), (300, 258), (430, 248), (540, 238), (660, 248)], 0.52, "#6FA552")
    lereng([(-60, 282), (50, 272), (180, 278), (310, 288), (430, 280), (550, 268), (660, 276)], 0.62, "#A9CB76")
    pohon(86, 252, 0.58, 0.58, "#3F7A3E")
    pohon(118, 256, 0.4, 0.59, "#5B9350")
    pohon(536, 246, 0.56, 0.58, "#3F7A3E")
    rumah(490, 274, 1.5, 0.68, "#C9663F")
    depan(WARNA["perbaikan"], 0.78)
    rumpun(18, 312, 0.84, 0.95, (38, 14, -8, -30, 52), ("#5B9350", "#A9CB76", "#3F7A3E"))


def pembayaran():
    langit(["#E09A22", "#EBAF3B", "#F4C55C", "#FAD986", "#FEEDB9"], 300, 176)
    awan(92, 136, 0.95)
    awan(520, 88, 1.0)
    lereng([(-60, 238), (50, 222), (140, 208), (230, 224), (330, 232), (430, 214), (520, 200), (660, 224)], 0.0, "#6BB04E")

    def isi(P, x0, y0, y):
        for i in range(3):
            lembar(P(kotak(x0 + 16, y + 2 + 15 * i, x0 + 66, y + 8 + 15 * i, 3)), 0.215, "#D5DFC9", 0.012, 0.003)
            lembar(P(kotak(x0 + 92, y + 2 + 15 * i, x0 + 120, y + 8 + 15 * i, 3)), 0.215, "#B7C9A6", 0.012, 0.003)
        lembar(P(kotak(x0 + 14, y + 52, x0 + 122, y + 76, 7)), 0.215, "#E6F3D0", 0.012, 0.003)
        lembar(P(kotak(x0 + 24, y + 60, x0 + 84, y + 68, 3)), 0.23, "#187038", 0.012, 0.003)

    # Tanda terima dengan tepi bergerigi
    cx, cy = 262, 158
    ger = [(cx - 68 + 136 * i / 12, cy + 104 + (6 if i % 2 else -4)) for i in range(13)]
    struk = Polygon(titik([(cx - 68, cy - 98), (cx + 68, cy - 98)] + ger[::-1])).buffer(0)
    lembar(putar(struk, 5, cx, cy), 0.18, "#FFFFFF", 0.04, 0.008)
    Pq = lambda g: putar(g, 5, cx, cy)
    lembar(Pq(kotak(cx - 52, cy - 80, cx + 16, cy - 71, 3)), 0.215, "#187038", 0.012, 0.003)
    isi(Pq, cx - 68, cy - 98, cy - 54)
    centang(cx + 40, cy - 74, 0.6, 0.215, "#8DC63F", 9)
    # Koin dan daun
    koin(392, 156, 55, 0.30)
    koin(338, 226, 34, 0.40)
    koin(438, 224, 28, 0.38, False)
    daun(402, 106, 42, 15, 24, 0.27, "#5F9F41")
    daun(396, 106, 46, 16, -34, 0.26, "#2B7A43")
    dasar_hijau(0.52, "#3E9A48", "#8CC653", 10, 4)
    pohon(84, 252, 0.58, 0.58, "#0F5A2E")
    pohon(116, 256, 0.4, 0.59, "#177A3C")
    pohon(552, 244, 0.5, 0.58, "#0F5A2E")
    rumah(168, 278, 1.45, 0.68)
    rumah(508, 270, 1.5, 0.68, "#C9663F")
    depan(WARNA["pembayaran"], 0.82)
    rumpun(18, 312, 0.88, 1.0, (38, 14, -8, -30, 52), HIJAU)
    bunga(566, 300, 12, 0.94, "#FFF6E0", "#FFB52E")


def pengingat():
    langit(["#7C2A4A", "#A84257", "#CF655C", "#EA9067", "#F9C48A"], 300, 178)
    awan(90, 144, 0.95, "#FBD9C0")
    awan(518, 92, 1.0, "#FBD9C0")
    for x, y, r in ((232, 34, 4), (430, 44, 4.6), (560, 150, 3.6), (48, 176, 3.6)):
        lembar(bintang(x, y, r), 0.05, "#FFE3A3", 0.03, 0.004)
    lereng([(-60, 240), (50, 224), (140, 210), (230, 226), (330, 232), (430, 216), (520, 202), (660, 226)], 0.0, "#8B4A55")
    # Kalender di belakang jam
    P = lambda g: putar(g, 7, 236, 172)
    lembar(P(kotak(166, 96, 306, 246, 12)), 0.14, "#FFFFFF", 0.04, 0.010)
    lembar(P(kotak(166, 96, 306, 130, 12).union(kotak(166, 114, 306, 130))), 0.18, "#187038", 0.025, 0.006)
    for x in (200, 272):
        lembar(P(kotak(x - 4, 86, x + 4, 108, 4)), 0.22, "#F9E7B0", 0.03, 0.007)
    for j in range(3):
        for i in range(4):
            tanda = (i, j) == (0, 2)
            lembar(P(kotak(180 + 31 * i, 142 + 32 * j, 200 + 31 * i, 162 + 32 * j, 5)), 0.17, "#F4785C" if tanda else "#E9E4D4", 0.014, 0.003)
    # Jam kertas
    lembar(garis([(336, 232), (326, 250)], 11), 0.26, "#0F4724", 0.04, 0.010)
    lembar(garis([(408, 232), (418, 250)], 11), 0.26, "#0F4724", 0.04, 0.010)
    for x, r in ((330, 34), (414, -34)):
        lembar(putar(bulat(x, 108, 21).intersection(kotak(x - 30, 80, x + 30, 110)), r, x, 108), 0.24, "#FFC93F", 0.05, 0.012)
    tumpuk(bulat(372, 172, 62), 0.38, ["#FFFDF2", "#8DC63F", "#0F4724"], 6, 0.055)
    for i in range(12):
        a = math.radians(30 * i)
        lembar(bulat(372 + 50 * math.sin(a), 172 - 50 * math.cos(a), 3.4 if i % 3 == 0 else 2), 0.42, "#187038", 0.015, 0.003)
    lembar(garis([(372, 172), (372, 134)], 6.5), 0.43, "#0F4724", 0.02, 0.005)
    lembar(garis([(372, 172), (398, 186)], 6.5), 0.45, "#F4785C", 0.02, 0.005)
    lembar(bulat(372, 172, 6), 0.48, "#0F4724", 0.02, 0.006)
    lereng([(-60, 252), (60, 242), (170, 250), (300, 260), (430, 250), (540, 240), (660, 250)], 0.54, "#A85B52")
    lereng([(-60, 282), (50, 274), (180, 280), (310, 290), (430, 282), (550, 270), (660, 276)], 0.64, "#6E2F47")
    pohon(84, 254, 0.58, 0.60, "#5A2440")
    pohon(116, 258, 0.4, 0.61, "#7A3550")
    pohon(540, 248, 0.56, 0.60, "#5A2440")
    rumah(490, 278, 1.5, 0.70, "#F0A02E")
    lembar(kotak(482, 266, 487, 271), 0.75, "#FFD45C", 0.01, 0.002)
    depan(WARNA["pengingat"], 0.80)


def klaim():
    langit(["#4E8576", "#6A9E8D", "#8EB8A7", "#B8D3C5", "#E2EEE5"], 300, 182)
    awan(98, 118, 1.15, "#F7FBF5")
    awan(506, 84, 1.2, "#F7FBF5")
    awan(236, 50, 0.7, "#F7FBF5")
    tetes = Polygon(k.bez((0, 0.10), (0.055, 0.01), (0.045, -0.05), (0, -0.05)) + k.bez((0, -0.05), (-0.045, -0.05), (-0.055, 0.01), (0, 0.10)))
    for x, y, s in ((66, 166, 1), (120, 190, 0.8), (90, 214, 0.9), (150, 152, 0.8), (470, 130, 0.9), (520, 156, 1), (556, 128, 0.8), (492, 188, 0.8), (548, 200, 0.9), (34, 196, 0.8)):
        lembar(affinity.translate(affinity.rotate(affinity.scale(tetes, s * 1.15, s * 1.15, origin=(0, 0)), -12, origin=(0, 0)), *pt(x, y)), 0.06, "#2F7A62", 0.03, 0.007)
    lereng([(-60, 242), (50, 226), (140, 214), (230, 228), (330, 234), (430, 218), (520, 208), (660, 228)], 0.0, "#5E9C72")
    # Payung besar
    CX, CY, RX, T = 300, 156, 128, 100
    U = lambda g: putar(g, -5, CX, CY)

    def rusuk(j, n=36):
        return [(CX + j * RX * math.sin(math.pi / 2 * t / n), CY - T * math.cos(math.pi / 2 * t / n)) for t in range(n + 1)]

    ks = [-1, -0.62, -0.21, 0.21, 0.62, 1]
    lkg = [affinity.scale(bulat(CX + RX * (a + b) / 2, CY + 5, RX * (b - a) / 2 * 1.02), 1, 0.5) for a, b in zip(ks, ks[1:])]
    penuh = Polygon(titik(rusuk(-1) + rusuk(1)[::-1])).buffer(0)
    bidang = [Polygon(titik(rusuk(a) + rusuk(b)[::-1])).buffer(0).difference(c) for a, b, c in zip(ks, ks[1:], lkg)]
    for c in lkg:
        penuh = penuh.difference(c)
    lembar(U(kotak(CX - 3, CY - 60, CX + 3, 262)), 0.20, "#FFF6E0", 0.05, 0.012)
    lembar(U(penuh.buffer(0.10)), 0.28, "#1D4A36")
    lembar(U(penuh.buffer(0.05)), 0.33, "#FFFFFF")
    for b, c, dz in zip(bidang, ("#F4785C", "#FFC93F", "#F4785C", "#FFC93F", "#F4785C"), (0, 0.03, 0.06, 0.03, 0)):
        lembar(U(b.buffer(-0.012)), 0.38 + dz, c, 0.035, 0.010)
    lembar(U(bulat(CX, CY - T - 5, 6)), 0.46, "#FFFFFF", 0.05, 0.012)
    dasar_hijau(0.50, "#4C9A5C", "#8DBF62", 14, 6)
    rumah(246, 276, 2.3, 0.62)
    mobil(346, 290, 0.80, 0.66)
    pohon(84, 256, 0.6, 0.58, "#1D5A3E")
    pohon(116, 260, 0.42, 0.59, "#2F7A4F")
    pohon(534, 250, 0.58, 0.58, "#1D5A3E")
    depan(WARNA["klaim"], 0.80)
    rumpun(18, 312, 0.86, 1.0, (38, 14, -8, -30, 52), HIJAU)
    bunga(566, 300, 12, 0.92, "#FFC93F", "#FFFDF2")


def kabar():
    langit(["#C93F5B", "#DB6276", "#E98A95", "#F4B4B6", "#FCDDD8"], 300, 172)
    awan(92, 140, 0.95, "#FFF3EE")
    awan(530, 70, 0.85, "#FFF3EE")
    lereng([(-60, 240), (50, 224), (140, 210), (230, 226), (330, 232), (430, 216), (520, 202), (660, 226)], 0.0, "#5FAF4C")
    # Pengeras suara kertas
    P = lambda g: putar(g, 12, 280, 166)
    lembar(P(Polygon(titik([(246, 196), (276, 196), (288, 244), (260, 244)])).buffer(-0.02).buffer(0.05)), 0.18, "#0F4724")
    corong = Polygon(titik([(236, 140), (352, 90), (352, 242), (236, 192)])).buffer(-0.03).buffer(0.06)
    lembar(P(corong.buffer(0.10)), 0.22, "#7A2440")
    lembar(P(corong.buffer(0.055)), 0.27, "#FFFFFF")
    lembar(P(corong), 0.32, "#FFC93F")
    lembar(P(corong.intersection(kotak(200, 60, 372, 166))), 0.35, "#FFD974", 0.02, 0.005)
    lembar(P(kotak(196, 134, 242, 198, 14)), 0.36, "#187038", 0.05, 0.012)
    lembar(P(affinity.scale(bulat(352, 166, 80), 0.24, 1)), 0.38, "#FFFFFF", 0.04, 0.010)
    lembar(P(affinity.scale(bulat(352, 166, 66), 0.22, 1)), 0.42, "#F4785C", 0.02, 0.005)
    lembar(P(affinity.scale(bulat(350, 166, 24), 0.34, 1)), 0.44, "#7A2440", 0.02, 0.006)
    for r, t in ((52, 8), (76, 8), (100, 8)):
        bs = [(382 + r * math.cos(math.radians(a)), 140 + r * math.sin(math.radians(a))) for a in range(-44, 21, 4)]
        lembar(garis(bs, t), 0.20, "#FFFDF2", 0.03, 0.007)
    # Amplop kecil
    A = lambda g: putar(g, -10, 494, 206)
    lembar(A(kotak(458, 182, 530, 230, 6)), 0.40, "#FFFFFF", 0.04, 0.010)
    lembar(A(garis([(462, 186), (494, 210), (526, 186)], 4)), 0.44, "#8DC63F", 0.02, 0.005)
    lembar(A(bulat(494, 213, 7)), 0.46, "#F4785C", 0.02, 0.005)
    dasar_hijau(0.52, "#3E9A48", "#8CC653", 14, 6)
    pohon(84, 254, 0.6, 0.58, "#0F5A2E")
    pohon(116, 258, 0.42, 0.59, "#177A3C")
    pohon(556, 246, 0.5, 0.58, "#0F5A2E")
    rumah(166, 280, 1.45, 0.68, "#F0A02E")
    depan(WARNA["kabar"], 0.80)
    rumpun(18, 312, 0.86, 1.0, (38, 14, -8, -30, 52), HIJAU)
    bunga(566, 300, 13, 0.92, "#FFD45C", "#FFFDF2")
    bunga(536, 312, 9, 0.92, "#FFF6E0", "#F4785C")


def laporan():
    langit(["#EE9A52", "#F3B06F", "#F8C891", "#FBDFB9", "#FFF3E0"], 300, 186)
    awan(90, 138, 0.95, "#FFFDF6")
    awan(520, 84, 1.0, "#FFFDF6")
    lembar(bulat(300, 186, 70), 0.0, "#FFC93F", 0.035, 0.010)
    lembar(bulat(300, 186, 70).difference(bulat(300, 186, 60)), 0.03, "#FFB52E", 0.025, 0.006)
    lereng([(-60, 244), (50, 228), (140, 216), (230, 228), (330, 236), (430, 220), (520, 206), (660, 230)], 0.06, "#7DB46B")
    # Batang grafik sebagai gedung kertas
    for x, t, c, a in ((186, 78, "#8DC63F", "#6FA82E"), (238, 118, "#3E9A48", "#2F7F3A"), (290, 96, "#8DC63F", "#6FA82E"), (342, 150, "#187038", "#125A2C"), (394, 188, "#0F4724", "#0B381C")):
        y = 262 - t
        lembar(kotak(x - 20, y - 4, x + 20, 300, 6), 0.20, "#FFFFFF", 0.03, 0.008)
        lembar(kotak(x - 16, y, x + 16, 300, 4), 0.25, c, 0.05, 0.010)
        for j in range(int((t - 24) // 22)):
            for dx in (-7, 7):
                lembar(kotak(x + dx - 3.6, y + 14 + 22 * j, x + dx + 3.6, y + 24 + 22 * j, 1), 0.295, "#FFE9A8" if (j + dx) % 3 else a, 0.01, 0.002)
    naik = [(170, 176), (238, 130), (290, 148), (342, 96), (410, 58)]
    lembar(garis(naik, 11), 0.36, "#FFFFFF", 0.03, 0.007)
    lembar(garis(naik, 6), 0.40, "#F4785C", 0.02, 0.005)
    u = Polygon(titik([(426, 46), (396, 52), (416, 74)])).buffer(0.02)
    lembar(u.buffer(0.03), 0.38, "#FFFFFF", 0.03, 0.007)
    lembar(u, 0.42, "#F4785C", 0.02, 0.005)
    dasar_hijau(0.50, "#4FA04A", "#93C35A", 16, 6)
    pohon(84, 258, 0.6, 0.56, "#0F5A2E")
    pohon(116, 262, 0.42, 0.57, "#177A3C")
    pohon(536, 250, 0.58, 0.56, "#0F5A2E")
    rumah(490, 278, 1.5, 0.66)
    depan(WARNA["laporan"], 0.80)
    rumpun(18, 312, 0.86, 1.0, (38, 14, -8, -30, 52), HIJAU)


ADEGAN = {f.__name__: f for f in (polis, sambutan, keamanan, pengajuan, perbaikan, pembayaran, pengingat, klaim, kabar, laporan)}


def label_logo():
    """Label kertas putih yang menggantung di kiri atas, tempat logo ditempel."""
    g = kotak(24, -40, 168, 58, 12)
    lembar(g, 0.18, "#FFFFFF", 0.035, 0.010)


def hexrgb(h):
    return np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)], float)


def akhiri(png, nama, simpan):
    im = np.asarray(Image.open(png).convert("RGB")).astype(float)
    h, w, _ = im.shape
    # Baris terbawah persis sewarna bingkai kartu supaya sambungannya tidak terlihat.
    t = np.clip((np.arange(h) - h * 0.955) / (h * 0.03), 0, 1)[:, None, None]
    im = im * (1 - t) + hexrgb(WARNA[nama]) * t
    kanvas = Image.fromarray(np.clip(im, 0, 255).astype("uint8"))
    logo = Image.open(AKAR / "public/logo-full.png").convert("RGBA")
    s = w / W
    lw = int(118 * s)
    logo = logo.resize((lw, round(lw * logo.height / logo.width)), Image.LANCZOS)
    kanvas.paste(logo, (int((24 + 144 / 2) * s - lw / 2), int(13 * s)), logo)
    kanvas.save(simpan, quality=84, optimize=True, progressive=True, subsampling=0) if str(simpan).endswith(".jpg") else kanvas.save(simpan)


if __name__ == "__main__":
    pre = "pre" in sys.argv[1:]
    pilih = [a for a in sys.argv[1:] if a in ADEGAN] or list(ADEGAN)
    tujuan = Path(os.environ.get("KELUAR", OUT))
    for nama in pilih:
        k._m.clear()
        k.reset()
        k.world("#FFFFFF", 0.55)
        k.sun((-30, -26, 0), 1.72, 4, "#FFFDF9")
        ADEGAN[nama]()
        label_logo()
        k.ortho((0, 0, 0), 0, 0, W / 100, 12)
        png = os.path.join(tempfile.gettempdir(), f"email-{nama}.png")
        k.render(png, W if pre else 2 * W, H if pre else 2 * H, 24 if pre else 96, transparent=False, view="Standard")
        akhiri(png, nama, (Path(tempfile.gettempdir()) / f"pre-{nama}.png") if pre else tujuan / f"kartu-{nama}-{VERSI}.jpg")
        print(nama, flush=True)
