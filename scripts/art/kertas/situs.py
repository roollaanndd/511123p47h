"""Ikon kertas berlapis untuk website marketing SurePath (keluarga yang sama dengan
public/art/kertas di Apps Mitra). Tiap ikon: ubin kertas putih dengan jendela
bertingkat hijau, isinya satu benda. Dibuat sendiri, tanpa aset luar.
    python situs.py [nama ...] [pre]
"""
import os, sys, math
sys.argv_keep = sys.argv[:]
sys.argv = [sys.argv[0]]
import kertas as K
from kertas import *
from shapely.geometry import Polygon, LineString, box as sbox
from shapely import affinity
from shapely.ops import unary_union
sys.argv = sys.argv_keep

RINGS = ["#FFFFFF", "#F1F6E6", "#DDEDC2", "#BCDB86", "#93C552"]
FLOOR = -0.9

def tile(g, step=0.075, dz=0.10):
    outer = g.buffer(0.16, quad_segs=16)
    import bpy
    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, FLOOR))
    bpy.context.active_object.is_shadow_catcher = True
    z = 0
    for i, c in enumerate(RINGS):
        h = affinity.translate(g.buffer(-step * i, quad_segs=16), 0.01 * i, -0.01 * i) if i else g
        sheet(outer.difference(h), z, "r%d" % i, c, 0.04 if i == 0 else K.TH, 0.012 if i == 0 else 0.006)
        z -= dz
    clip = g.buffer(0.02)
    sheet(clip, z - 0.30, "sky", "#EEF5DF")
    return z, clip

def hills(clip, z, base=-0.15, cols=("#CFE6A6", "#9CCB5B", "#5F9F41")):
    for i, c in enumerate(cols):
        sheet(wave(base - 0.28 * i, 0.07, 2.4, 0.7 + i * 1.3, x0=-2, x1=2).intersection(clip), z - 0.24 + i * 0.04, "h%d" % i, c)

def heart(s=1):
    pts = []
    for i in range(120):
        t = 2 * math.pi * i / 120
        pts.append((16 * math.sin(t) ** 3 / 17 * s, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17 * s))
    return Polygon(pts)

def cloud(x, y, s):
    return unary_union([circ(x - .32 * s, y, .26 * s), circ(x, y + .14 * s, .34 * s), circ(x + .34 * s, y, .24 * s), sbox(x - .58 * s, y - .26 * s, x + .58 * s, y)]).buffer(.0)

def lift(g, z, name, col, th=0.05):
    sheet(g, z, name, col, th, 0.012)

def ikon(which):
    K._m.clear(); reset(); world("#FFFFFF", 0.62); sun((-32, -24, 0), 1.65, 5, "#FFFDF9")
    sq = Polygon(rrect(2.3, 2.3, 0.52))
    z, clip = tile(sq)
    top = 0.12
    if which == "mobil":
        sheet(circ(0.55, 0.55, 0.24), z - 0.26, "sun", "#F2C14E"); hills(clip, z, 0.0)
        treep(-0.78, 0.05, 0.5, z - 0.16, "#146534")
        carp(0.12, -0.6, 0.78, z - 0.02, "#FFFFFF", "#0A3319")
    elif which == "perjalanan":
        hills(clip, z, -0.55)
        for (cx, cy, s) in ((-0.55, 0.45, .55), (0.6, -0.05, .45)):
            sheet(cloud(cx, cy, s).intersection(clip), z - 0.16, "cl", "#FFFFFF")
        pl = Polygon([(-0.9, 0.0), (0.75, 0.06), (0.95, 0.18), (0.75, 0.30), (-0.85, 0.22)])
        wg = Polygon([(-0.05, 0.2), (0.25, 0.2), (-0.25, 0.85), (-0.42, 0.85)])
        wg2 = Polygon([(-0.05, 0.05), (0.25, 0.05), (-0.35, -0.45), (-0.5, -0.45)])
        tl = Polygon([(-0.85, 0.15), (-0.6, 0.15), (-0.85, 0.55), (-0.98, 0.55)])
        g = affinity.scale(affinity.rotate(unary_union([pl, wg, wg2, tl]), 14, origin=(0, 0)), .72, .72, origin=(0,0))
        sheet(affinity.translate(g, 0.03, -0.05).buffer(0.05), z - 0.02, "plb", "#2B7A43", 0.05, 0.012)
        sheet(affinity.translate(g, 0.03, -0.05), z + 0.04, "plw", "#FFFFFF", 0.05, 0.012)
        
    elif which == "diri":
        hills(clip, z, -0.6)
        sh = Polygon(K.shield(1.45))
        sh = affinity.translate(sh, 0, -0.05)
        sheet(sh, z - 0.05, "shg", "#2B7A43", 0.05, 0.012)
        sheet(sh.buffer(-0.12), z + 0.0, "shl", "#BCDB86", 0.04)
        person = unary_union([circ(0, 0.28, 0.17), Polygon(rrect(0.62, 0.5, 0.24, cy=-0.22)).intersection(sbox(-1, -0.42, 1, 0.1))])
        sheet(person, z + 0.06, "ps", "#FFFFFF", 0.05, 0.012)
    elif which == "gadget":
        hills(clip, z, -0.55)
        ph = affinity.rotate(Polygon(rrect(0.95, 1.6, 0.18)), -8, origin=(0, 0))
        sheet(ph, z - 0.02, "phb", "#1B3A26", 0.06, 0.014)
        scr = affinity.rotate(Polygon(rrect(0.80, 1.42, 0.12)), -8, origin=(0, 0))
        sheet(scr, z + 0.04, "phs", "#F5F8EC", 0.02)
        sheet(affinity.rotate(circ(0, 0.1, 0.24), -8, origin=(0, 0)), z + 0.06, "phc", "#93C552", 0.02)
        sheet(affinity.rotate(Polygon(rrect(0.5, 0.08, 0.04, cy=-0.38)), -8, origin=(0, 0)), z + 0.06, "phl", "#2B7A43", 0.02)
    elif which == "kesehatan":
        hills(clip, z, -0.62)
        h = affinity.translate(heart(0.9), 0, 0.02)
        sheet(h, z - 0.02, "hb", "#2B7A43", 0.05, 0.012)
        sheet(h.buffer(-0.1), z + 0.03, "hw", "#FFFFFF", 0.05, 0.012)
        cr = unary_union([sbox(-0.08, -0.25, 0.08, 0.25), sbox(-0.25, -0.08, 0.25, 0.08)]).buffer(0.02)
        sheet(affinity.translate(cr, 0, 0.05), z + 0.08, "hc", "#93C552", 0.03)
    elif which == "iklim":
        hills(clip, z, -0.55)
        sheet(circ(0.35, 0.45, 0.30), z - 0.18, "sun", "#F2C14E")
        sheet(cloud(-0.1, 0.12, 0.7).intersection(clip), z - 0.02, "cl", "#FFFFFF", 0.05)
        for x in (-0.45, -0.1, 0.25):
            sheet(affinity.rotate(Polygon(rrect(0.07, 0.26, 0.035, cx=x, cy=-0.42)), 15, origin=(x, -0.42)), z + 0.02, "dr", "#5F9F41", 0.03)
    elif which == "rumah":
        hills(clip, z, -0.45)
        body = sbox(-0.55, -0.6, 0.55, 0.15); roof = Polygon([(-0.75, 0.08), (0, 0.72), (0.75, 0.08)])
        sheet(body, z - 0.02, "hbw", "#FFFFFF", 0.05, 0.012)
        sheet(roof, z + 0.04, "hrf", "#2B7A43", 0.05, 0.012)
        sheet(sbox(-0.13, -0.6, 0.13, -0.18), z + 0.04, "hdr", "#93C552", 0.02)
        sheet(sbox(0.22, -0.25, 0.42, -0.05), z + 0.04, "hwn", "#BCDB86", 0.02)
    elif which == "hewan":
        hills(clip, z, -0.62)
        pad = Polygon([(math.cos(t) * 0.36, math.sin(t) * 0.30 - 0.22) for t in [2 * math.pi * i / 60 for i in range(60)]])
        toes = [circ(x, y, r) for x, y, r in ((-0.42, 0.18, 0.15), (-0.15, 0.40, 0.16), (0.15, 0.40, 0.16), (0.42, 0.18, 0.15))]
        g = unary_union([pad] + toes)
        sheet(g.buffer(0.06), z - 0.02, "pwb", "#2B7A43", 0.05, 0.012)
        sheet(g, z + 0.04, "pww", "#FFFFFF", 0.05, 0.012)
    elif which == "kargo":
        hills(clip, z, -0.6)
        bx = Polygon([(-0.6, -0.55), (0.6, -0.55), (0.6, 0.35), (-0.6, 0.35)])
        sheet(bx, z - 0.02, "bxb", "#D9B77E", 0.06, 0.014)
        sheet(sbox(-0.6, 0.2, 0.6, 0.35), z + 0.05, "bxt", "#C79D5C", 0.02)
        sheet(sbox(-0.1, -0.1, 0.1, 0.35), z + 0.06, "bxs", "#FFFFFF", 0.02)
        sheet(sbox(0.25, -0.45, 0.5, -0.3), z + 0.06, "bxl", "#FFFFFF", 0.02)
    elif which == "toko":
        hills(clip, z, -0.62)
        sheet(sbox(-0.62, -0.62, 0.62, 0.12), z - 0.02, "tkb", "#FFFFFF", 0.05, 0.012)
        for i in range(5):
            x0 = -0.72 + i * 0.288
            sheet(Polygon([(x0, 0.45), (x0 + 0.288, 0.45), (x0 + 0.288, 0.12)] + [(x0 + 0.144 + 0.144 * math.cos(t), 0.12 - 0.12 * math.sin(t)) for t in [math.pi * j / 12 for j in range(13)]] + [(x0, 0.12)]), z + 0.04, "tka%d" % (i % 2), "#2B7A43" if i % 2 == 0 else "#BCDB86", 0.04, 0.01)
        sheet(sbox(-0.18, -0.62, 0.18, -0.12), z + 0.05, "tkd", "#93C552", 0.02)
    elif which == "ai":
        hills(clip, z, -0.62)
        b = Polygon(rrect(1.2, 0.85, 0.3, cy=0.12))
        tail = Polygon([(-0.25, -0.25), (-0.45, -0.55), (0.0, -0.28)])
        g = unary_union([b, tail])
        sheet(g, z - 0.02, "aib", "#2B7A43", 0.05, 0.012)
        for x in (-0.3, 0, 0.3):
            sheet(circ(x, 0.12, 0.08), z + 0.04, "aid", "#FFFFFF", 0.03)
    return

def bingkai(kind):
    K._m.clear(); reset(); world("#FFFFFF", 0.62); sun((-32, -24, 0), 1.65, 5, "#FFFDF9")
    hole = affinity.rotate(Polygon(rrect(3.86, 3.62, 0.42, cy=0.22)), -2.5, origin=(0, 0.22))
    big = sbox(-4, -4, 4, 4)
    z = 0
    for i, c in enumerate(RINGS):
        h = affinity.translate(hole.buffer(-0.085 * i, quad_segs=16), 0.012 * i, -0.012 * i) if i else hole
        sheet(big.difference(h), z, "r%d" % i, c, 0.045 if i == 0 else K.TH, 0.014 if i == 0 else 0.006)
        z -= 0.11
    import bpy
    bpy.ops.mesh.primitive_plane_add(size=10, location=(0, 0, z - 0.08))
    bpy.context.active_object.is_shadow_catcher = True
    # tanah dan garis hijau di bawah, menyambung ke bagian berikutnya
    xs = [-3 + 6 * i / 200 for i in range(201)]
    f = lambda x: -1.98 + 0.05 * math.sin(x * 1.3 + 0.4)
    g = Polygon([(x, f(x) + 0.14) for x in xs] + [(3, -4), (-3, -4)])
    sheet(g, 0.13, "gr", "#FFFFFF", 0.03, 0.008)
    sheet(LineString([(x, f(x)) for x in xs]).buffer(0.024), 0.16, "gl", "#7DB534", 0.02)
    carp(1.2, f(1.2) - 0.02, 0.72, 0.2, "#146534", "#0A3319", False, 0)
    treep(-1.85, f(-1.85) - 0.03, 0.8, 0.19, "#146534")
    return hole

if __name__ == "__main__":
    if "bingkai" in sys.argv[1:]:
        hole = bingkai("rumah")
        ortho((0, 0, 0), 0, 0, 5.0, 12)
        pre = "pre" in sys.argv[1:]
        s = 500 if pre else 1400
        out = os.environ.get("OUT", os.path.join(os.path.dirname(__file__), "out"))
        render(f"{out}/bingkai.png", s, s, 16 if pre else 72, transparent=True, view="Standard")
        b = hole.buffer(-0.085 * 4).bounds
        print("hole", [(b[0] + 2.5) / 5, (2.5 - b[3]) / 5, (b[2] + 2.5) / 5, (2.5 - b[1]) / 5])
        sys.exit(0)
    semua = ["mobil", "perjalanan", "diri", "gadget", "kesehatan", "iklim", "rumah", "hewan", "kargo", "toko", "ai"]
    pre = "pre" in sys.argv[1:]
    pilih = [a for a in sys.argv[1:] if a in semua] or semua
    out = sys.argv_keep and os.environ.get("OUT", os.path.join(os.path.dirname(__file__), "out"))
    os.makedirs(out, exist_ok=True)
    for n in pilih:
        ikon(n)
        ortho((0, 0, 0), 0, 0, 3.05, 12)
        s = 320 if pre else 720
        render(f"{out}/ikon-{n}.png", s, s, 16 if pre else 64, transparent=True, view="Standard")
        print("ok", n, flush=True)
