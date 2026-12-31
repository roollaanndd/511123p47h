"""PNG hasil Blender di out/ menjadi webp di public/art/game.

    python scripts/art/game/konversi.py

Benda Cari Beda dipotong ke isinya, dengan satu kotak potong untuk semua ragamnya supaya
ukurannya sama. Ukuran yang tercetak dipakai di tabel THINGS (components/agent/game/beda.ts)."""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT, ART = HERE / 'out', HERE.parents[2] / 'public' / 'art' / 'game'


def simpan(gambar, nama, mutu):
    gambar.save(ART / f'{nama}.webp', 'WEBP', quality=mutu, method=6)


def isi(p):
    return Image.open(p).split()[3].point(lambda v: 255 if v > 10 else 0).getbbox()


benda = {}
for p in sorted(OUT.glob('cb-*-?.png')):
    benda.setdefault(p.stem[3:-2], []).append(p)
for nama, ragam in benda.items():
    kotak = [isi(p) for p in ragam]
    potong = (min(k[0] for k in kotak), min(k[1] for k in kotak), max(k[2] for k in kotak), max(k[3] for k in kotak))
    for p in ragam:
        simpan(Image.open(p).crop(potong), f'beda-{p.stem[3:]}', 84)
    print(nama, potong[2] - potong[0], potong[3] - potong[1], ''.join(p.stem[-1] for p in ragam))
for p in OUT.glob('cb-latar-*.png'):
    simpan(Image.open(p), f'beda-{p.stem[3:]}', 80)
for pola in ('lencana-*', 'bintang', 'tokoh-*', 'biji-*', 'buah-*', 'ular-kepala'):
    for p in OUT.glob(f'{pola}.png'):
        simpan(Image.open(p), p.stem, 86)
for p in OUT.glob('ubin-*.png'):
    simpan(Image.open(p), f'ubin-{int(p.stem[5:]) + 1}', 86)
if (OUT / 'papan-congklak.png').exists():
    simpan(Image.open(OUT / 'papan-congklak.png'), 'papan-congklak', 82)
for p in OUT.glob('sampul-*.png'):
    g = Image.open(p).convert('RGB')
    simpan(g.resize((900, round(900 * g.height / g.width)), Image.LANCZOS).crop((0, 0, 900, 554)), p.stem, 80)
