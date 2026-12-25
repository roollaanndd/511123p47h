"""Benda dan latar untuk Cari Beda, Kuis Puncak, Tebak Kata, dan Tumpuk Balok.
python scripts/art/game/ringan.py <kelompok...> [pre]"""
import sys, math
from seni import *
SKYB='#CFE7DF'; SAND='#F3E2BE'; SANDD='#E6CE9C'; SEA='#5DB3A2'; SEAD='#2F8F80'; SEADD='#1F6E62'; PINK='#E58B8B'; BLUE='#6FA9C4'; CREAM='#FBF3DF'; NIGHT='#1D3B2B'
T_=lambda q,x,y:affinity.translate(q,x,y); R_=lambda q,a,o=(0,0):affinity.rotate(q,a,origin=o); S_=lambda q,a,b=None:affinity.scale(q,a,b or a,origin=(0,0))
def ell(x,y,a,b): return T_(affinity.scale(C(0,0,1),a,b,origin=(0,0)),x,y)
# Tiap benda berdiri di y=0, kira-kira 1 satuan lebar. (fungsi, lebar px, tinggi px, lebar pandang, cx, cy, ragam)
def rumah(g,at,din=PAPER):
    g.s(sbox(-.36,0,.36,.44),0,din); g.s(sbox(.12,.44,.22,.80),-.03,WOODD); g.s(P((-.48,.41),(-.26,.78),(.26,.78),(.48,.41)).buffer(.02),.06,at); g.s(sbox(-.07,0,.10,.27),.05,WOODD); g.s(C(.065,.13,.014),.09,GOLD)
    for x in (-.24,.24): g.s(rr(x,.23,.15,.15,.02),.05,GOLD); g.s(sbox(x-.008,.155,x+.008,.305).union(sbox(x-.075,.222,x+.075,.238)),.09,din)
def kelapa(g,daun=FOREST,buah=WOODD):
    g.s(path([(-.05,0),(.0,.35),(.10,.68)],[(.10,.68),(.17,.66)],[(.17,.66),(.08,.34),(.05,0)]),0,WOOD)
    for i,a in enumerate((-6,28,64,118,152,188)):
        f=path([(0,0),(.20,.10),(.42,-.02)],[(.42,-.02),(.20,-.02),(0,-.05)]); f=R_(f,a) if a<90 else R_(S_(f,1,-1),a); g.s(T_(f,.135,.69),.04+.012*i,daun if i%2 else (MID if daun==FOREST else ORANGED))
    for x,y in ((.09,.63),(.18,.62),(.135,.58)): g.s(C(x,y,.042),.13,buah)
def pohonb(g,c,c2):
    g.s(sbox(-.035,0,.035,.34),-.02,WOODD); g.s(C(0,.52,.25).union(C(.18,.38,.17)).union(C(-.17,.39,.16)),0,c); g.s(C(-.05,.57,.13).union(C(.12,.42,.08)),.06,c2)
def awan(g,c=PAPER): cloud(G(g.x,g.y+.3,1),c)
def burung(g,c):
    g.s(path([(-.42,.34),(-.24,.44),(0,.24)],[(0,.24),(.24,.44),(.42,.34)],[(.42,.34),(.22,.30),(0,.12)],[(0,.12),(-.22,.30),(-.42,.34)]),0,c)
def layang(g,a,b):
    g.s(P((0,.95),(.27,.62),(0,.22),(-.27,.62)),0,a); g.s(P((0,.95),(.27,.62),(0,.62)).union(P((0,.62),(0,.22),(-.27,.62))),.05,b); 
    g.s(line(cr([(0,.22),(-.09,.12),(.05,.02),(-.05,-.10)]),.018),-.02,WOODD)
    for x,y in ((-.07,.11),(.03,.0)): g.s(P((x,y),(x+.08,y+.05),(x+.08,y-.05)).union(P((x,y),(x-.08,y+.05),(x-.08,y-.05))),.03,a)
def kucing(g,c,d):
    g.s(path([(.20,.08),(.38,.14),(.36,.40)],[(.36,.40),(.44,.40)],[(.44,.40),(.48,.12),(.26,0),(.20,.08)]),-.03,d); g.s(path([(-.22,0),(-.20,.28),(-.02,.42),(.18,.30),(.24,0)],[(.24,0),(-.22,0)]),0,c)
    h=C(-.12,.52,.17).union(P((-.27,.58),(-.26,.76),(-.13,.67))).union(P((.03,.58),(.02,.76),(-.11,.67))).buffer(.008); g.s(h,.06,c)
    for x in (-.18,-.06): g.s(C(x,.53,.022),.10,INK)
    g.s(P((-.145,.475),(-.095,.475),(-.12,.45)),.10,PINK); g.s(ell(-.03,.12,.09,.10),.05,CREAM)
def ayam(g,c,e):
    g.s(path([(.22,.30),(.46,.56),(.40,.26)],[(.40,.26),(.22,.10)],[(.22,.10),(.22,.30)]),-.02,e); g.s(path([(-.26,.56),(-.30,.30),(-.10,.10),(.16,.10),(.32,.32)],[(.32,.32),(.10,.32),(-.06,.46),(-.10,.60)],[(-.10,.60),(-.18,.66),(-.26,.56)]),0,c)
    g.s(C(-.20,.72,.035).union(C(-.15,.74,.035)).union(C(-.11,.71,.03)),-.01,RED); g.s(P((-.27,.60),(-.38,.55),(-.27,.52)),.03,GOLD); g.s(C(-.19,.60,.018),.05,INK); g.s(path([(-.02,.30),(.10,.16),(.22,.30)],[(.22,.30),(.10,.32),(-.02,.30)]),.05,e)
    for x in (-.03,.09): g.s(line([(x,.11),(x,0),(x-.06,0)],.022),-.03,GOLD)
def sepeda(g,c):
    for x in (-.30,.30): g.s(C(x,.20,.20).difference(C(x,.20,.155)),0,INK); g.s(line([(x-.17,.20),(x+.17,.20)],.010).union(line([(x,.03),(x,.37)],.010)),-.01,STONE)
    g.s(line([(-.30,.20),(-.10,.46),(.20,.46),(0,.20),(-.30,.20)],.035).union(line([(0,.20),(-.12,.54)],.035)).union(line([(.30,.20),(.17,.60)],.035)),.05,c); g.s(line([(.17,.60),(.27,.63)],.035).union(rr(-.13,.56,.17,.045,.02)),.09,WOODD)
def bunga(g,c):
    for x,y,s in ((-.22,.26,1),(.04,.40,1.15),(.26,.22,.9)):
        g.s(line([(x*.5,0),(x,y)],.022),0,MID); g.s(unary_union([C(x+.062*s*math.cos(a),y+.062*s*math.sin(a),.05*s) for a in [2*math.pi*i/5+.3 for i in range(5)]]),.04,c); g.s(C(x,y,.036*s),.08,GOLD if c!=GOLD else ORANGED)
    g.s(ell(-.10,.07,.12,.05).union(ell(.13,.06,.12,.045)),.03,FOREST)
def orangsawah(g,c):
    g.s(line([(0,0),(0,.62)],.035).union(line([(-.34,.44),(.34,.44)],.035)),0,WOODD); g.s(path([(-.28,.52),(.28,.52)],[(.28,.52),(.28,.36)],[(.28,.36),(.13,.38),(.16,.12)],[(.16,.12),(-.16,.12)],[(-.16,.12),(-.13,.38),(-.28,.36)],[(-.28,.36),(-.28,.52)]),.04,c); g.s(C(0,.63,.11),.08,CREAM); g.s(P((-.24,.68),(0,.90),(.24,.68)).buffer(.012),.12,GOLD)
    for x in (-.04,.04): g.s(C(x,.62,.013),.12,INK)
def kerbau(g,c,d):
    for x in (-.28,-.16,.14,.26): g.s(rr(x,.12,.075,.26,.02),-.02,d)
    g.s(path([(-.36,.40),(-.30,.20),(.28,.18),(.40,.36),(.34,.56),(.0,.58),(-.28,.56)],[(-.28,.56),(-.36,.40)]),0,c); g.s(path([(-.32,.52),(-.54,.48),(-.56,.26),(-.44,.20),(-.30,.34)],[(-.30,.34),(-.32,.52)]),.06,c); g.s(path([(-.36,.50),(-.22,.62),(-.28,.76)],[(-.28,.76),(-.14,.62),(-.32,.45)],[(-.32,.45),(-.36,.50)]).union(path([(-.48,.50),(-.62,.58),(-.60,.74)],[(-.60,.74),(-.70,.56),(-.52,.44)],[(-.52,.44),(-.48,.50)])),.04,CREAM); g.s(C(-.44,.40,.018),.10,INK); g.s(ell(-.51,.25,.05,.035),.10,d)
def perahu(g,l,b=WOODD):
    g.s(sbox(-.015,.16,.015,.92),0,WOODD); g.s(path([(.04,.24),(.04,.90)],[(.04,.90),(.26,.60),(.36,.24)],[(.36,.24),(.04,.24)]),.03,l); g.s(path([(-.04,.28),(-.04,.76)],[(-.04,.76),(-.20,.50),(-.26,.28)],[(-.26,.28),(-.04,.28)]),.03,PAPER); g.s(P((-.42,.20),(.44,.20),(.32,0),(-.30,0)).buffer(.012),.06,b); g.s(P((-.40,.17),(.42,.17),(.395,.125),(-.365,.125)),.10,CREAM)
def payung(g,c):
    g.s(sbox(-.018,0,.018,.74),0,WOOD); top=path([(-.46,.52),(-.30,.80),(0,.90),(.30,.80),(.46,.52)],[(.46,.52),(-.46,.52)]); g.s(top,.05,c)
    for a,b in ((-.30,-.10),(.10,.30)): g.s(top.intersection(P((a*.25,.92),(b*.25,.92),(b*1.0,.5),(a*1.0,.5))),.09,PAPER)
    g.s(C(0,.91,.03),.10,GOLD)
def bola(g,c):
    b=C(0,.24,.24); g.s(b,0,PAPER); g.s(b.intersection(P((0,.24),(-.3,.62),(.05,.62))).union(b.intersection(P((0,.24),(.34,.40),(.34,.02)))).union(b.intersection(P((0,.24),(-.36,.10),(-.10,-.2)))),.045,c); g.s(C(0,.24,.045),.085,GOLD)
def kepiting(g,c,d):
    for s in (-1,1):
        for i,(x,y) in enumerate(((.34,.02),(.40,.10),(.40,.19))): g.s(line([(s*.18,.14),(s*x,y+.05),(s*(x+.04),y-.03)],.03),-.01,d)
        g.s(line([(s*.20,.22),(s*.34,.34)],.045),0,d); g.s(C(s*.37,.42,.10).difference(P((s*.37,.42),(s*.33,.60),(s*.48,.56))),.04,c); g.s(line([(s*.07,.30),(s*.08,.42)],.02),0,d); g.s(C(s*.08,.44,.04),.03,PAPER); g.s(C(s*.08,.445,.018),.07,INK)
    g.s(ell(0,.19,.25,.15),.05,c); g.s(line(cr([(-.07,.15),(0,.12),(.07,.15)]),.016),.09,d)
def suar(g,c):
    g.s(P((-.20,0),(.20,0),(.12,.78),(-.12,.78)),0,PAPER)
    for a,b in ((.10,.26),(.42,.58)):
        w=lambda y:.20-.08*y/.78
        g.s(P((-w(a),a),(w(a),a),(w(b),b),(-w(b),b)),.04,c)
    g.s(rr(0,.80,.32,.05,.02),.05,INK); g.s(sbox(-.09,.82,.09,.98),.02,GOLD); g.s(P((-.13,.98),(0,1.12),(.13,.98)).buffer(.012),.06,c); g.s(rr(0,.06,.11,.16,.05),.08,WOODD)
def ember(g,c):
    g.s(line(cr([(-.19,.36),(0,.58),(.19,.36)]),.025),-.01,STONE); g.s(P((-.22,.36),(.22,.36),(.16,0),(-.16,0)).buffer(.012),0,c); g.s(rr(0,.36,.50,.06,.03),.04,PAPER); g.s(T_(S_(Polygon([((.5 if i%2==0 else .22)*math.sin(math.pi*i/5),(.5 if i%2==0 else .22)*math.cos(math.pi*i/5)) for i in range(10)]).buffer(.04),.17),0,.17),.04,PAPER)
def bintang(g,c,d):
    st=Polygon([((.5 if i%2==0 else .23)*math.sin(math.pi*i/5),(.5 if i%2==0 else .23)*math.cos(math.pi*i/5)) for i in range(10)]).buffer(.07); g.s(R_(T_(S_(st,.56),0,.28),10,(0,.28)),0,c)
    for a in range(5): g.s(C(.12*math.sin(2*math.pi*a/5-.17),.28+.12*math.cos(2*math.pi*a/5-.17),.022),.05,d)
def ikan(g,c,d):
    b=path([(-.36,.26),(-.10,.44),(.20,.30)],[(.20,.30),(.42,.46)],[(.42,.46),(.38,.26),(.42,.06)],[(.42,.06),(.20,.22)],[(.20,.22),(-.10,.08),(-.36,.26)]); g.s(b,0,c); g.s(b.intersection(sbox(-.06,0,.03,.6)).union(b.intersection(sbox(.10,0,.17,.6))),.04,d); g.s(P((-.08,.42),(.10,.54),(.10,.37)),-.02,d); g.s(C(-.22,.29,.035),.05,PAPER); g.s(C(-.225,.29,.017),.09,INK)
def gedung(g,c,t,n=5,w=.30):
    g.s(sbox(-w,0,w,t),0,c); g.s(rr(0,t,2*w+.08,.06,.02),.04,PAPER)
    for i in range(n):
        for x in (-w*.55,0,w*.55): g.s(rr(x,.24+i*(t-.30)/n,.10,.10,.015),.04,GOLD if (i*3+int(x*10))%4==0 else SKYB)
    g.s(sbox(-.08,0,.08,.15),.05,DEEP)
def bus(g,c,d):
    g.s(rr(0,.33,1.10,.48,.09),0,c); g.s(rr(0,.18,1.10,.10,.02),.04,PAPER)
    for x in (-.40,-.17,.06): g.s(rr(x,.42,.19,.17,.03),.04,SKYB)
    g.s(rr(.36,.36,.22,.32,.03),.04,SKYB); g.s(sbox(.352,.20,.368,.52),.08,c)
    for x in (-.32,.32): g.s(C(x,.10,.115),.06,INK); g.s(C(x,.10,.05),.10,STONE)
    g.s(C(.53,.17,.03),.08,GOLD); g.s(rr(0,.585,.5,.04,.02),.03,d)
def lampu(g,c):
    g.s(sbox(-.022,0,.022,.86),0,INK); g.s(rr(0,.03,.16,.06,.02),.02,INK); g.s(P((-.10,.84),(.10,.84),(.07,1.04),(-.07,1.04)),.03,c); g.s(P((-.13,1.04),(0,1.14),(.13,1.04)).buffer(.01),.06,INK); g.s(rr(0,.84,.24,.04,.015),.06,INK)
def balon(g,c,d):
    b=path([(0,.34),(-.18,.50),(-.32,.76),(-.24,1.06),(0,1.18),(.24,1.06),(.32,.76),(.18,.50),(0,.34)]); g.s(b,0,c); g.s(b.intersection(ell(0,.80,.12,.6)),.045,d); g.s(line([(-.08,.40),(-.08,.18)],.012).union(line([(.08,.40),(.08,.18)],.012)),-.01,WOODD); g.s(rr(0,.10,.22,.17,.03),.02,WOOD); g.s(rr(0,.18,.25,.035,.015),.05,WOODD)
def pesawat(g,c):
    g.s(P((-.08,.26),(.16,.58),(.26,.56),(.14,.26)),-.04,STONE); g.s(path([(-.50,.26),(-.34,.36),(.0,.38),(.38,.32)],[(.38,.32),(.52,.24)],[(.52,.24),(.36,.16),(0,.14),(-.42,.18),(-.50,.26)]),0,PAPER); g.s(P((-.48,.26),(-.56,.52),(-.44,.52),(-.30,.33)),.03,c); g.s(P((-.06,.24),(.16,.22),(-.06,-.04),(-.18,-.04)),.05,c)
    for x in (-.22,-.08,.06,.20): g.s(C(x,.29,.024),.04,SKYB)
def rambu(g,c):
    g.s(sbox(-.022,0,.022,.62),0,STONE); g.s(C(0,.72,.22),.03,c); g.s(C(0,.72,.17),.06,PAPER); g.s(line([(-.06,.62),(-.06,.76),(.05,.76)],.045).union(P((.03,.84),(.03,.68),(.12,.76))),.09,INK)
def bangku(g,c):
    for x in (-.30,.30): g.s(line([(x,.0),(x,.24)],.035).union(line([(x*.94,.24),(x*.94,.50)],.03)),0,INK)
    for y in (.24,.36,.46): g.s(rr(0,y,.86,.075,.02),.04,c)
def pagar(g,c):
    for y in (.13,.28): g.s(rr(0,y,1.0,.045,.01),0,c)
    for i in range(6): x=-.42+i*.168; g.s(P((x-.045,0),(x+.045,0),(x+.045,.36),(x,.42),(x-.045,.36)),.03,c)
def matahari(g,c,d):
    g.s(unary_union([R_(P((-.06,.62),(.06,.62),(0,.92)),a,(0,.36)) for a in range(0,360,30)]),0,d); g.s(C(0,.36,.24),.04,c)
def bendera(g,c=RED):
    g.s(sbox(-.03,0,.01,1.0),0,WOODD); g.s(path([(.01,.98),(.20,1.02),(.36,.94),(.54,.98)],[(.54,.98),(.54,.64)],[(.54,.64),(.36,.60),(.20,.68),(.01,.64)],[(.01,.64),(.01,.98)]),.04,c); g.s(C(-.01,1.02,.04),.06,GOLD)
def tenda(g,c=ORANGE):
    g.s(P((-.50,0),(0,.60),(.50,0)).buffer(.012),0,c); g.s(P((-.18,0),(0,.44),(.18,0)),.04,DEEP); g.s(P((-.18,0),(0,.44),(-.03,0)),.07,ORANGEP); g.s(line([(0,.58),(0,.74)],.02),-.01,WOODD); g.s(P((0,.74),(.16,.69),(0,.64)),.02,RED)
def pendaki(g):
    orang(G(0,0,1),0,.50,JADE,1,0); g.s(rr(-.13,.44,.16,.28,.05),-.03,ORANGED); g.s(sbox(-.13,0,-.03,.12).union(sbox(.03,0,.13,.12)),-.02,INK); g.s(C(0,.80,.13).intersection(sbox(-.2,.78,.2,1)).union(rr(.05,.785,.30,.04,.015)),.10,GOLD); g.s(line([(.26,0),(.24,.62)],.025),.04,WOODD); g.s(line([(.10,.46),(.25,.42)],.05),.07,'#E8C39A')
# nama: (fungsi, ragam {akhiran: argumen}, px lebar, px tinggi, lebar pandang, cy)
A={
 'rumah':(rumah,{'a':(RED,),'b':(JADE,),'c':(ORANGE,)},220,190,1.10,.41),
 'kelapa':(kelapa,{'a':(),'b':(ORANGE,WOODD)},240,240,1.30,.48),
 'pohon':(pohonb,{'a':(FOREST,MID),'b':(LEAF,LIME),'c':(ORANGE,GOLD)},160,190,.80,.40),
 'awan':(awan,{'a':(PAPER,),'b':('#BFE3D8',)},200,130,1.10,.32),
 'burung':(burung,{'a':(PAPER,),'b':(INK,)},130,70,1.06,.29),
 'layang':(layang,{'a':(RED,GOLD),'b':(JADE,PAPER)},130,220,.76,.42),
 'kucing':(kucing,{'a':(ORANGE,ORANGED),'b':('#5B635E',INK)},170,150,1.10,.38),
 'ayam':(ayam,{'a':(PAPER,STONE),'b':(ORANGED,WOODD)},150,140,.98,.38),
 'sepeda':(sepeda,{'a':(RED,),'b':(JADE,)},190,130,1.16,.33),
 'bunga':(bunga,{'a':(PINK,),'b':(GOLD,),'c':(PAPER,)},130,110,.80,.27),
 'orangsawah':(orangsawah,{'a':(RED,),'b':(BLUE,)},160,190,.88,.44),
 'kerbau':(kerbau,{'a':('#7D7F78','#5E615B'),'b':(WOOD,WOODD)},230,150,1.34,.38),
 'perahu':(perahu,{'a':(RED,),'b':(GOLD,),'c':(PAPER,FOREST)},180,200,1.08,.46),
 'payung':(payung,{'a':(RED,),'b':(JADE,),'c':(GOLD,)},180,180,1.04,.46),
 'bola':(bola,{'a':(RED,),'b':(JADE,)},100,100,.58,.24),
 'kepiting':(kepiting,{'a':(RED,'#9C3525'),'b':(JADE,SEADD)},170,110,1.04,.26),
 'suar':(suar,{'a':(RED,),'b':(FOREST,)},140,320,.56,.56),
 'ember':(ember,{'a':(GOLD,),'b':(BLUE,)},110,130,.60,.29),
 'bintang':(bintang,{'a':(ORANGE,GOLD),'b':(PINK,PAPER)},100,100,.72,.28),
 'ikan':(ikan,{'a':(ORANGE,PAPER),'b':(BLUE,PAPER)},150,100,.92,.28),
 'gedung':(gedung,{'a':('#E9D7B0',1.45),'b':('#BFD6CC',1.45)},180,310,.88,.74),
 'gedungb':(gedung,{'a':(ORANGE,.95,3,.36),'b':(JADE,.95,3,.36)},190,230,1.0,.49),
 'bus':(bus,{'a':(GOLD,ORANGED),'b':(LEAF,FOREST)},230,140,1.22,.32),
 'lampu':(lampu,{'a':(GOLD,),'b':(PAPER,)},90,290,.42,.57),
 'balon':(balon,{'a':(RED,PAPER),'b':(JADE,GOLD),'c':(GOLD,ORANGED)},140,220,.76,.60),
 'pesawat':(pesawat,{'a':(RED,),'b':(FOREST,)},200,130,1.28,.27),
 'rambu':(rambu,{'a':(RED,),'b':(BLUE,)},100,180,.54,.47),
 'bangku':(bangku,{'a':(WOOD,),'b':(MID,)},190,120,1.02,.26),
 'pagar':(pagar,{'a':(PAPER,),'b':(WOOD,)},200,100,1.08,.21),
 'matahari':(matahari,{'a':(GOLD,ORANGEP),'b':(ORANGE,GOLD)},180,180,1.20,.36),
 'mobilb':(lambda g,b,d,l:mobil(g,b,d,l),{'a':(PAPER,DEEP,None),'b':(RED,'#5C1F16','#9C3525'),'c':(LEAF,FOREST,FOREST)},230,140,1.74,.40),
 'bendera':(bendera,{'':()},170,200,1.0,.52),
 'tenda':(tenda,{'':()},200,150,1.12,.37),
 'pendaki':(pendaki,{'':()},140,190,.76,.46),
}
CX={'bendera':.24,'kelapa':.10,'kucing':.10,'kerbau':-.12,'pesawat':0}
def do_benda(names):
    for n in names:
        f,rag,w,h,v,cy=A[n]
        for k_,a in rag.items():
            start(); catcher(); f(G(),*a); shot(f'cb-{n}'+(f'-{k_}' if k_ else ''),w,h,v,CX.get(n,0),cy,64)
# Latar 3:2, 1098 x 732 px, 6 x 4 satuan, tengah di (0,0).
def pl(y,am,n,ph): return Polygon([(-3.2+6.4*i/160,y+am*math.sin(n*(-3.2+6.4*i/160)+ph)) for i in range(161)]+[(3.2,-2.4),(-3.2,-2.4)])
def lt_desa():
    g=G(); g.s(sbox(-3.2,-2.4,3.2,2.4),-.10,'#D9EEDC'); g.s(pl(.75,.30,1.1,.6),0,'#A9CFA0'); g.s(pl(.42,.22,1.5,2.2),.07,'#7DB878'); g.s(pl(.02,.10,1.2,.4),.14,LIME)
    for i,(y,c) in enumerate(((-.42,'#8FC65A'),(-.80,'#7DB534'),(-1.16,'#6AA62F'))): g.s(pl(y,.06,1.4,i*1.1),.21+.07*i,c)
    g.s(path([(.9,.02),(.5,-.4),(.9,-.95),(.2,-1.6),(.3,-2.4)],[(.3,-2.4),(1.7,-2.4)],[(1.7,-2.4),(1.45,-1.55),(1.6,-.9),(.95,-.42),(1.12,.02)],[(1.12,.02),(.9,.02)]),.44,SAND)
def lt_pantai():
    g=G(); g.s(sbox(-3.2,-2.4,3.2,2.4),-.10,'#D3ECE6')
    for i,(y,c) in enumerate(((.52,'#8CCBBB'),(.24,SEA),(-.06,SEAD))): g.s(pl(y,.035,4.2,i*1.7),.07*i,c)
    g.s(pl(-.44,.09,1.6,.4),.22,PAPER); g.s(pl(-.54,.09,1.6,.4),.27,SAND); g.s(pl(-1.30,.10,1.2,2.0),.33,SANDD)
def lt_kota():
    g=G(); g.s(sbox(-3.2,-2.4,3.2,2.4),-.10,'#FBE9CF'); 
    for i,(x,w,h) in enumerate(((-2.7,.7,1.5),(-1.95,.6,1.0),(-1.3,.55,1.75),(-.6,.7,1.15),(.15,.5,1.6),(.8,.7,.95),(1.5,.6,1.7),(2.2,.6,1.2),(2.85,.6,1.55))): g.s(sbox(x-w/2,-.6,x+w/2,-.35+h),0+.01*(i%2),'#EBCFA3' if i%2 else '#E3C08C')
    g.s(pl(-.32,.03,2.2,.4),.08,'#A9D568'); g.s(sbox(-3.2,-2.4,3.2,-.74),.13,'#D9D6CC'); g.s(sbox(-3.2,-1.78,3.2,-.94),.17,'#6B726D')
    for i in range(-6,7): g.s(rr(i*.55,-1.36,.28,.045,.012),.20,PAPER,.01)
    g.s(sbox(-3.2,-2.4,3.2,-1.80),.20,'#8FC65A')
def do_latarcb():
    for n,f in (('desa',lt_desa),('pantai',lt_pantai),('kota',lt_kota)): start(); f(); shot(f'cb-latar-{n}',1098,732,6,0,0,48)
if __name__=='__main__':
    a=[x for x in sys.argv[1:] if x!='pre']
    if 'latarcb' in a: do_latarcb(); a.remove('latarcb')
    do_benda([n for n in a if n in A])
