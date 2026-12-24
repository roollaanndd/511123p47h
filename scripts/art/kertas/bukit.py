"""Ilustrasi "bukit bertingkat" untuk kepala Beranda, Dompet, dan Profil Apps Mitra.

Menghasilkan public/art/bukit: bukit (dua lebar), matahari, bulan, koin, dan
lencana 1 sampai 3. Kertas, mobil, pohon, dan cahayanya sama dengan kertas.py.
Latarnya transparan, jadi satu gambar dipakai untuk semua warna langit.

Dijalankan di luar CI, dengan Python yang punya Blender sebagai modul:
    pip install bpy shapely pillow numpy
    export SORA_TTF=/lokasi/Sora-Bold.ttf      # huruf "Rp" di koin (lisensi OFL)
    python scripts/art/kertas/bukit.py              # semua, kualitas akhir
    python scripts/art/kertas/bukit.py koin pre     # satu gambar, pratinjau cepat
"""

import os
import sys
import tempfile

import bpy
from PIL import Image
from shapely import affinity
from shapely.geometry import Polygon
from shapely.ops import unary_union

import kertas as k

OUT = k.OUT.parent / "bukit"
D = bpy.data


class Kanvas:
    """Titik ditulis dalam px layar 390 lebar, lalu diubah ke satuan Blender."""

    tinggi = 168


def pap(name, col):
    """Kertas yang sama dengan kertas.py, sedikit lebih kusam di atas latar gelap."""
    m = _pap(name, col)
    m.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.12
    return m


_pap, k.pap = k.pap, pap


def pt(x, y):
    return ((x - 195) / 100, (Kanvas.tinggi / 2 - y) / 100)


def mulai(tinggi):
    Kanvas.tinggi = tinggi
    k._m.clear()
    k.reset()
    k.world("#FFFFFF", 0.55)
    k.sun((-30, -26, 0), 1.72, 4, "#FFFDF9")


def simpan(path, w, h, pratinjau):
    k.ortho((0, 0, 0), 0, 0, max(w, h) / 100, 12)
    s = 1.2 if pratinjau else 3
    k.render(path, int(w * s), int(h * s), 20 if pratinjau else 96, transparent=True, view="Standard")


def lereng(titik):
    """Satu lembar bukit: tepi atas halus lewat titik-titik, bawahnya penuh."""
    P = k.smoothpath([(*pt(x, y), 0) for x, y in titik], 24)
    return Polygon([(p.x, p.y) for p in P] + [pt(710, 2000), pt(-320, 2000)]).buffer(0)


def jalan(titik, lebar, n=30):
    """Jalan yang melebar ke arah depan, tanpa sudut patah di tikungan."""
    P = k.smoothpath([(*pt(x, y), 0) for x, y in titik], n)
    bulat = []
    for i, p in enumerate(P):
        t = i / (len(P) - 1) * (len(lebar) - 1)
        a = min(int(t), len(lebar) - 2)
        bulat.append(k.circ(p.x, p.y, (lebar[a] + (lebar[a + 1] - lebar[a]) * (t - a)) / 2, 28))
    return unary_union([a.union(b).convex_hull for a, b in zip(bulat, bulat[1:])]).simplify(0.001)


def bulat(x, y, r):
    return k.circ(*pt(x, y), r / 100)


def penangkap(g, z):
    """Bidang tak terlihat yang hanya menerima bayangan."""
    lama = set(D.objects)
    k.sheet(g, z, "tangkap", "#FFFFFF", 0.01, 0.002)
    for o in set(D.objects) - lama:
        o.is_shadow_catcher = True


def cincin(luar, dalam):
    """Dua lingkaran cahaya di belakang matahari, bulan, dan koin."""
    k.sheet(bulat(195, 85, luar[0]), -0.05, "c2" + luar[1], luar[1], 0.025, 0.004)
    k.sheet(bulat(195, 85, dalam[0]), -0.02, "c1" + dalam[1], dalam[1], 0.025, 0.004)


def gambar_bukit():
    mulai(168)
    lembar = [
        ("#0F5A30", [(-20, 70), (70, 56), (170, 50), (260, 18), (330, 8), (420, 34)]),
        ("#1A7840", [(-20, 76), (80, 72), (180, 62), (280, 42), (350, 42), (420, 54)]),
        ("#3E9A48", [(-20, 88), (70, 82), (160, 90), (250, 72), (340, 63), (420, 76)]),
        ("#83C04C", [(-20, 106), (80, 104), (170, 97), (260, 101), (340, 90), (420, 94)]),
        ("#CFE8A3", [(-20, 122), (90, 115), (190, 122), (290, 113), (420, 118)]),
    ]
    z = [-0.70 + i * 0.13 for i in range(5)]
    for (warna, titik), zi in zip(lembar, z):
        k.sheet(lereng(titik), zi, "k" + warna, warna)
    k.sheet(
        jalan(
            [(322, 12), (302, 34), (342, 58), (300, 86), (328, 108), (318, 124)],
            [0.03, 0.05, 0.08, 0.13, 0.19, 0.23],
        ),
        z[4] - 0.045,
        "jalan",
        "#FAFCF5",
        0.02,
        0.004,
    )
    for x, y, s, zi, warna in [
        (258, 64, 0.32, z[2] + 0.03, "#0B4A25"),
        (276, 69, 0.24, z[2] + 0.04, "#0F5A2E"),
        (38, 101, 0.38, z[3] + 0.03, "#0F5A2E"),
        (60, 104, 0.27, z[3] + 0.04, "#177A3C"),
        (374, 90, 0.34, z[3] + 0.03, "#0F5A2E"),
    ]:
        k.treep(*pt(x, y), s, zi, warna)
    k.carp(*pt(150, 113), 0.36, z[4] + 0.02, "#FFFFFF", "#0A3319")
    return 390, 168


def gambar_matahari():
    mulai(170)
    penangkap(bulat(195, 85, 82), -0.10)
    cincin((68, "#195A35"), (51, "#1F6B3E"))
    k.sheet(bulat(195, 85, 34), 0.02, "matahari", "#F2C14E", 0.035, 0.006)
    return 170, 170


def gambar_bulan():
    mulai(170)
    penangkap(bulat(195, 85, 82), -0.10)
    cincin((68, "#123F27"), (51, "#174A2E"))
    sabit = bulat(195, 85, 34).difference(bulat(195 - 34 * 0.42, 85 - 34 * 0.22, 34 * 0.86))
    k.sheet(sabit, 0.02, "bulan", "#F6E7B8", 0.035, 0.006)
    return 170, 170


def gambar_koin():
    mulai(170)
    penangkap(bulat(195, 85, 82), -0.10)
    cincin((66, "#195A35"), (53, "#1F6B3E"))
    k.sheet(bulat(195, 85, 40), 0.03, "koin", "#F2C14E", 0.045, 0.008)
    k.sheet(bulat(195, 85, 33).difference(bulat(195, 85, 29.5)), 0.062, "tepi", "#D99A2B", 0.02, 0.003)
    k.place(k.text("Rp", 0.36, 0.010, k.pap("tepi", "#D99A2B"), None, "sora"), (0, -0.005, 0.066))
    return 170, 170


def gambar_lencana(n):
    """Bingkai perisai untuk foto mitra. Satu lembar kertas untuk tiap tingkat."""
    mulai(230)

    def perisai(s):
        dasar = affinity.scale(Polygon(k.shield(1)), s, s, origin=(0, 0))
        return affinity.translate(dasar, 0, -0.02)

    isi = 1.30
    penangkap(perisai(isi + 0.18 * n + 0.45), -0.02)
    for i, warna in reversed(list(enumerate(["#7DB84A", "#F2C14E", "#E9F3D8"][:n]))):
        lembar = perisai(isi + 0.17 * (i + 1)).buffer(0.02).difference(perisai(isi).buffer(-0.02))
        k.sheet(lembar, 0.03 + 0.05 * (n - 1 - i), "t" + warna, warna, 0.05, 0.012)
    k.sheet(perisai(isi).difference(perisai(isi - 0.13)), 0.03 + 0.05 * n, "bingkai", "#FFFFFF", 0.05, 0.012)
    return 230, 230


GAMBAR = {
    "bukit": (gambar_bukit, {"bukit-780": 780, "bukit-1170": 1170}),
    "matahari": (gambar_matahari, {"matahari": 320}),
    "bulan": (gambar_bulan, {"bulan": 320}),
    "koin": (gambar_koin, {"koin": 320}),
    **{f"lencana-{n}": ((lambda n=n: gambar_lencana(n)), {f"lencana-{n}": 450}) for n in (1, 2, 3)},
}

if __name__ == "__main__":
    pratinjau = "pre" in sys.argv[1:]
    OUT.mkdir(parents=True, exist_ok=True)
    for nama in [a for a in sys.argv[1:] if a in GAMBAR] or list(GAMBAR):
        buat, ukuran = GAMBAR[nama]
        w, h = buat()
        png = os.path.join(tempfile.gettempdir(), f"bukit-{nama}.png")
        simpan(png, w, h, pratinjau)
        if pratinjau:
            print(png)
            continue
        im = Image.open(png).convert("RGBA")
        for berkas, lebar in ukuran.items():
            im.resize((lebar, round(lebar * h / w)), Image.LANCZOS).save(
                OUT / f"{berkas}.webp", quality=84, method=6
            )
