"""Alamat gambar dan huruf dibuat relatif, dan hanya berkas yang dipakai yang disalin."""
import re, shutil, sys
from pathlib import Path
app, d = Path(sys.argv[1]), Path(sys.argv[2])
used = set()
for f in list(d.rglob('*.js')) + list(d.rglob('*.css')) + [d / 'index.html']:
    s = f.read_text(); up = '../' if f.suffix == '.css' else ''
    used |= set(re.findall(r'/((?:art|fonts)/[\w\-/]+\.\w+)', s))
    f.write_text(re.sub(r'(["\'(`])/((?:art|fonts)/)', lambda m: m[1] + up + m[2], s))
used |= {str(p.relative_to(app / 'public')) for p in (app / 'public/art/game').glob('*.webp') if not re.match(r'bahaya-|kartu-|latar-jalan|mobil-|sampul-tameng|tameng', p.name)}
used |= {f'fonts/{n}-latin-var.woff2' for n in ('inter', 'sora')}
for u in sorted(used):
    src = app / 'public' / u
    if src.exists(): (d / u).parent.mkdir(parents=True, exist_ok=True); shutil.copy(src, d / u)
    else: print('tidak ada', u)
fs = [p for p in d.rglob('*') if p.is_file()]; print(len(fs), 'berkas', sum(p.stat().st_size for p in fs) // 1024, 'KB')
