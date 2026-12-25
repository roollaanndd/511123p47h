"""Gambar game Agent App: kertas berlapis, bahan dan cahaya dari ../kertas/kertas.py.

Karya asli SurePath, tanpa aset pihak ketiga. Butuh Blender sebagai modul (bpy),
shapely, numpy, Pillow, dan huruf Sora (lisensi OFL):

    export SORA_TTF=/lokasi/Sora-Bold.ttf
    python scripts/art/game/seni.py bahaya juragan [pre]
    python scripts/art/game/adegan.py latar [pre]

Hasilnya PNG transparan di scripts/art/game/out (tidak ikut repo), lalu diubah ke
public/art/game/<nama>.webp, paling besar 20 KB per gambar. `pre` = pratinjau cepat.
"""
import sys, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'kertas'))
import kertas as k
import bpy
from shapely.geometry import Polygon, box as sbox, LineString, Point
from shapely import affinity
from shapely.ops import unary_union
D=bpy.data
OUT=Path(__file__).resolve().parent/'out'; OUT.mkdir(exist_ok=True); PRE='pre' in sys.argv
FOREST='#146534'; DEEP='#0D4422'; MID='#2B7A43'; LEAF='#7DB534'; LIME='#A9D568'; PALE='#CFE6A6'; MINT='#EAF4DA'; PAPER='#FBFBF8'; GOLD='#F2C14E'; INK='#1B1E1C'
ORANGE='#E5863A'; ORANGED='#B85E1C'; ORANGEP='#F8D9B5'; RED='#C8503C'; JADE='#2F8F80'; JADEP='#BFE3D8'; STONE='#D9D6CC'; WOOD='#B98A55'; WOODD='#8A6136'
_pap=k.pap
def pap(name,col):
    m=_pap(name,col); m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=.12; return m
k.pap=pap
def start(sunp=1.72):
    k._m.clear(); k.reset(); k.world('#FFFFFF',.55); k.sun((-30,-26,0),sunp,4,'#FFFDF9')
def catcher(z=-.03,size=60):
    import bmesh
    me=D.meshes.new('g'); bm=bmesh.new(); bmesh.ops.create_grid(bm,x_segments=1,y_segments=1,size=size/2); bm.to_mesh(me); bm.free()
    o=k.link(D.objects.new('g',me),k.mat('ground','#FAFAFA',.9)); o.location.z=z; o.is_shadow_catcher=True
def shot(name,w,h,view_w,cx=0,cy=0,samples=96):
    """w,h px akhir (sudah @3x); view_w lebar pandang dalam satuan"""
    s=.5 if PRE else 1; W,H=int(w*s),int(h*s)
    k.ortho((cx,cy,0),0,0,view_w*max(1,h/w),12)
    p=str(OUT/f'{name}.png'); k.render(p,W,H,24 if PRE else samples); bersih(p); print('OK',name,flush=True)
def bersih(p):
    '''Buang kabut tipis penangkap bayangan supaya tepi gambar tidak terlihat kotak'''
    import numpy as np; from PIL import Image
    a=np.asarray(Image.open(p).convert('RGBA')).astype(float); al=a[...,3]/255; b=np.concatenate([al[0],al[-1],al[:,0],al[:,-1]]); t=min(float(np.percentile(b,60))+.03,.20)
    if t<.19 and t>.03: al=np.clip((al-t)/(1-t),0,1); a[...,3]=al*255; Image.fromarray(a.round().astype('uint8')).save(p)
class G:
    """Kelompok bentuk dengan letak, skala, putar, dan cermin sendiri."""
    def __init__(s,x=0,y=0,sc=1,z=0,r=0,flip=False,dz=1): s.x,s.y,s.sc,s.z,s.r,s.flip,s.dz=x,y,sc,z,r,flip,dz
    def t(s,g):
        if s.flip: g=affinity.scale(g,-1,1,origin=(0,0))
        g=affinity.scale(g,s.sc,s.sc,origin=(0,0))
        if s.r: g=affinity.rotate(g,s.r,origin=(0,0))
        return affinity.translate(g,s.x,s.y)
    def s(s_,g,z,col,th=.035,bev=.006):
        k.sheet(s_.t(g),s_.z+z*s_.dz,'c'+col,col,th,bev)
C=k.circ; B=k.bez
def P(*p): return Polygon(p)
def rr(x,y,w,h,r): return Polygon(k.rrect(w,h,min(r,w/2-.001,h/2-.001),cx=x,cy=y))
def cr(pts,n=10,closed=False):
    """Catmull-Rom lewat titik-titik"""
    c=list(pts)
    c=[c[-1]]+c+[c[0],c[1]] if closed else [(2*c[0][0]-c[1][0],2*c[0][1]-c[1][1])]+c+[(2*c[-1][0]-c[-2][0],2*c[-1][1]-c[-2][1])]
    o=[]
    for i in range(1,len(c)-2):
        a,b,d,e=c[i-1],c[i],c[i+1],c[i+2]
        for j in range(n):
            t=j/n; o.append(tuple(.5*(2*b[q]+(-a[q]+d[q])*t+(2*a[q]-5*b[q]+4*d[q]-e[q])*t*t+(-a[q]+3*b[q]-3*d[q]+e[q])*t**3) for q in (0,1)))
    if not closed: o.append(tuple(c[-2]))
    return o
def path(*segs):
    """gabungan potongan halus; sudut tajam di antaranya"""
    o=[]
    for s in segs: o+=cr(s) if len(s)>2 else list(s)
    return Polygon(o).buffer(0)
def mir(pts): return Polygon(list(pts)+[(-x,y) for x,y in reversed(pts)]).buffer(0)
SH=Polygon(k.shield(1)); 
def line(pts,w): return LineString(pts).buffer(w/2,cap_style=1,join_style=1)

# ── Catur ────────────────────────────────────────────────────────────────
def base(): return rr(0,.055,.66,.11,.045).union(rr(0,.135,.52,.07,.03))
def bidak(n):
    """(siluet, isian aksen, lubang aksen)"""
    b=base()
    if n=='p':
        body=mir(cr([(.22,.15),(.15,.26),(.09,.42)])+[(0,.42)]); return b.union(body).union(rr(0,.435,.30,.06,.028)).union(C(0,.585,.155)), C(0,.585,.085), None
    if n=='r':
        body=mir([(.215,.15),(.165,.56),(0,.56)]); top=rr(0,.60,.46,.09,.025).union(sbox(-.225,.60,.225,.80).buffer(.012)); 
        for x in (-.095,.095): top=top.difference(sbox(x-.032,.71,x+.032,.9))
        return b.union(body).union(top), rr(0,.36,.10,.20,.049).union(sbox(-.05,.24,.05,.34)), None
    if n=='b':
        body=mir(cr([(.23,.15),(.14,.27),(.085,.42)])+[(0,.42)]); head=mir(cr([(.0,.90),(.09,.80),(.165,.66),(.135,.52),(.06,.45)])+[(0,.45)]); slit=line([(.03,.60),(.15,.76)],.042)
        return b.union(body).union(rr(0,.44,.31,.06,.028)).union(head.difference(slit)).union(C(0,.915,.045)), None, None
    if n=='q':
        body=mir(cr([(.24,.15),(.16,.28),(.12,.46)])+[(0,.46)])
        crown=[(-.17,.48),(-.33,.80),(-.185,.64),(-.165,.88),(-.06,.66),(0,.93),(.06,.66),(.165,.88),(.185,.64),(.33,.80),(.17,.48)]
        c=Polygon(crown).buffer(.012); 
        for x,y in ((-.335,.82),(-.168,.905),(0,.95),(.168,.905),(.335,.82)): c=c.union(C(x,y,.047))
        return b.union(body).union(rr(0,.475,.38,.06,.028)).union(c), rr(0,.545,.20,.045,.022), None
    if n=='k':
        body=mir(cr([(.25,.15),(.17,.28),(.13,.45)])+[(0,.45)])
        crown=mir(cr([(.17,.47),(.245,.58),(.245,.70),(.13,.755),(0,.70)])); sh=affinity.translate(affinity.scale(SH,.27,.27,origin=(0,0)),0,.885)
        return b.union(body).union(rr(0,.465,.40,.06,.028)).union(crown).union(sbox(-.035,.70,.035,.80)).union(sh), affinity.translate(affinity.scale(SH,.15,.15,origin=(0,0)),0,.885).union(rr(0,.60,.22,.05,.024)), None
    if n=='n':
        g=path([(-.24,.15),(-.20,.29),(-.10,.41),(-.03,.51)],[(-.03,.51),(-.12,.475),(-.20,.435)],[(-.20,.435),(-.27,.375),(-.345,.365),(-.405,.42),(-.395,.50),(-.33,.60),(-.265,.70),(-.205,.80)],[(-.205,.80),(-.185,.965)],[(-.185,.965),(-.085,.86)],[(-.085,.86),(.06,.835),(.19,.73),(.27,.56),(.285,.36),(.24,.15)])
        mane=path([(-.085,.86),(.06,.835),(.19,.73),(.27,.56),(.285,.36),(.24,.15)],[(.24,.15),(.15,.15)],[(.15,.15),(.185,.36),(.165,.52),(.095,.66),(.0,.75),(-.10,.79)])
        return b.union(g), mane.buffer(-.012), C(-.20,.655,.028).union(C(-.345,.445,.016))
def catur(side,n,g):
    a,acc,hole=bidak(n); r=dict(putih=('#2B6B43',PAPER,'#DDEBC6','#3F8A56'),hijau=('#D8EBB4','#14532F','#2F8A4A','#EAF4DA'))[side]
    g.s(a.buffer(.032),0,r[0],.05); f=a if hole is None else a.difference(hole); g.s(f,.055,r[1],.05,.012)
    if acc is not None: g.s(acc,.095,r[2],.03)
    if n=='b': g.s(rr(0,.44,.27,.035,.016),.095,r[2],.03)
    if n in 'prbqk': g.s(rr(0,.055,.50,.035,.016),.095,r[2],.03)
def do_catur():
    for side in ('putih','hijau'):
        for n in 'prnbqk':
            start(); catcher(); catur(side,n,G(0,-.5,1)); shot(f'catur-{side}-{n}',180,180,1.10,.005,-.01)

# ── Benda umum ───────────────────────────────────────────────────────────
def mobil(g,body=PAPER,dark=DEEP,line_=None):
    b,w=k.carside(); hole=b
    for a in w: hole=hole.difference(a)
    for a in (-.46,.46): hole=hole.difference(C(a,.17,.19))
    g.s(b.buffer(-.02),0,dark); g.s(hole,.055,body)
    g.s(sbox(-.10,.24,-.085,.46).union(sbox(-.04,.40,.05,.418)).union(sbox(-.36,.40,-.27,.418)),.088,line_ or '#D5D8D3',.004,.001)
    g.s(Polygon(B((.80,.24),(.86,.27),(.84,.33),(.755,.355))+B((.755,.355),(.72,.33),(.74,.26),(.80,.24))),.07,GOLD,.03,.004); g.s(sbox(-.815,.36,-.775,.47).buffer(.008),.07,RED,.03,.004)
    for a in (-.46,.46): g.s(C(a,.17,.155),.05,INK); g.s(C(a,.17,.075),.09,'#F3F3F1')
def pohon(g,c=FOREST):
    g.s(sbox(-.02,0,.02,.3),-.02,'#8A6B49'); g.s(C(0,.40,.19).union(C(.12,.30,.12)).union(C(-.11,.31,.11)),0,c)
def tameng(g,c=FOREST,rim=PAPER,mark='daun'):
    sc=lambda q:affinity.scale(SH,q,q,origin=(0,0))
    g.s(sc(1.14),0,rim,.05,.014); g.s(sc(.96),.055,LEAF); g.s(sc(.86),.095,c)
    if mark=='daun':
        lf=Polygon(B((0,0),(.26,.10),(.26,.42),(0,.62))+B((0,.62),(-.26,.42),(-.26,.10),(0,0))); lf=affinity.translate(affinity.rotate(affinity.scale(lf,.9,.9,origin=(0,0)),-28,origin=(0,0)),-.13,-.26); vein=affinity.translate(affinity.rotate(affinity.scale(Polygon([(-.016,-.12),(.016,-.12),(.006,.5),(-.006,.5)]),.9,.9,origin=(0,0)),-28,origin=(0,0)),-.13,-.26)
        g.s(lf.difference(vein),.135,LIME)
    if mark=='cek': g.s(line([(-.2,0),(-.05,-.15),(.22,.17)],.10),.135,PAPER)
def cloud(g,c=PAPER): g.s(unary_union([C(-.28,0,.17),C(0,.08,.24),C(.27,0,.18),rr(0,-.09,.80,.17,.08)]),0,c)
# ── Bahaya untuk Tameng Jalan: kira-kira 1.6 x 1.6, dasar di y=-.7 ──────
def bh_banjir(g):
    for i,(y,c) in enumerate(((-.02,'#8CCBBB'),(-.22,JADE),(-.42,'#1F6E62'))):
        top=[(x/20,y+.075*math.sin(x/20*7.5+i*1.9)) for x in range(-15,16)]; w=Polygon(top+[(.75,-.7),(-.75,-.7)]).buffer(.0); g.s(w.intersection(rr(0,-.2,1.5,1.0,.16)),i*.075,c)
    cur=path([(-.66,.02),(-.62,.36),(-.30,.62),(.10,.58),(.27,.32)],[(.27,.32),(.10,.36),(-.04,.24),(-.02,.06)],[(-.02,.06),(-.66,.02)]); g.s(cur,-.06,'#5DB3A2'); g.s(path([(-.60,.10),(-.52,.36),(-.26,.53),(.06,.50)],[(.06,.50),(-.14,.42),(-.24,.22),(-.22,.06)],[(-.22,.06),(-.60,.10)]),-.01,JADEP)
    for x,y,r in ((.38,.40,.06),(.52,.24,.04),(.30,.58,.035)): g.s(C(x,y,r),0,JADEP)
def bh_gempa(g):
    L=P((-.78,-.70),(-.78,-.10),(-.40,-.02),(-.06,-.08),(-.16,-.28),(-.02,-.42),(-.14,-.70)); R=P((.02,-.70),(.12,-.42),(-.02,-.27),(.10,-.02),(.44,.06),(.78,-.02),(.78,-.70))
    g.s(rr(0,-.42,1.5,.56,.05),-.05,DEEP); g.s(L.buffer(.015),.02,'#A9B77F'); g.s(R.buffer(.015),.08,'#8FA365'); g.s(P((-.78,-.10),(-.40,-.02),(-.06,-.08),(-.09,-.16),(-.40,-.11),(-.78,-.19)),.06,LEAF); g.s(P((.10,-.02),(.44,.06),(.78,-.02),(.78,-.11),(.44,-.03),(.07,-.11)),.12,LEAF)
    h=G(g.x,g.y,g.sc,g.z,g.r,g.flip,g.dz); H=lambda q:affinity.translate(affinity.rotate(q,-13,origin=(0,0)),-.40,-.02)
    g.s(H(sbox(-.24,0,.24,.36)),.08,PAPER); g.s(H(P((-.33,.33),(0,.66),(.33,.33)).buffer(.02)),.13,RED); g.s(H(sbox(-.07,0,.07,.21)),.12,WOODD); 
    T=lambda q:affinity.translate(affinity.rotate(q,12,origin=(0,0)),.42,.05); g.s(T(sbox(-.03,0,.03,.24)),.10,'#8A6B49'); g.s(T(C(0,.38,.19).union(C(.12,.28,.12)).union(C(-.11,.29,.11))),.13,FOREST)
def orang(g,x,y,c,s=1,z=0,arm=0):
    q=lambda e:affinity.translate(affinity.scale(e,s,s,origin=(0,0)),x,y)
    g.s(q(Polygon(cr([(-.17,-.5),(-.16,-.05),(-.10,.06),(0,.09),(.10,.06),(.16,-.05),(.17,-.5)]))),z,c); g.s(q(C(0,.22,.115)),z+.03,'#E8C39A'); g.s(q(C(0,.25,.12).intersection(sbox(-.2,.245,.2,.5))),z+.05,INK)
def bh_massa(g):
    g.s(line([(-.46,.05),(-.50,.52)],.035),-.06,WOODD); g.s(affinity.rotate(rr(-.50,.55,.50,.27,.03),4),-.03,PAPER); g.s(affinity.rotate(rr(-.50,.59,.34,.04,.015).union(rr(-.50,.51,.26,.04,.015)),4,origin=(-.50,.55)),0,RED)
    g.s(line([(.44,.05),(.50,.60)],.035),-.06,WOODD); g.s(affinity.rotate(P((.50,.66),(.50,.36),(.84,.46)).buffer(.012),2),-.03,RED)
    for x,y,c,s,z in ((-.52,-.12,'#6E8F5B',.86,0),(.0,-.06,'#8AA06C',.9,0),(.52,-.12,MID,.86,0),(-.27,-.26,'#C9772E',.95,.08),(.28,-.26,DEEP,.95,.08)): orang(g,x,y,c,s,z)
    g.s(rr(0,-.70,1.45,.10,.04),.14,'#5A5F5B')
def bh_tabrak(g):
    st=[( (.74 if i%2==0 else .46)*math.cos(math.pi*i/9+.1), (.74 if i%2==0 else .46)*math.sin(math.pi*i/9+.1)) for i in range(18)]; g.s(affinity.translate(affinity.scale(Polygon(st).buffer(.02),.92,.92,origin=(0,0)),-.22,-.10),-.08,GOLD); g.s(affinity.translate(affinity.scale(Polygon(st),.58,.58,origin=(0,0)),-.22,-.10),-.03,PAPER)
    q=G(g.x+.16*g.sc,g.y-.68*g.sc,g.sc*.86,g.z+.03,r=5,flip=True); mobil(q,RED,'#5C1F16','#9C3525')
def bh_maling(g):
    orang(g,0,-.12,INK,1.24,0); g.s(affinity.translate(affinity.scale(C(0,.22,.13).intersection(sbox(-.2,.16,.2,.27)),1.24,1.24,origin=(0,0)),0,-.12),.07,INK)
    for x in (-.055,.055): g.s(C(x,.155,.026),.10,PAPER)
    g.s(line([(.16,-.18),(.40,.02),(.46,.30)],.07),.06,INK); g.s(line([(.46,.16),(.46,.62),(.36,.70)],.055),.09,'#8D948F'); g.s(C(.46,.30,.065),.12,'#E8C39A')
    bag=path([(-.62,-.62),(-.66,-.30),(-.46,-.12)],[(-.46,-.12),(-.40,-.02)],[(-.40,-.02),(-.24,-.02)],[(-.24,-.02),(-.20,-.12)],[(-.20,-.12),(-.02,-.30),(-.06,-.62)]); g.s(bag,.10,WOOD); g.s(rr(-.32,-.10,.28,.045,.02),.14,WOODD); g.s(rr(0,-.68,1.1,.07,.03),-.03,'#8FA365')
def bh_api(g):
    f=lambda s:path([(0,-.70),(-.34,-.62),(-.50,-.32),(-.38,.02),(-.26,.20)],[(-.26,.20),(-.20,.04)],[(-.20,.04),(-.10,.34),(.06,.70)],[(.06,.70),(.14,.36),(.30,.18),(.46,-.12),(.44,-.46),(.26,-.66),(0,-.70)])
    g.s(f(1),0,RED); g.s(affinity.scale(f(1),.70,.70,origin=(0,-.70)),.06,ORANGE); g.s(affinity.scale(f(1),.40,.42,origin=(0,-.70)),.12,GOLD)
    g.s(P((.50,.78),(.30,.42),(.44,.44),(.34,.14),(.68,.54),(.52,.52),(.66,.78)).buffer(.012),.06,GOLD)
def bh_motor(g):
    for x in (-.46,.46): g.s(C(x,-.45,.235).difference(C(x,-.45,.10)),0,INK); g.s(C(x,-.45,.13).difference(C(x,-.45,.05)),.03,STONE)
    g.s(line([(.46,-.45),(.26,.10)],.07),.05,'#8D948F'); g.s(line([(.12,.17),(.32,.12)],.055),.12,INK); g.s(path([(-.56,-.20),(-.40,-.10),(-.05,-.12)],[(-.05,-.12),(.10,-.30)],[(.10,-.30),(.22,.02)],[(.22,.02),(.36,.06)],[(.36,.06),(.34,-.30),(.18,-.50),(-.10,-.52),(-.30,-.44),(-.56,-.20)]),.07,JADE); g.s(rr(-.30,-.08,.46,.085,.04),.12,INK); g.s(C(.36,.02,.06),.12,GOLD)
    g.s(line([(-.18,-.05),(.02,-.14),(.05,-.42)],.13),.16,'#4A5A66' if False else DEEP); g.s(Polygon(cr([(-.36,-.06),(-.34,.24),(-.20,.36),(-.06,.32),(-.03,.10),(-.08,-.06)])),.15,ORANGE); g.s(line([(-.14,.24),(.06,.08),(.18,.14)],.085),.20,ORANGED); g.s(C(-.12,.50,.155),.18,PAPER); g.s(C(-.12,.50,.155).intersection(sbox(-.06,.42,.1,.55)),.215,INK); g.s(rr(0,-.70,1.3,.05,.02),-.04,'#8FA365')
def bh_mesin(g):
    n=9; pts=[]
    for i in range(n*4):
        a=2*math.pi*i/(n*4); r=.52 if i%4 in (0,1) else .40; pts.append((r*math.cos(a),r*math.sin(a)))
    gear=Polygon(pts).buffer(.018).difference(C(0,0,.17)); g.s(affinity.translate(gear,-.10,-.16),0,'#8D948F'); g.s(affinity.translate(C(0,0,.30).difference(C(0,0,.17)),-.10,-.16),.06,'#B4BAB5')
    g2=affinity.rotate(affinity.scale(Polygon(pts).buffer(.018),.56,.56,origin=(0,0)),12,origin=(0,0)).difference(C(0,0,.09)); g.s(affinity.translate(g2,.42,.28),.07,WOOD); g.s(affinity.translate(C(0,0,.16).difference(C(0,0,.09)),.42,.28),.12,'#D8AE79')
    dr=Polygon(B((0,.34),(.20,.05),(.22,-.16),(0,-.18))+B((0,-.18),(-.22,-.16),(-.20,.05),(0,.34))); g.s(affinity.translate(dr,.46,-.42),.12,INK); g.s(affinity.translate(affinity.scale(dr,.3,.4,origin=(0,0)),.40,-.47),.16,'#5A625D')
def bh_ban(g):
    g.s(C(0,-.14,.56).difference(C(0,-.14,.27)),0,INK)
    for i in range(18):
        a=2*math.pi*i/18; g.s(affinity.translate(affinity.rotate(rr(0,.50,.075,.10,.02),math.degrees(a),origin=(0,0)),0,-.14),.03,'#3A413D')
    g.s(C(0,-.14,.27),.02,'#B4BAB5'); g.s(C(0,-.14,.17),.06,STONE)
    for i in range(5):
        a=2*math.pi*i/5+.3; g.s(C(.105*math.cos(a),-.14+.105*math.sin(a),.026),.09,'#5A625D')
    g.s(line([(.30,.30),(.46,.44),(.42,.54),(.60,.68)],.05),.08,RED); g.s(line([(.44,.24),(.66,.34)],.05),.08,RED); g.s(line([(.20,.44),(.26,.66)],.05),.08,RED)
def bh_sim(g):
    q=lambda e:affinity.rotate(e,-7,origin=(0,0)); g.s(q(rr(0,-.10,1.34,.88,.09)),0,PAPER); g.s(q(rr(0,.22,1.34,.24,.09).union(sbox(-.67,.10,.67,.22))),.05,LEAF); g.s(q(rr(-.38,-.22,.34,.42,.04)),.05,MINT); g.s(q(C(-.38,-.14,.09)),.09,'#E8C39A'); g.s(q(Polygon(cr([(-.52,-.41),(-.50,-.30),(-.38,-.25),(-.26,-.30),(-.24,-.41)]))),.09,FOREST)
    for i,w in enumerate((.56,.44,.50)): g.s(q(rr(-.10+w/2,-.10-.13*i,w,.05,.02)),.05,'#B4BAB5')
    X=affinity.translate(line([(-.2,-.2),(.2,.2)],.12).union(line([(-.2,.2),(.2,-.2)],.12)),.44,-.42); g.s(affinity.translate(C(0,0,.33),.44,-.42),.12,RED); g.s(affinity.scale(X,.8,.8),.17,PAPER)
def bh_balap(g):
    g.s(line([(-.46,-.70),(-.46,.66)],.06),0,WOODD); fl=[(x/20,.60+.05*math.sin(x/20*6)) for x in range(-9,15)]; F=Polygon(fl+[(x,y-.56) for x,y in reversed(fl)]); g.s(F,.05,PAPER)
    for i in range(6):
        for j in range(4):
            if (i+j)%2==0:
                x0=-.45+i*.1917; g.s(Polygon([(x0+d*.1917/4,.60-j*.14+.05*math.sin((x0+d*.1917/4)*6)) for d in range(5)]+[(x0+d*.1917/4,.60-(j+1)*.14+.05*math.sin((x0+d*.1917/4)*6)) for d in range(4,-1,-1)]).buffer(-.003),.09,INK)
    g.s(C(-.46,.69,.06),.05,GOLD); g.s(rr(-.10,-.70,1.1,.07,.03),-.03,'#8FA365')
def bh_kaca(g):
    w=rr(0,-.10,1.3,.98,.16); g.s(w.buffer(.05),0,INK); g.s(w.buffer(-.03),.05,JADEP); hole=Polygon([( (.34 if i%2==0 else .17)*math.cos(math.pi*i/7+.2)+.08,(.34 if i%2==0 else .17)*math.sin(math.pi*i/7+.2)-.06) for i in range(14)]); g.s(hole,.07,DEEP)
    for a,l in ((20,.62),(80,.50),(140,.70),(205,.66),(262,.50),(325,.58)):
        r=math.radians(a); g.s(line([(.08+.2*math.cos(r),-.06+.2*math.sin(r)),(.08+.42*math.cos(r+.12),-.06+.42*math.sin(r+.12)),(.08+l*math.cos(r),-.06+l*math.sin(r))],.022).intersection(w.buffer(-.03)),.08,PAPER)
    g.s(P((-.52,.26),(-.30,.26),(-.52,-.02)).buffer(.01),.08,PAPER)
def bh_pohon(g):
    q=lambda e:affinity.translate(affinity.rotate(e,38,origin=(0,0)),.42,-.62); g.s(q(sbox(-.055,0,.055,.62)),0,'#8A6B49'); g.s(q(C(0,.95,.40).union(C(.26,.72,.24)).union(C(-.25,.74,.23))),.06,FOREST); g.s(q(C(-.06,1.02,.24).union(C(.12,.86,.17))),.11,MID)
    g.s(P((.26,-.70),(.34,-.52),(.42,-.60),(.50,-.48),(.56,-.70)).buffer(.01),.05,'#8A6B49')
    for x,y,w in ((-.72,.62,.34),(-.62,.48,.44),(-.76,.34,.30)): g.s(rr(x+w/2,y-.02,w,.04,.018),.02,'#B9C7B2')
    g.s(rr(0,-.72,1.4,.06,.025),-.04,'#8FA365')
BH={n[3:]:f for n,f in list(globals().items()) if n.startswith('bh_')}
def do_bahaya():
    for n,f in BH.items(): start(); catcher(-.12); f(G(0,0,1)); shot(f'bahaya-{n}',300,300,1.86,0,0)

# ── Juragan Jalur ────────────────────────────────────────────────────────
def warung(g,c=FOREST,p=LIME,d=DEEP):
    g.s(rr(0,.03,1.06,.08,.03),0,'#8FA365'); g.s(sbox(-.42,.05,.42,.62),.02,PAPER); g.s(sbox(-.33,.28,.33,.56),.05,d); g.s(sbox(-.42,.05,.42,.27),.08,c); g.s(rr(0,.285,.96,.055,.02),.13,WOOD)
    for x,cc in ((-.20,GOLD),(-.06,ORANGE),(.10,RED),(.22,LIME)): g.s(C(x,.36,.05),.11,cc)
    n=6; w=1.08/n
    for i in range(n):
        x=-.54+w*i; a=P((x+.04*(1 if i<3 else -1) if False else x*.86,.80),((x+w)*.86,.80),(x+w,.56),(x,.56)); a=a.union(C(x+w/2,.56,w/2)); g.s(a,.17,c if i%2==0 else PAPER)
    g.s(rr(0,.82,.98,.07,.03),.21,d)
def toko(g,c=FOREST,p=LIME,d=DEEP):
    g.s(rr(0,.03,1.14,.08,.03),0,'#8FA365'); g.s(sbox(-.46,.05,.46,1.10),.02,PAPER); g.s(P((-.54,1.08),(0,1.40),(.54,1.08)).buffer(.02),.06,c); g.s(C(0,1.19,.07),.10,PAPER)
    for x in (-.27,0,.27): g.s(rr(x,.88,.17,.22,.03),.05,d); g.s(rr(x,.88,.12,.17,.02),.07,JADEP)
    g.s(sbox(-.36,.05,-.04,.46),.05,d); g.s(sbox(-.31,.05,-.09,.41),.08,WOOD); g.s(rr(.20,.28,.34,.30,.03),.05,d); g.s(rr(.20,.28,.28,.24,.02),.07,JADEP)
    n=6; w=1.04/n
    for i in range(n):
        x=-.52+w*i; a=P((x*.90,.72),((x+w)*.90,.72),(x+w,.54),(x,.54)).union(C(x+w/2,.54,w/2)); g.s(a,.13,c if i%2==0 else PAPER)
    g.s(rr(0,.735,.96,.05,.02),.17,d)
def peti(g):
    g.s(rr(0,0,1,.92,.05),0,WOODD); 
    for i in range(4): g.s(rr(0,-.315+.21*i,.82,.17,.02),.04,WOOD)
    g.s(line([(-.36,-.33),(.36,.33)],.13).intersection(sbox(-.41,-.38,.41,.38)),.08,'#D8AE79')
    for x in (-.43,.43): g.s(rr(x,0,.13,.92,.03),.10,'#D8AE79')
    for y in (-.40,.40): g.s(rr(0,y,1,.13,.03),.13,'#C99A63')
def do_juragan():
    for tag,c,p,d,b in (('hijau',FOREST,LIME,DEEP,FOREST),('oranye',ORANGE,ORANGEP,'#6E3512',ORANGE)):
        start(); catcher(-.03); warung(G(0,-.45,1),c,p,d); shot(f'warung-{tag}',240,240,1.34,0,-.0)
        start(); catcher(-.03); toko(G(0,-.70,1),c,p,d); shot(f'toko-{tag}',264,312,1.36,0,0)
        start(); catcher(-.03); mobil(G(0,-.44,1),b,'#0A3319' if tag=='hijau' else '#6E3512','#0D4422' if tag=='hijau' else ORANGED); shot(f'mobil-{tag}',264,156,1.86,0,-.01)
    start(); catcher(-.03); mobil(G(0,-.44,1)); shot('mobil-putih',420,240,1.84,0,-.01)
    start(); catcher(-.03); peti(G(0,0,1)); shot('peti',132,132,1.24,0,0)
    start(); catcher(-.03); tameng(G(0,.02,1)); shot('tameng',264,288,1.40,0,0)
if __name__=='__main__':
    for w in sys.argv[1:]:
        if w!='pre': globals()['do_'+w]()
