"""Ilustrasi "kertas berlapis" Apps Mitra: pengenalan dan layar kosong.

Sembilan adegan asli SurePath untuk public/art/kertas: jual, stnk, komisi, penawaran,
pasang, verifikasi, dan sejak v2.77.0 klaim, klien, peringkat. Tiap lembar kertas adalah bidang 2D yang ditebalkan sedikit,
ditumpuk ke dalam, lalu disinari satu matahari dari kiri atas.

Dijalankan di luar CI, dengan Python yang punya Blender sebagai modul:
    pip install bpy shapely pillow numpy
    export SORA_TTF=/lokasi/Sora-Bold.ttf      # huruf "Rp" dan pelat (lisensi OFL)
    python scripts/art/kertas/kertas.py            # semua adegan, kualitas akhir
    python scripts/art/kertas/kertas.py jual pre   # satu adegan, pratinjau cepat

Garis hijau (Y0) setinggi di tepi semua adegan supaya menyambung saat digeser.
Bagian bawah gambar sengaja hanya tanah kertas putih, karena tertutup panel.
"""

import os, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[3] / "public/art/kertas"
import bpy, math, random
from mathutils import Vector

D = bpy.data


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


_m = {}


def mat(name, col, rough=0.38, metal=0, coat=0, trans=0, emit=0, ior=1.45, sss=0, alpha=1):
    if name in _m:
        return _m[name]
    m = D.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    c = lin(col)
    b.inputs["Base Color"].default_value = c
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.12
    b.inputs["Transmission Weight"].default_value = trans
    b.inputs["IOR"].default_value = ior
    if emit:
        b.inputs["Emission Color"].default_value = c
        b.inputs["Emission Strength"].default_value = emit
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (0.1, 0.1, 0.1)
        b.inputs["Subsurface Scale"].default_value = 0.1
    _m[name] = m
    return m


def link(o, m=None, parent=None):
    bpy.context.scene.collection.objects.link(o)
    if m:
        o.data.materials.append(m)
    if parent:
        o.parent = parent
    return o


def place(o, loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    o.location = loc
    o.rotation_euler = [math.radians(a) for a in rot]
    if scale:
        o.scale = scale if isinstance(scale, tuple) else (scale,) * 3
    return o


def poly(pts, depth, bevel, m, parent=None, closed=True, res=6, holes=()):
    """bidang 2D (x,y) diekstrusi sepanjang z, tepi dibulatkan"""
    cu = D.curves.new("c", "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.extrude = max(depth / 2 - bevel, 0)
    cu.bevel_depth = bevel
    cu.bevel_resolution = res
    cu.offset = -bevel
    for ps in (pts,) + tuple(holes):
        s = cu.splines.new("POLY")
        s.points.add(len(ps) - 1)
        for i, p in enumerate(ps):
            s.points[i].co = (p[0], p[1], 0, 1)
        s.use_cyclic_u = closed
    return link(D.objects.new("p", cu), m, parent)


def rrect(w, h, r, n=10, cx=0, cy=0):
    out = []
    for x, y, a in (
        (w / 2 - r, h / 2 - r, 0),
        (-w / 2 + r, h / 2 - r, 90),
        (-w / 2 + r, -h / 2 + r, 180),
        (w / 2 - r, -h / 2 + r, 270),
    ):
        for i in range(n + 1):
            t = math.radians(a + 90 * i / n)
            out.append((cx + x + r * math.cos(t), cy + y + r * math.sin(t)))
    return out


def bez(p0, p1, p2, p3, n=14):
    return [
        tuple(
            (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t**3 * d
            for a, b, c, d in zip(p0, p1, p2, p3)
        )
        for t in [i / n for i in range(n)]
    ]


def shield(s=1):
    """Perisai SurePath sederhana: bahu lembut, ujung bawah membulat."""
    R = (
        bez((0, 0.56), (0.16, 0.47), (0.32, 0.42), (0.47, 0.41))
        + bez((0.47, 0.41), (0.50, 0.41), (0.515, 0.39), (0.515, 0.36))
        + bez((0.515, 0.36), (0.515, 0.02), (0.40, -0.36), (0.05, -0.57))
        + bez((0.05, -0.57), (0.02, -0.59), (-0.02, -0.59), (-0.05, -0.57))
    )
    L = [(-x, y) for x, y in reversed(R[1:])]
    # bangun simetris
    right = [p for p in R if p[0] >= 0]
    left = [(-x, y) for x, y in reversed(right) if x > 0]
    return [(x * s, y * s) for x, y in right + left]


def text(s, size, depth, m, parent=None, font="inter", bevel=0, align="CENTER"):
    cu = D.curves.new("tx", "FONT")
    cu.body = s
    cu.size = size
    cu.extrude = depth
    cu.bevel_depth = bevel
    cu.align_x = align
    cu.align_y = "CENTER"
    key = os.environ["SORA_TTF"]
    cu.font = next((f for f in D.fonts if f.filepath == key), None) or D.fonts.load(key)
    return link(D.objects.new("tx", cu), m, parent)


def sun(rot, power, angle=8, col="#FFF6E8"):
    l = D.lights.new("s", "SUN")
    l.energy = power
    l.angle = math.radians(angle)
    l.color = lin(col)[:3]
    o = D.objects.new("s", l)
    bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = [math.radians(a) for a in rot]
    return o


def world(col="#FFFFFF", s=1.0):
    w = D.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    b = w.node_tree.nodes["Background"]
    b.inputs[0].default_value = lin(col)
    b.inputs[1].default_value = s


def ortho(target, tilt, yaw, scale, dist=30):
    c = D.cameras.new("c")
    c.type = "ORTHO"
    c.ortho_scale = scale
    c.clip_end = 200
    o = D.objects.new("c", c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    o.rotation_euler = (math.radians(tilt), 0, math.radians(yaw))
    d = o.rotation_euler.to_matrix() @ Vector((0, 0, 1))
    o.location = Vector(target) + d * dist
    return o


def render(path, w, h, samples=64, transparent=True, view="Khronos PBR Neutral", exposure=0):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.denoiser = "OPENIMAGEDENOISE"
    s.cycles.max_bounces = 8
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.02
    s.render.film_transparent = transparent
    s.render.resolution_x = w
    s.render.resolution_y = h
    s.render.resolution_percentage = 100
    s.view_settings.view_transform = view
    s.view_settings.exposure = exposure
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


from shapely.geometry import Polygon, box as sbox
from shapely import affinity

rnd = random.Random(7)


def pap(name, col):
    if name in D.materials:
        return D.materials[name]
    m = mat(name, col, 0.85)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 38
    n.inputs["Detail"].default_value = 8
    n.inputs["Roughness"].default_value = 0.7
    bu = nt.nodes.new("ShaderNodeBump")
    bu.inputs["Strength"].default_value = 0.10
    bu.inputs["Distance"].default_value = 0.02
    nt.links.new(n.outputs[0], bu.inputs["Height"])
    nt.links.new(bu.outputs[0], b.inputs["Normal"])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    return m


TH = 0.035


def sheet(g, z, name, col, th=TH, bev=0.006):
    gs = [g] if g.geom_type == "Polygon" else list(g.geoms)
    for a in gs:
        if a.is_empty or a.area < 0.0005:
            continue
        a = a.simplify(0.002)
        o = poly(
            list(a.exterior.coords)[:-1],
            th,
            bev,
            pap(name, col),
            holes=tuple(list(i.coords)[:-1] for i in a.interiors),
        )
        o.location.z = z


BIG = sbox(-5, -4.4, 5, 4.4)


def wave(y, amp, f, ph, lo=-5, x0=-3.4, x1=3.4, slope=0, n=90):
    pts = [
        (
            x0 + (x1 - x0) * i / n,
            y
            + slope * (x0 + (x1 - x0) * i / n)
            + amp * math.sin(f * (x0 + (x1 - x0) * i / n) + ph)
            + amp * 0.35 * math.sin(f * 2.3 * (x0 + (x1 - x0) * i / n) + ph * 1.7),
        )
        for i in range(n + 1)
    ]
    return Polygon(pts + [(x1, lo), (x0, lo)])


def circ(x, y, r, n=72):
    return Polygon(
        [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    )


def smoothpath(ctrl, n=40):
    """Kurva halus (Catmull-Rom) yang melewati semua titik."""
    c = [Vector(p) for p in ctrl]
    c = [c[0] * 2 - c[1]] + c + [c[-1] * 2 - c[-2]]
    out = []
    for i in range(1, len(c) - 2):
        a, b, d, e = c[i - 1], c[i], c[i + 1], c[i + 2]
        for k in range(n):
            t = k / n
            out.append(
                0.5
                * (
                    (2 * b)
                    + (-a + d) * t
                    + (2 * a - 5 * b + 4 * d - e) * t * t
                    + (-a + 3 * b - 3 * d + e) * t**3
                )
            )
    out.append(c[-2])
    return out


def road(ctrl, ws, n=30):
    P = smoothpath([(a, b, 0) for a, b in ctrl], n)
    L, R = [], []
    N = len(P)
    for i, p in enumerate(P):
        d = P[min(i + 1, N - 1)] - P[max(i - 1, 0)]
        nr = Vector((-d.y, d.x, 0)).normalized()
        t = i / (N - 1) * (len(ws) - 1)
        k = min(int(t), len(ws) - 2)
        w = ws[k] + (ws[k + 1] - ws[k]) * (t - k)
        L.append((p.x + nr.x * w / 2, p.y + nr.y * w / 2))
        R.append((p.x - nr.x * w / 2, p.y - nr.y * w / 2))
    return Polygon(L + R[::-1]).buffer(0)


RING = [("p0", "#EFEFEF"), ("p1", "#F3F6EC"), ("p2", "#E2EFCB"), ("p3", "#C3E08F"), ("p4", "#9CCB5B")]


def window(g, step=0.085, dz=0.11, ring=RING, off=(0.012, -0.012)):
    z = 0
    for i, (n, c) in enumerate(ring):
        h = affinity.translate(g.buffer(-step * i, quad_segs=16), off[0] * i, off[1] * i) if i else g
        sheet(BIG.difference(h), z, n, c)
        z -= dz
    return z, g.buffer(-step * (len(ring) - 1))


def tr(g, **k):
    if "s" in k:
        g = affinity.scale(g, k["s"], k["s"], origin=(0, 0))
    if "r" in k:
        g = affinity.rotate(g, k["r"], origin=(0, 0))
    return affinity.translate(g, k.get("x", 0), k.get("y", 0))


def carside():
    body = Polygon(
        [(-0.78, 0.16), (0.76, 0.16)]
        + bez((0.76, 0.16), (0.84, 0.18), (0.83, 0.32), (0.76, 0.37))
        + bez((0.76, 0.37), (0.68, 0.42), (0.54, 0.44), (0.44, 0.46))
        + bez((0.44, 0.46), (0.34, 0.54), (0.24, 0.72), (0.10, 0.75))
        + bez((0.10, 0.75), (-0.12, 0.80), (-0.45, 0.80), (-0.62, 0.75))
        + bez((-0.62, 0.75), (-0.76, 0.70), (-0.80, 0.5), (-0.80, 0.40))
    )
    w1 = (
        Polygon(
            [(-0.06, 0.48)]
            + bez((-0.06, 0.48), (-0.06, 0.60), (-0.06, 0.64), (-0.06, 0.67))
            + bez((-0.06, 0.67), (0.10, 0.67), (0.16, 0.62), (0.30, 0.48))
        )
        .buffer(-0.01)
        .buffer(0.02)
    )
    w2 = sbox(-0.38, 0.48, -0.13, 0.675).buffer(0.01)
    w3 = Polygon([(-0.45, 0.48), (-0.45, 0.675), (-0.58, 0.66), (-0.67, 0.58), (-0.68, 0.48)]).buffer(0.01)
    return body.buffer(0.0), [w1, w2, w3]


def carp(x, y, s, z, c1, c2="#0D4422", flip=False, r=0):
    b, w = carside()
    f = (lambda g: affinity.scale(g, -1, 1, origin=(0, 0))) if flip else (lambda g: g)
    hole = b
    for a in w:
        hole = hole.difference(a)
    for a in (-0.46, 0.46):
        hole = hole.difference(circ(a, 0.17, 0.19))
    sheet(tr(f(b.buffer(-0.02)), x=x, y=y, s=s, r=r), z, "cin" + c2, c2)
    sheet(tr(f(hole), x=x, y=y, s=s, r=r), z + 0.055, "cb" + c1, c1)
    dl = (
        Polygon([(-0.10, 0.24), (-0.085, 0.24), (-0.085, 0.46), (-0.10, 0.46)])
        .union(sbox(-0.04, 0.40, 0.05, 0.418))
        .union(sbox(-0.36, 0.40, -0.27, 0.418))
    )
    sheet(
        tr(f(dl), x=x, y=y, s=s, r=r),
        z + 0.088,
        "dl" + c1,
        "#D5D8D3" if c1 == "#FFFFFF" else "#0D4422",
        0.004,
        0.001,
    )
    hl = Polygon(
        bez((0.80, 0.24), (0.86, 0.27), (0.84, 0.33), (0.755, 0.355))
        + bez((0.755, 0.355), (0.72, 0.33), (0.74, 0.26), (0.80, 0.24))
    )
    sheet(tr(f(hl), x=x, y=y, s=s, r=r), z + 0.07, "hl", "#F2C14E", 0.03, 0.004)
    tlb = sbox(-0.815, 0.36, -0.775, 0.47).buffer(0.008)
    sheet(tr(f(tlb), x=x, y=y, s=s, r=r), z + 0.07, "tlb", "#C8503C", 0.03, 0.004)
    for a in (-0.46, 0.46):
        sheet(tr(f(circ(a, 0.17, 0.155)), x=x, y=y, s=s, r=r), z + 0.05, "cw", "#1B1E1C")
        sheet(tr(f(circ(a, 0.17, 0.075)), x=x, y=y, s=s, r=r), z + 0.09, "cwh", "#F3F3F1")


def leafp(x, y, l, w, r, z, c):
    g = Polygon(
        bez((0, 0), (w, l * 0.2), (w, l * 0.7), (0, l)) + bez((0, l), (-w, l * 0.7), (-w, l * 0.2), (0, 0))
    )
    a = affinity.translate(affinity.rotate(g, r, origin=(0, 0)), x, y)
    v = affinity.translate(
        affinity.rotate(
            Polygon([(-0.008, 0), (0.008, 0), (0.003, l * 0.86), (-0.003, l * 0.86)]), r, origin=(0, 0)
        ),
        x,
        y,
    )
    sheet(a.difference(v), z, "lf" + c, c)


def treep(x, y, s, z, c):
    sheet(tr(sbox(-0.02, 0, 0.02, 0.3), x=x, y=y, s=s), z - 0.02, "trk", "#8A6B49")
    sheet(
        tr(circ(0, 0.40, 0.19).union(circ(0.12, 0.30, 0.12)).union(circ(-0.11, 0.31, 0.11)), x=x, y=y, s=s),
        z,
        "tr" + c,
        c,
    )


Y0 = -1.80


def lerp(xs, ys, x):
    if x <= xs[0]:
        return ys[0]
    for a, b, p, q in zip(xs, xs[1:], ys, ys[1:]):
        if x <= b:
            t = (x - a) / (b - a)
            t = t * t * (3 - 2 * t)
            return p + (q - p) * t
    return ys[-1]


def ground(f, line=True, x0=-5, x1=5, lx0=None, plus=None):
    xs = [x0 + (x1 - x0) * i / 240 for i in range(241)]
    top = [(x, f(x) + 0.17) for x in xs]
    g = Polygon(top + [(x1, -5), (x0, -5)])
    g = g.union(plus).buffer(0.16).buffer(-0.16) if plus else g
    sheet(g, 0.125, "gr", "#FFFFFF", 0.03, 0.008)
    if line:
        from shapely.geometry import LineString

        ln = LineString([(x, f(x)) for x in xs if lx0 is None or x >= lx0]).buffer(0.026)
        sheet(ln, 0.15, "gl", "#7DB534", 0.02)


def adegan(which):
    _m.clear()
    reset()
    world("#FFFFFF", 0.55)
    sun((-30, -26, 0), 1.72, 4, "#FFFDF9")
    if which == "jual":  # HP: jendela ke perjalanan
        ph = affinity.rotate(Polygon(rrect(2.02, 3.25, 0.36)), -5, origin=(0, 0))
        ph = affinity.translate(ph, 0, 0.18)
        fr = ph.buffer(0.10)
        sheet(fr.difference(ph), 0.07, "frame", "#FFFFFF", 0.05, 0.014)
        z, inn = window(ph, 0.075, 0.10)
        clip = ph.buffer(0.02)
        sheet(clip, z - 0.62 * 0.55, "sky", "#F4F7E6")
        sheet(circ(0.32, 0.98, 0.36), z - 0.54 * 0.55, "sunp", "#F2C14E")
        sheet(
            circ(0.32, 0.98, 0.52).difference(circ(0.32, 0.98, 0.44)).intersection(clip),
            z - 0.58 * 0.55,
            "halo",
            "#F9E7B4",
        )
        for i, (y, a, f, p, c) in enumerate(
            (
                (0.62, 0.13, 2.2, 0.4, "#CFE6A6"),
                (0.32, 0.12, 2.6, 1.9, "#9CCB5B"),
                (-0.05, 0.12, 2.1, 3.5, "#5F9F41"),
                (-0.48, 0.10, 2.4, 0.9, "#2B7A43"),
            )
        ):
            sheet(wave(y, a, f, p).intersection(clip), z - 0.46 * 0.55 + i * 0.05, "h" + str(i), c)
        for x, h, w in ((-0.72, 0.42, 0.17), (-0.52, 0.62, 0.15), (-0.34, 0.36, 0.16)):
            sheet(
                sbox(x, 0.10, x + w, 0.40 + h).difference(
                    sbox(x + w * 0.3, 0.55, x + w * 0.7, 0.40 + h - 0.1)
                ),
                z - 0.42 * 0.55,
                "city",
                "#E9F2D2",
            )
        r1 = road(
            [(0.16, -0.26), (-0.14, -0.60), (0.16, -1.00), (-0.02, -1.40), (0.06, -1.75)],
            [0.07, 0.15, 0.27, 0.38, 0.44],
        )
        sheet(r1.intersection(clip), z - 0.08 * 0.55, "rd", "#FFFFFF")
        isl = affinity.translate(
            affinity.rotate(Polygon(rrect(0.46, 0.135, 0.066)), -5, origin=(0, 0)), 0.122, 1.475
        )
        sheet(isl, -0.375, "isl", "#1B1E1C", 0.02, 0.006)
        for bx, by, bl in ((1.14, 0.62, 0.42),):
            bt = affinity.rotate(
                affinity.translate(Polygon(rrect(0.075, bl, 0.03)), bx, by), -5, origin=(0, 0)
            )
            sheet(bt, 0.05, "btn", "#EDEDEA", 0.05, 0.01)
        R2 = [(-0.02, -1.16), (0.14, -1.56), (0.80, -1.76), (1.9, Y0), (3.4, Y0), (5, Y0)]
        r2 = road(R2, [0.42, 0.44, 0.42, 0.34, 0.34, 0.34])
        ground(
            lambda x: lerp((-1.9, -0.6, 0.7, 1.9), (Y0 - 0.16, Y0 - 0.10, Y0 + 0.03, Y0), x),
            line=False,
            plus=r2.difference(ph.buffer(-0.02)),
        )
        ln = road(R2, [0.05, 0.052, 0.052, 0.052, 0.052, 0.052])
        sheet(ln.difference(ph.buffer(-0.02)), 0.15, "gl", "#7DB534", 0.02)
        ln1 = road(
            [(0.16, -0.26), (-0.14, -0.60), (0.16, -1.00), (-0.02, -1.40), (0.06, -1.75)],
            [0.012, 0.02, 0.034, 0.045, 0.05],
        )
        sheet(ln1.intersection(clip), z - 0.05 * 0.55, "gl", "#7DB534", 0.02)
        treep(0.62, -0.52, 0.72, z - 0.02 * 0.55, "#0F5A2E")
        treep(-0.62, -0.70, 0.62, z - 0.0 * 0.55, "#146534")
        carp(1.18, -1.80, 0.62, 0.205, "#146534", "#0A3319", False, -3)
    if which == "stnk":  # STNK: kartu terbuka jadi mobil
        cd = affinity.translate(affinity.rotate(Polygon(rrect(3.02, 2.10, 0.20)), 4, origin=(0, 0)), 0, 0.42)
        z, inn = window(cd, 0.07, 0.10)
        clip = cd.buffer(0.02)
        sheet(cd.buffer(0.09).difference(cd), 0.07, "frame", "#FFFFFF", 0.05, 0.014)
        sheet(clip, z - 0.50 * 0.55, "sky", "#F4F7E6")
        sheet(wave(0.36, 0.10, 2.3, 0.6).intersection(clip), z - 0.42 * 0.55, "h0", "#CFE6A6")
        sheet(wave(0.10, 0.09, 2.6, 2.2).intersection(clip), z - 0.34 * 0.55, "h1", "#9CCB5B")
        sheet(circ(-0.78, 0.98, 0.22), z - 0.46 * 0.55, "sunp", "#F2C14E")
        sheet(wave(-0.20, 0.02, 1.2, 0.3).intersection(clip), z - 0.22 * 0.55, "rg", "#2B7A43")
        treep(-1.02, -0.20, 0.8, z - 0.16 * 0.55, "#146534")
        treep(1.0, -0.16, 0.66, z - 0.18 * 0.55, "#0F5A2E")
        carp(0.04, -0.42, 1.12, z - 0.05 * 0.55, "#FFFFFF", "#0A3319")
        X, Y, L, r = 1.80, 1.32, 0.42, 0.17
        for sx in (-1, 1):
            for sy in (-1, 1):
                from shapely.geometry import LineString

                pts = (
                    [(sx * (X - L), sy * Y)]
                    + [
                        (sx * (X - r + r * math.sin(t)), sy * (Y - r + r * math.cos(t)))
                        for t in [math.pi / 2 * i / 8 for i in range(9)]
                    ]
                    + [(sx * X, sy * (Y - L))]
                )
                g = affinity.translate(
                    affinity.rotate(LineString(pts).buffer(0.045), 4, origin=(0, 0)), 0, 0.42
                )
                sheet(g, 0.16, "cr", "#7DB534", 0.05, 0.012)
        pl = affinity.rotate(Polygon(rrect(1.62, 0.50, 0.09)), -3, origin=(0, 0))
        pl = affinity.translate(pl, 0.0, -1.42)
        sheet(pl, 0.16, "pl", "#FFFFFF", 0.05, 0.012)
        ground(lambda x: lerp((-1.9, 0, 1.9), (Y0, Y0 - 0.08, Y0), x))
        t = text("B 1234 SP", 0.29, 0.012, pap("ink", "#1B1E1C"), None, "sora")
        place(t, (0, -1.42, 0.20), (0, 0, -3))
    if which == "komisi":  # Perisai: tumbuh di dalamnya
        sh = affinity.translate(affinity.scale(Polygon(shield(1)), 3.05, 3.05, origin=(0, 0)), 0, 0.28)
        z, inn = window(sh, 0.085, 0.10)
        clip = sh.buffer(0.02)
        sheet(sh.buffer(0.10).difference(sh), 0.07, "frame", "#FFFFFF", 0.05, 0.014)
        sheet(clip, z - 0.60 * 0.55, "sky", "#F4F7E6")
        sheet(
            circ(0, 0.72, 0.74).difference(circ(0, 0.72, 0.66)).intersection(clip),
            z - 0.55 * 0.55,
            "halo",
            "#F9E7B4",
        )
        sheet(circ(0, 0.72, 0.56), z - 0.50 * 0.55, "sunp", "#F2C14E")
        sheet(circ(0, 0.72, 0.46).difference(circ(0, 0.72, 0.42)), z - 0.46 * 0.55, "sund", "#D99A2B")
        t = text("Rp", 0.44, 0.012, pap("sund", "#D99A2B"), None, "sora")
        place(t, (0, 0.72, z - 0.455 * 0.55))
        for i, (y, a, f, p, c) in enumerate(
            (
                (0.05, 0.10, 2.2, 0.7, "#CFE6A6"),
                (-0.25, 0.10, 2.5, 2.4, "#9CCB5B"),
                (-0.56, 0.08, 2.2, 3.9, "#5F9F41"),
                (-0.90, 0.06, 2.4, 1.2, "#2B7A43"),
            )
        ):
            sheet(wave(y, a, f, p).intersection(clip), z - 0.42 * 0.55 + i * 0.048, "h" + str(i), c)
        st = road([(0, -1.0), (0.03, -0.6), (-0.02, -0.2), (0, 0.12)], [0.085, 0.075, 0.06, 0.05])
        sheet(st, z - 0.04 * 0.55, "stem", "#146534")
        leafp(0, 0.08, 0.86, 0.30, -52, z + 0.03, "#146534")
        leafp(0, 0.10, 0.80, 0.28, 50, z + 0.0, "#7DB534")
        leafp(0.01, -0.34, 0.42, 0.15, 62, z - 0.0 * 0.55, "#A9D568")
        leafp(0, 0.12, 0.40, 0.14, 2, z + 0.07, "#A9D568")
        pass
        ground(lambda x: Y0 - (0.05 * (1 + math.cos(x * math.pi / 1.9)) if abs(x) < 1.9 else 0))

    def dash(pts, r, z, seg=0.16, gap=0.12):
        from shapely.geometry import LineString
        from shapely.ops import substring

        L = LineString(pts)
        d = 0
        while d < L.length - seg * 0.5:
            sheet(substring(L, d, min(d + seg, L.length)).buffer(r), z, "gl", "#7DB534", 0.02, 0.004)
            d += seg + gap

    def hills(clip, z, rows):
        for i, (y, a, f, p, c) in enumerate(rows):
            sheet(wave(y, a, f, p).intersection(clip), z - 0.46 * 0.55 + i * 0.05, "h" + str(i), c)

    if which == "penawaran":  # Kirim penawaran: lembar dokumen, pesawat kertas
        d = affinity.translate(
            affinity.rotate(Polygon(rrect(2.3, 2.95, 0.20)), -4, origin=(0, 0)), -0.12, 0.10
        )
        z, inn = window(d, 0.07, 0.10)
        clip = d.buffer(0.02)
        sheet(d.buffer(0.09).difference(d), 0.07, "frame", "#FFFFFF", 0.05, 0.014)
        sheet(clip, z - 0.62 * 0.55, "sky", "#F4F7E6")
        T4 = lambda g: affinity.translate(affinity.rotate(g, -4, origin=(0, 0)), -0.12, 0.10)
        hills(
            clip,
            z,
            (
                (-0.10, 0.10, 2.2, 0.4, "#CFE6A6"),
                (-0.42, 0.10, 2.6, 1.9, "#9CCB5B"),
                (-0.72, 0.09, 2.1, 3.5, "#5F9F41"),
                (-1.0, 0.07, 2.4, 0.9, "#2B7A43"),
            ),
        )
        for x0, x1, y, c in (
            (-0.72, 0.10, 1.02, "#2B7A43"),
            (-0.72, 0.55, 0.76, "#B9D993"),
            (-0.72, 0.36, 0.56, "#B9D993"),
        ):
            sheet(
                T4(Polygon(rrect(x1 - x0, 0.11, 0.054, cx=(x0 + x1) / 2, cy=y))),
                z - 0.10 * 0.55,
                "ln" + c,
                c,
                0.03,
                0.008,
            )
        treep(-0.70, -0.98, 0.70, z - 0.02 * 0.55, "#0F5A2E")
        carp(0.04, -1.16, 0.74, z + 0.0, "#FFFFFF", "#0A3319")
        # pesawat kertas: dua sayap dan lipatan
        PX, PY, S, R = 1.30, 1.12, 1.0, 6
        pp = lambda q: affinity.translate(
            affinity.rotate(affinity.scale(Polygon(q), S, S, origin=(0, 0)), R, origin=(0, 0)), PX, PY
        )
        sheet(pp([(0.62, 0.42), (-0.18, -0.12), (-0.10, -0.52)]), 0.20, "plb", "#5F9F41", 0.03, 0.004)
        sheet(pp([(0.62, 0.42), (-0.10, -0.52), (0.06, -0.20)]), 0.24, "plc", "#2B7A43", 0.03, 0.004)
        sheet(pp([(0.62, 0.42), (-0.72, 0.06), (-0.18, -0.12)]), 0.27, "pla", "#FFFFFF", 0.03, 0.004)
        sheet(pp([(0.62, 0.42), (0.06, -0.20), (0.30, -0.36)]), 0.27, "pla", "#FFFFFF", 0.03, 0.004)
        dash(bez((1.30, -1.50), (2.35, -1.25), (1.95, -0.10), (1.24, 0.46), 40) + [(1.24, 0.46)], 0.026, 0.16)
        ground(lambda x: Y0 + 0.03 * math.sin(x * math.pi / 1.9) * (1 if abs(x) < 1.9 else 0), True)
    if which == "pasang":  # Pasang di HP: ikon SurePath di layar utama
        ph = affinity.translate(affinity.rotate(Polygon(rrect(2.02, 3.25, 0.36)), 4, origin=(0, 0)), 0, 0.18)
        T5 = lambda g: affinity.translate(affinity.rotate(g, 4, origin=(0, 0)), 0, 0.18)
        sheet(ph.buffer(0.10).difference(ph), 0.07, "frame", "#FFFFFF", 0.05, 0.014)
        z, inn = window(ph, 0.075, 0.10)
        clip = ph.buffer(0.02)
        sheet(T5(Polygon(rrect(0.075, 0.42, 0.03, cx=-1.14, cy=0.52))), 0.05, "btn", "#EDEDEA", 0.05, 0.01)
        sheet(clip, z - 0.62 * 0.55, "sky", "#F4F7E6")
        hills(
            clip,
            z,
            (
                (-0.30, 0.12, 2.2, 0.4, "#CFE6A6"),
                (-0.62, 0.11, 2.6, 1.9, "#9CCB5B"),
                (-0.95, 0.10, 2.1, 3.5, "#5F9F41"),
                (-1.22, 0.08, 2.4, 0.9, "#2B7A43"),
            ),
        )
        sheet(T5(Polygon(rrect(0.46, 0.135, 0.066, cy=1.30))), -0.375, "isl", "#1B1E1C", 0.02, 0.006)
        CO = ["#DDECC3", "#C3E08F", "#DDECC3", "#F2C14E", "#9CCB5B", "#DDECC3"]
        k = 0
        for yy in (0.82, -0.98):
            for xx in (-0.46, 0, 0.46):
                sheet(
                    T5(Polygon(rrect(0.34, 0.34, 0.09, cx=xx, cy=yy))),
                    z - 0.02,
                    "ap" + CO[k],
                    CO[k] if yy > 0 else "#EEF6E0",
                    0.04,
                    0.01,
                )
                k += 1
        sheet(T5(Polygon(rrect(1.16, 1.16, 0.28, cy=-0.02))), 0.10, "apw", "#FFFFFF", 0.06, 0.016)
        sg = affinity.scale(Polygon(shield(1)), 0.72, 0.72, origin=(0, 0))
        sheet(T5(affinity.translate(sg, 0, -0.01)), 0.155, "shg", "#146534", 0.04, 0.010)
        sheet(
            T5(
                affinity.translate(
                    affinity.scale(Polygon(shield(1)), 0.72, 0.72, origin=(0, 0)).intersection(
                        sbox(-1, -1, 0, 1)
                    ),
                    0,
                    -0.01,
                )
            ),
            0.17,
            "shl",
            "#7DB534",
            0.04,
            0.010,
        )
        from shapely.geometry import LineString

        sheet(
            T5(LineString([(-0.15, 0.0), (-0.03, -0.12), (0.17, 0.12)]).buffer(0.045)),
            0.21,
            "ck",
            "#FFFFFF",
            0.03,
            0.008,
        )
        ground(lambda x: Y0 - (0.04 * (1 + math.cos(x * math.pi / 1.9)) if abs(x) < 1.9 else 0))
    if which == "verifikasi":  # Verifikasi: kartu identitas, tanda centang
        cd = affinity.translate(affinity.rotate(Polygon(rrect(3.02, 2.10, 0.20)), 4, origin=(0, 0)), 0, 0.22)
        T6 = lambda g: affinity.translate(affinity.rotate(g, 4, origin=(0, 0)), 0, 0.22)
        z, inn = window(cd, 0.07, 0.10)
        clip = cd.buffer(0.02)
        sheet(cd.buffer(0.09).difference(cd), 0.07, "frame", "#FFFFFF", 0.05, 0.014)
        sheet(clip, z - 0.62 * 0.55, "sky", "#F4F7E6")
        hills(
            clip,
            z,
            (
                (-0.02, 0.10, 2.3, 0.6, "#CFE6A6"),
                (-0.26, 0.09, 2.6, 2.2, "#9CCB5B"),
                (-0.50, 0.05, 1.6, 0.3, "#5F9F41"),
            ),
        )
        fo = Polygon(rrect(0.98, 1.16, 0.14, cx=-0.70, cy=0.0))
        sheet(T6(fo), z - 0.02, "fo", "#FFFFFF", 0.03, 0.008)
        sheet(T6(fo.buffer(-0.07)), z + 0.02, "fo2", "#CFE6A6", 0.02, 0.004)
        sheet(
            T6(
                Polygon(
                    [
                        (-0.70 + 0.40 * math.cos(t), -0.51 + 0.44 * math.sin(t))
                        for t in [math.pi * i / 40 for i in range(41)]
                    ]
                ).intersection(fo.buffer(-0.07))
            ),
            z + 0.05,
            "bs",
            "#146534",
            0.03,
            0.008,
        )
        sheet(T6(circ(-0.70, 0.13, 0.20)), z + 0.08, "hd", "#2B7A43", 0.03, 0.008)
        for w, y, c in ((1.0, 0.40, "#2B7A43"), (0.82, 0.16, "#FFFFFF"), (0.94, -0.06, "#FFFFFF")):
            sheet(
                T6(Polygon(rrect(w, 0.12, 0.058, cx=0.02 + w / 2, cy=y))), z + 0.02, "ln" + c, c, 0.03, 0.008
            )
        from shapely.geometry import LineString

        BX, BY = 1.30, -0.72
        sheet(circ(BX, BY, 0.50), 0.15, "bdw", "#FFFFFF", 0.05, 0.014)
        sheet(circ(BX, BY, 0.41), 0.20, "bdg", "#7DB534", 0.05, 0.014)
        sheet(
            LineString([(BX, BY + 0.21), (BX, BY), (BX + 0.16, BY - 0.09)]).buffer(0.045),
            0.25,
            "ck",
            "#FFFFFF",
            0.04,
            0.010,
        )
        ground(lambda x: Y0 - (0.03 * (1 + math.cos(x * math.pi / 1.9)) if abs(x) < 1.9 else 0))

    if which == "klaim":  # Payung kertas di atas mobil: dijaga sampai selesai
        CX, CY, RX, H, TILT = 0.0, 0.34, 1.92, 1.42, -7
        Tu = lambda g: affinity.rotate(g, TILT, origin=(CX, CY))

        def rusuk(k, n=36):
            """Garis rusuk payung dari pucuk ke tepi, k dari -1 sampai 1."""
            return [(CX + k * RX * math.sin(math.pi / 2 * t / n), CY + H * math.cos(math.pi / 2 * t / n)) for t in range(n + 1)]

        ks = [-1, -0.62, -0.21, 0.21, 0.62, 1]
        lengkung = [circ(CX + RX * (a + b) / 2, CY - 0.10, RX * (b - a) / 2 * 1.02) for a, b in zip(ks, ks[1:])]
        lengkung = [affinity.scale(c, 1, 0.55) for c in lengkung]
        bidang = [Polygon(rusuk(a) + rusuk(b)[::-1]).buffer(0) for a, b in zip(ks, ks[1:])]
        bidang = [b.difference(c) for b, c in zip(bidang, lengkung)]
        penuh = Polygon(rusuk(-1) + rusuk(1)[::-1]).buffer(0)
        for c in lengkung:
            penuh = penuh.difference(c)
        sheet(BIG, 0, "p0", "#EFEFEF")
        sheet(circ(1.72, 1.62, 0.44), 0.04, "sunp", "#F2C14E", 0.03, 0.008)
        sheet(circ(1.72, 1.62, 0.62).difference(circ(1.72, 1.62, 0.54)), 0.03, "halo", "#F9E7B4", 0.03, 0.008)
        sheet(Tu(sbox(CX - 0.04, -1.55, CX + 0.04, CY + 0.6)), 0.10, "tiang", "#DADDD6", 0.05, 0.012)
        for i, (n, c) in enumerate((("p0w", "#FFFFFF"), ("p2", "#E2EFCB"), ("p3", "#C3E08F"))):
            sheet(Tu(penuh.buffer(0.10 - 0.045 * i)), 0.16 + 0.06 * i, n, c, 0.05, 0.012)
        for b, c, dz in zip(bidang, ("#5F9F41", "#9CCB5B", "#2B7A43", "#7DB534", "#146534"), (0, 0.05, 0.10, 0.05, 0)):
            sheet(Tu(b.buffer(-0.018)), 0.36 + dz, "py" + c, c, 0.04, 0.012)
        sheet(Tu(circ(CX, CY + H + 0.06, 0.085)), 0.46, "p0w", "#FFFFFF", 0.05, 0.014)
        tetes = Polygon(bez((0, 0.17), (0.09, 0.02), (0.075, -0.08), (0, -0.08)) + bez((0, -0.08), (-0.075, -0.08), (-0.09, 0.02), (0, 0.17)))
        for x, y, k, c in (
            (-2.42, 1.62, 1.0, "#9CCB5B"), (-1.72, 2.02, 0.8, "#C3E08F"), (-2.72, 0.72, 0.8, "#C3E08F"), (-2.22, 0.06, 1.0, "#9CCB5B"),
            (-2.60, -0.78, 0.9, "#C3E08F"), (2.62, 0.86, 0.9, "#9CCB5B"), (2.34, -0.02, 0.8, "#C3E08F"), (2.66, -0.80, 1.0, "#9CCB5B"),
        ):
            sheet(tr(tetes, x=x, y=y, s=k * 1.15, r=-12), 0.08, "tt" + c, c, 0.035, 0.010)
        ground(lambda x: Y0)
        carp(0.04, -1.80, 1.24, 0.24, "#FFFFFF", "#0A3319")
    if which == "klien":  # Tiga jendela bundar: orang-orang yang Anda jaga
        BUL = ((-1.62, -0.36, 0.74), (0, 0.34, 1.16), (1.62, -0.36, 0.74))
        g = None
        for x, y, r in BUL:
            g = circ(x, y, r) if g is None else g.union(circ(x, y, r))
        sheet(g.buffer(0.09).difference(g), 0.07, "frame", "#FFFFFF", 0.05, 0.014)
        z, inn = window(g, 0.062, 0.09)
        for (x, y, r), latar, bukit, badan in zip(BUL, ("#E2EFCB", "#F4F7E6", "#E2EFCB"), ("#C3E08F", "#CFE6A6", "#C3E08F"), ("#5F9F41", "#2B7A43", "#146534")):
            c = circ(x, y, r + 0.02)
            sheet(c, z - 0.34, "lt" + latar, latar)
            sheet(wave(y - r * 0.18, 0.06, 2.4, x).intersection(c), z - 0.28, "bk" + bukit, bukit)
            sheet(circ(x, y + r * 0.20, r * 0.30), z - 0.10, "kp" + badan, badan, 0.04, 0.012)
            sheet(affinity.scale(circ(x, y - r * 0.86, r * 0.66), 1, 0.98).intersection(c), z - 0.16, "kp" + badan, badan, 0.04, 0.012)
        sheet(circ(0.86, -0.56, 0.40), 0.16, "bdw", "#FFFFFF", 0.05, 0.014)
        sheet(circ(0.86, -0.56, 0.32), 0.21, "bdg", "#7DB534", 0.05, 0.014)
        sheet(sbox(0.86 - 0.16, -0.56 - 0.035, 0.86 + 0.16, -0.56 + 0.035).union(sbox(0.86 - 0.035, -0.56 - 0.16, 0.86 + 0.035, -0.56 + 0.16)).buffer(0.012), 0.26, "ck", "#FFFFFF", 0.04, 0.010)
        ground(lambda x: Y0)
    if which == "peringkat":  # Podium di jendela bundar, bintang emas di puncaknya
        g = circ(0, 0.14, 1.66)
        sheet(g.buffer(0.10).difference(g), 0.07, "frame", "#FFFFFF", 0.05, 0.014)
        z, inn = window(g, 0.08, 0.10)
        clip = g.buffer(0.02)
        sheet(clip, z - 0.40, "sky", "#F4F7E6")
        sheet(circ(0, 0.74, 0.70).difference(circ(0, 0.74, 0.62)).intersection(clip), z - 0.36, "halo", "#F9E7B4")
        hills(clip, z, ((0.02, 0.10, 2.2, 0.7, "#CFE6A6"), (-0.36, 0.09, 2.5, 2.4, "#9CCB5B")))
        for x, y1, w, c, dz in ((-0.62, -0.34, 0.60, "#5F9F41", 0.0), (0.62, -0.52, 0.60, "#7DB534", 0.0), (0, 0.02, 0.68, "#2B7A43", 0.07)):
            sheet(sbox(x - w / 2, -2.2, x + w / 2, y1).buffer(0.03).intersection(clip), z - 0.06 + dz, "pd" + c, c, 0.05, 0.014)
        bintang = Polygon([((0.50 if k % 2 == 0 else 0.225) * math.sin(math.pi * k / 5), 0.74 + (0.50 if k % 2 == 0 else 0.225) * math.cos(math.pi * k / 5)) for k in range(10)]).buffer(0.05)
        sheet(bintang, z + 0.06, "sunp", "#F2C14E", 0.05, 0.016)
        for n, x, y in (("1", 0, -0.36), ("2", -0.62, -0.66), ("3", 0.62, -0.82)):
            t = text(n, 0.34, 0.012, pap("putih", "#FFFFFF"), None, "sora")
            place(t, (x, y, z + (0.10 if n == "1" else 0.03)))
        for sx in (-1, 1):
            for k in range(4):
                a = math.radians(-58 + 26 * k)
                leafp(sx * 1.98 * math.cos(a), 0.10 + 1.98 * math.sin(a), 0.44, 0.13, sx * (-34 + 20 * k) * 1.0, 0.16, "#7DB534" if k % 2 else "#2B7A43")
        ground(lambda x: Y0 - (0.05 * (1 + math.cos(x * math.pi / 1.9)) if abs(x) < 1.9 else 0))


KERTAS = 243  # abu kanvas: sama dengan .agp-stage di src/styles/agent-paper.css


def akhiri(src, name):
    """Warna kertas dasar disamakan dengan latar halaman, lalu dua ukuran WebP."""
    im = np.asarray(Image.open(src).convert("RGB")).astype(float)
    h, w, _ = im.shape
    a, b = int(h * 0.12), int(w * 0.2)
    dasar = np.median(np.concatenate([im[:a, :b].reshape(-1, 3), im[:a, -b:].reshape(-1, 3)]), axis=0)
    tanah = np.median(im[-int(h * 0.04) :].reshape(-1, 3), axis=0)
    for c in range(3):
        im[..., c] = np.interp(
            im[..., c], [0, 120, dasar[c], max(tanah[c], dasar[c] + 4), 255], [0, 120, KERTAS, 254, 255]
        )
    hasil = Image.fromarray(np.clip(im, 0, 255).astype("uint8"))
    for s in (1680, 840):
        hasil.resize((s, s * h // w), Image.LANCZOS).save(OUT / f"{name}-{s}.webp", quality=88, method=6)


if __name__ == "__main__":
    semua = ["jual", "stnk", "komisi", "penawaran", "pasang", "verifikasi", "klaim", "klien", "peringkat"]
    pratinjau = "pre" in sys.argv[1:]
    pilih = [a for a in sys.argv[1:] if a in semua] or semua
    skala, sampel = (0.42, 20) if pratinjau else (1, 72)
    for name in pilih:
        adegan(name)
        ortho((0, 0.33, 0), 0, 0, 5.45 * 1.4, 12)
        png = os.path.join(tempfile.gettempdir(), f"kertas-{name}.png")
        render(png, int(1680 * skala), int(1200 * skala), sampel, transparent=False, view="Standard")
        if pratinjau:
            print(png)
        else:
            akhiri(png, name)
