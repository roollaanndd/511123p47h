"""Lawan komputer di Catur (kepala tanpa muka; muka digambar SVG di Tokoh.tsx), lencana, bintang,
ubin Tegel Jadul, dan sampul baru. python scripts/art/game/tokoh.py <kelompok...> [pre]"""
import sys, math
from tempat import *
from sampul_ringan import huruf, langit, bk
CX_=0
def kura(g):
    sh=path([(-.62,-.62),(-.66,-.10),(-.40,.34),(0,.48),(.40,.34),(.66,-.10),(.62,-.62)],[(.62,-.62),(-.62,-.62)]); g.s(sh,-.16,DEEP); g.s(sh.buffer(-.05),-.11,MID)
    for x,y,r in ((-.40,.0,.13),(.40,.0,.13),(-.48,-.32,.12),(.48,-.32,.12),(-.18,.34,.10),(.18,.34,.10)): g.s(C(x,y,r).intersection(sh.buffer(-.09)),-.07,LEAF)
    g.s(path([(-.20,-.62),(-.18,-.20),(.18,-.20),(.20,-.62)],[(.20,-.62),(-.20,-.62)]),0,'#8FBF4C')
    g.s(path([(-.44,.02),(-.40,.30),(0,.46),(.40,.30),(.44,.02),(.26,-.24),(0,-.30),(-.26,-.24),(-.44,.02)]),.05,'#B4D977')
    g.s(rr(0,-.42,.56,.15,.07),.09,ORANGE); g.s(P((.10,-.42),(.30,-.42),(.33,-.66),(.14,-.62)).buffer(.015),.12,ORANGED)
    for s in (-1,1): g.s(rr(s*.50,-.60,.34,.22,.10),.16,'#9CCB5A')
def kancil(g):
    for s in (-1,1):
        ear=path([(s*.20,.24),(s*.36,.62),(s*.62,.70)],[(s*.62,.70),(s*.62,.38),(s*.36,.10)],[(s*.36,.10),(s*.20,.24)]); g.s(ear,-.10,'#A9682F'); g.s(T_(S_(T_(ear,-s*.42,-.42),.60),s*.43,.43),-.05,'#F0C6A0')
    g.s(path([(-.34,-.64),(-.26,-.20),(.26,-.20),(.34,-.64)],[(.34,-.64),(-.34,-.64)]),0,'#B9763A')
    g.s(path([(-.40,.14),(-.32,.40),(0,.48),(.32,.40),(.40,.14),(.28,-.14),(.16,-.32),(0,-.36),(-.16,-.32),(-.28,-.14),(-.40,.14)]),.05,'#CF8C4B')
    g.s(path([(0,.46),(-.08,.32),(-.06,.10),(0,.04),(.06,.10),(.08,.32),(0,.46)]),.085,'#E2AC72')
    g.s(ell(0,-.18,.215,.175),.09,'#FBEBD3'); g.s(ell(0,-.075,.085,.055),.13,INK)
    for x,y in ((-.24,.36),(.24,.36),(-.15,.41),(.15,.41)): g.s(C(x,y,.026),.09,'#FBEBD3')
    g.s(rr(0,-.47,.58,.14,.07),.12,JADE); g.s(P((-.10,-.47),(-.30,-.47),(-.34,-.68),(-.14,-.66)).buffer(.015),.15,SEADD)
    for s in (-1,1): g.s(rr(s*.50,-.61,.30,.20,.09),.16,'#8A5426')
def hantu(g):
    b=path([(-.56,-.66),(-.60,-.10),(-.50,.26),(-.52,.62)],[(-.52,.62),(-.24,.47),(0,.44),(.24,.47),(.52,.62)],[(.52,.62),(.50,.26),(.60,-.10),(.56,-.66)],[(.56,-.66),(-.56,-.66)]); g.s(b,0,'#7A5A3C')
    g.s(path([(-.34,-.66),(-.36,-.36),(0,-.18),(.36,-.36),(.34,-.66)],[(.34,-.66),(-.34,-.66)]),.05,'#E9D3AE')
    for r,y in enumerate((-.40,-.52)):
        for i in range(3-r%2): g.s(R_(P((-.05,.03),(.05,.03),(0,-.05)),0).buffer(.012) if False else T_(P((-.05,.03),(.05,.03),(0,-.05)).buffer(.012),(i-(2-r%2)/2)*.19,y),.08,'#B98A55')
    for s in (-1,1): g.s(C(s*.235,.12,.268),.06,WOODD); g.s(C(s*.235,.12,.235),.10,CREAM)
    g.s(path([(-.46,.52),(-.20,.36),(0,.24)],[(0,.24),(.20,.36),(.46,.52)],[(.46,.52),(.22,.45),(0,.42),(-.22,.45),(-.46,.52)]),.14,'#5C4229')
    for s in (-1,1): g.s(path([(s*.60,-.10),(s*.72,-.34),(s*.60,-.66)],[(s*.60,-.66),(s*.44,-.50),(s*.46,-.20)],[(s*.46,-.20),(s*.60,-.10)]),.12,'#5C4229'); g.s(rr(s*.42,-.63,.26,.16,.07),.17,GOLD)
def do_tokoh():
    for n,f in (('kura',kura),('kancil',kancil),('hantu',hantu)): start(); catcher(-.2); f(G()); shot(f'tokoh-{n}',360,360,1.72,.03,-.02)
# ── Lencana ──
def medali(g,c,d,cin=GOLD):
    n=14; g.s(unary_union([C(.60*math.cos(2*math.pi*i/n),.60*math.sin(2*math.pi*i/n),.155) for i in range(n)]+[C(0,0,.62)]),-.12,cin); g.s(C(0,0,.60),-.06,PAPER); g.s(C(0,0,.53),0,c); g.s(C(0,0,.53).intersection(P((-.6,-.6),(.6,-.6),(.6,-.18),(.1,-.30),(-.6,-.10))),.03,d)
def hati(x,y,s): return T_(S_(path([(0,-.42),(-.42,-.02),(-.40,.30),(-.16,.38),(0,.20)],[(0,.20),(.16,.38),(.40,.30),(.42,-.02),(0,-.42)]),s),x,y)
def ubin(g,x,y,s,c,d,e,k_=0):
    q=lambda e_:T_(S_(e_,s),x,y); g.s(q(rr(0,0,1,1,.06)),0,c)
    if k_==0:
        for a in range(4): g.s(q(C(.5*(1 if a%2 else -1),.5*(1 if a<2 else -1),.34).intersection(sbox(-.47,-.47,.47,.47))),.03,d)
        g.s(q(P((0,.26),(.26,0),(0,-.26),(-.26,0))),.03,e)
    if k_==1: g.s(q(P((0,.46),(.46,0),(0,-.46),(-.46,0))),.03,d); g.s(q(C(0,0,.17)),.05,e)
    if k_==2: g.s(q(unary_union([ell(0,.24,.10,.20),ell(0,-.24,.10,.20),ell(.24,0,.20,.10),ell(-.24,0,.20,.10)])),.03,d); g.s(q(C(0,0,.09)),.05,e)
def lc(n,c,d,f,cin=GOLD):
    start(); catcher(-.16); g=G(); medali(g,c,d,cin); f(G(0,0,1,.05)); shot(f'lencana-{n}',240,240,1.64,0,0)
def do_lencana():
    M=lambda x,y,s,z=.05,r=0:G(x,y,s,z,r)
    def f_puncak(g): g.s(P((-.42,-.34),(0,.12),(.42,-.34)).buffer(.02),0,MID); g.s(P((-.11,0),(0,.12),(.11,0),(.03,-.03),(-.04,.02)).buffer(.01),.04,PAPER); g.s(sbox(-.014,.08,.014,.42),.03,WOODD); g.s(P((.014,.42),(.26,.33),(.014,.24)),.05,RED)
    def f_tegak(g): g.s(hati(-.21,.13,.36),0,RED); g.s(hati(.21,.13,.36),0,RED); g.s(hati(0,-.14,.50),.05,ORANGE)
    def f_jeli(g): g.s(R_(rr(.30,-.30,.34,.10,.04),-45,(.30,-.30)),0,WOODD); g.s(C(-.05,.07,.27).difference(C(-.05,.07,.20)),.05,GOLD); g.s(C(-.05,.07,.20),.01,SKYB); g.s(star5(.10,.045,-.05,.07),.05,ORANGE)
    def f_elang(g): g.s(path([(-.42,.02),(-.16,.24),(.16,.24),(.42,.02)],[(.42,.02),(.16,-.18),(-.16,-.18),(-.42,.02)]),0,PAPER); g.s(C(0,.03,.17),.04,GOLD); g.s(C(0,.03,.085),.08,INK); g.s(path([(-.46,.18),(-.14,.38),(.18,.36),(.46,.16)],[(.46,.16),(.16,.28),(-.14,.29),(-.46,.18)]),.05,WOODD)
    def f_sekali(g):
        for r,c in ((.36,RED),(.26,PAPER),(.16,RED),(.07,GOLD)): g.s(C(-.03,-.02,r),.03*(4-r*10)/2,c)
        g.s(line([(-.03,-.02),(.32,.33)],.045),.14,WOODD); g.s(P((.26,.24),(.44,.34),(.36,.42),(.24,.30)).buffer(.01),.16,JADE)
    def huruf_ubin(x,y,h,c,t,s=.26,r=0): G(x,y,1,.05,r).s(rr(0,0,s,s,.05),0,c); o=huruf(h,x,y+.005,s*.74,.10,t); o.rotation_euler[2]=math.radians(r)
    def f_panjang(g):
        for i,h in enumerate('ABC'): huruf_ubin(-.29+.29*i,.16,h,'#2F8F4A',PAPER,.27,(4,-3,3)[i])
        for i,h in enumerate('DEF'): huruf_ubin(-.29+.29*i,-.15,h,PAPER,'#3E4741',.27,(-3,3,-4)[i])
    def f_pekan(g): g.s(rr(0,-.03,.62,.60,.07),0,PAPER); g.s(rr(0,.21,.62,.17,.05),.04,RED); g.s(rr(-.16,.31,.045,.13,.02).union(rr(.16,.31,.045,.13,.02)),.07,INK); huruf('7',0,-.10,.40,.09,FOREST)
    def f_tangga(g):
        for i in range(4): g.s(sbox(-.36+.18*i,-.32,-.18+.18*i,-.16+.15*i).buffer(.004),.02*i,(LEAF,MID,LEAF,MID)[i])
        g.s(star5(.13,.06,.26,.42 if False else .41),.08,PAPER)
    def f_menara(g):
        for i,(c,w) in enumerate(((ORANGE,.42),(PAPER,.42),(JADE,.38),(GOLD,.34),(RED,.34))):
            g.s(rr((0,.01,-.01,.02,0)[i],-.32+.145*i,w,.135,.02),.01*i,c)
            for x in (-.09,.0,.09): g.s(rr(x,-.32+.145*i,.05,.06,.01),.04+.01*i,DEEP if c!=PAPER else SEAD)
    def f_bintang(g): g.s(C(-.02,.0,.34).difference(C(.14,.09,.28)),0,CREAM); g.s(star5(.15,.065,.17,.10),.03,GOLD); g.s(star5(.07,.03,.30,-.20,.01),.03,GOLD); g.s(star5(.055,.025,-.02,.34,.01),.03,GOLD)
    def kep(f):
        def r(g):
            q=G(0,.02,.62,.10,dz=.8); f(q); n=f.__name__
            for s_ in (-1,1):
                x,y,a=dict(kura=(s_*.17,.12,.075),kancil=(s_*.185,.12,.075),hantu=(s_*.235,.12,.10))[n]; q.s(C(x,y,a),.19,INK); q.s(C(x+.025,y+.03,a*.33),.23,PAPER)
            if n=='kura': q.s(line(cr([(-.12,-.09),(0,-.14),(.12,-.09)]),.035),.19,INK)
            if n=='kancil': q.s(line(cr([(-.08,-.20),(0,-.24),(.08,-.20)]),.03),.19,INK)
            if n=='hantu': q.s(P((-.08,.02),(.08,.02),(0,-.14)).buffer(.015),.19,GOLD)
        return r
    def f_lantai(g):
        for i,(x,y) in enumerate(((-.17,.17),(.17,.17),(-.17,-.17),(.17,-.17))): ubin(g,x,y,.32,*((RED,CREAM,GOLD),(CREAM,JADE,RED),(CREAM,JADE,RED),(RED,CREAM,GOLD))[i],i%3 if i<2 else (1,0)[i-2])
    def f_tiga(g):
        for r,(c,d,e,k_) in enumerate(((JADE,CREAM,GOLD,1),(CREAM,RED,GOLD,2),(ORANGE,CREAM,RED,0))):
            for i in range(4): ubin(g,-.285+.19*i,.20-.20*r,.18,c,d,e,k_)
    def f_istana(g):
        g.s(sbox(-.36,-.32,.36,.04),0,CREAM)
        for x in (-.32,.32): g.s(sbox(x-.10,-.32,x+.10,.16),.03,PAPER); g.s(P((x-.13,.15),(x+.13,.15),(x,.36)).buffer(.01),.06,RED)
        g.s(P((-.20,.03),(.20,.03),(0,.30)).buffer(.012),.05,ORANGE); g.s(P((-.09,-.32),(.09,-.32),(.09,-.14),(0,-.05),(-.09,-.14)).buffer(.01),.05,WOODD)
        for x in (-.20,.20): g.s(rr(x,-.12,.07,.11,.03),.05,JADE)
    def f_semua(g):
        for i,c in enumerate((RED,ORANGE,GOLD,LIME,JADE,BLUE)): a=2*math.pi*i/6+.52; g.s(C(.235*math.cos(a),.235*math.sin(a),.135),.01*(i%2),c)
        g.s(C(0,0,.13),.05,PAPER); g.s(star5(.075,.034,0,0,.01),.09,ORANGED)
    def f_seratus(g): g.s(star5(.38,.17,0,.0,.05),0,GOLD); huruf('100',0,-.02,.24,.10,'#5C3B06')
    def f_meliuk(g): ular_badan(g,[(-.36,-.26),(-.10,-.30),(.02,-.10),(-.22,.04),(-.24,.24),(.02,.26),(.20,.10)],.13,LEAF,FOREST,0); ular_kepala(g,.27,.02,.27,-60,.08)
    def f_kebun(g):
        for n_,x,y,s_,r in (('semangka',0,-.18,.72,0),('mangga',-.18,.14,.62,10),('apel',.18,.15,.60,-8)): buah(G(x,y,s_,.06,r,dz=.7),n_)
    def f_lumbung(g):
        g.s(ell(0,-.05,.42,.28),0,WOODD); g.s(ell(0,-.03,.37,.23),.03,'#5C3B1C')
        for i in range(17): t=2.4*i; r=math.sqrt((i+.5)/17)*.88; c,d=BIJI[i%4]; biji(G(.33*r*math.cos(t),-.02+.20*r*math.sin(t)+.03,.17,.07+.02*(i%3),i*40,dz=.4),c,d)
    def f_raja(g):
        g.s(P((-.34,-.20),(-.40,.22),(-.16,.02),(0,.32),(.16,.02),(.40,.22),(.34,-.20)).buffer(.02),0,GOLD); g.s(rr(0,-.21,.72,.12,.03),.05,ORANGED)
        for x,y in ((-.40,.25),(0,.35),(.40,.25)): g.s(C(x,y,.055),.05,RED)
        for x in (-.2,0,.2): g.s(C(x,-.21,.035),.09,CREAM)
    L=(('meliuk',MINT,PALE,f_meliuk),('kebun','#1D5F39',DEEP,f_kebun),('lumbung',SKYB,'#A9D3C8',f_lumbung),('raja',SEAD,SEADD,f_raja),('puncak','#8CCBBB','#5DB3A2',f_puncak),('tegak',MINT,PALE,f_tegak),('jeli',JADE,SEADD,f_jeli),('elang','#1D5F39',DEEP,f_elang),('sekali',SKYB,'#A9D3C8',f_sekali),('panjang',DEEP,'#0A3319',f_panjang),('pekan',LEAF,MID,f_pekan),('tangga',SEAD,SEADD,f_tangga),('menara','#8CCBBB','#5DB3A2',f_menara),('bintang','#133B33','#0E2B25',f_bintang),('kura',MINT,PALE,kep(kura)),('kancil',SKYB,'#A9D3C8',kep(kancil)),('hantu','#1D3B2B','#142A1F',kep(hantu)),('lantai',DEEP,'#0A3319',f_lantai),('tiga','#1D5F39',DEEP,f_tiga),('istana',SKYB,LEAF,f_istana),('semua',DEEP,'#0A3319',f_semua),('seratus','#1D5F39',DEEP,f_seratus))
    want=[a for a in sys.argv if a.startswith('l:')]
    for n,c,d,f in L:
        if not want or 'l:'+n in want: lc(n,c,d,f)
def do_bintang():
    start(); catcher(-.05); g=G(); g.s(star5(.46,.215,0,0,.07),0,'#C98A1E'); g.s(star5(.43,.20,0,.02,.055),.05,GOLD); g.s(star5(.22,.10,0,.02,.03),.10,'#F9DD8C'); shot('bintang',120,120,1.20,0,0)
# ── Ubin Tegel Jadul: pola ubin semen lama, digambar sendiri. ──
def do_ubin():
    W=((RED,CREAM,GOLD),(CREAM,JADE,ORANGE),(GOLD,FOREST,CREAM),(JADE,CREAM,RED),(PAPER,RED,JADE),(ORANGE,CREAM,DEEP),('#3E7F95',CREAM,GOLD),(LEAF,DEEP,CREAM))
    def pola(g,i,c,d,e):
        s=rr(0,0,.96,.96,.08); g.s(s,0,c); I=lambda q:q.intersection(rr(0,0,.88,.88,.05))
        cor=[(x,y) for x in(-.44,.44) for y in(-.44,.44)]
        if i==0: g.s(I(unary_union([C(x,y,.30) for x,y in cor])),.03,d); g.s(P((0,.24),(.24,0),(0,-.24),(-.24,0)),.03,e)
        if i==1: g.s(P((0,.42),(.42,0),(0,-.42),(-.42,0)),.03,d); g.s(P((0,.20),(.20,0),(0,-.20),(-.20,0)),.055,e)
        if i==2: g.s(unary_union([R_(ell(0,.22,.10,.20),90*a) for a in range(4)]),.03,d); g.s(C(0,0,.09),.055,e); g.s(I(unary_union([C(x,y,.13) for x,y in cor])),.03,d)
        if i==3: g.s(C(0,0,.36).difference(C(0,0,.24)),.03,d); g.s(R_(star5(.17,.08,0,0,.01),0),.03,e)
        if i==4: g.s(I(unary_union([P((x,y),(x*.18,y),(x,y*.18)) for x,y in cor])),.03,d); g.s(C(0,0,.13),.03,e)
        if i==5: g.s(unary_union([R_(ell(0,.21,.085,.20),45+90*a) for a in range(4)]),.03,d); g.s(rr(0,0,.17,.17,.03),.055,e)
        if i==6: g.s(I(unary_union([rr(0,0,.88,.10,.02),rr(0,0,.10,.88,.02)])),.03,d); g.s(unary_union([C(x*.5,y*.5,.10) for x,y in cor]),.03,e)
        if i==7: g.s(I(unary_union([C(x,y,.40).difference(C(x,y,.27)) for x,y in cor])),.03,d); g.s(C(0,0,.10),.03,e)
    for i,(c,d,e) in enumerate(W): start(); pola(G(),i,c,d,e); shot(f'ubin-{i}',96,96,1.0,0,0)
def tegel_konsol(g,z=0): pass
def sampul_tegel():
    start(); langit(sunx=-2.2,suny=1.15,r=.32); bk(-.10,.18,2,2.4,5,-.60,'#1D5F39'); bk(-.75,.16,3,.2,7,-.50,'#2F7D42'); bk(-1.35,.10,2,.9,5,-.40,LEAF)
    g=G(0,-.15,1,-.05,0); g.s(rr(0,-.10,3.7,3.1,.30),-.12,'#D9C49A'); g.s(rr(0,-.06,3.7,3.1,.30),-.05,'#F3E7CF'); g.s(rr(0,.12,3.02,2.42,.14),0,DEEP); g.s(rr(0,.12,2.86,2.26,.09),.03,'#CBD8B2')
    W=((RED,CREAM,GOLD),(CREAM,JADE,ORANGE),(GOLD,FOREST,CREAM),(JADE,CREAM,RED),(ORANGE,CREAM,DEEP),('#3E7F95',CREAM,GOLD))
    s=.355
    def u(cx,cy,k_,z=.09): c,d,e=W[k_]; ubin(G(0,0,1,z),-1.245+s*cx,-.98+s*cy,s*.95,c,d,e,k_%3)
    for cx,cy,k_ in ((0,0,0),(1,0,0),(2,0,1),(3,0,1),(5,0,2),(6,0,2),(7,0,3),(0,1,0),(1,1,4),(2,1,4),(5,1,2),(6,1,3),(7,1,3),(0,2,5),(1,2,4),(6,2,5),(7,2,5)): u(cx,cy,k_)
    for cx,cy in ((3,3),(4,3),(3,4),(4,4),(4,5)): u(cx,cy-.05,4,.14)
    huruf('TEGEL',0,-1.40,.24,.02,'#8A6136')
    for s_ in (-1,1): g.s(C(s_*1.55,-1.36,.09),0,(ORANGE if s_>0 else JADE))
    shot('sampul-tegel',1170,720,5.85,0,-.15)
def sampul_kata():
    start(); langit(sunx=2.25,suny=1.2,r=.32); bk(.30,.18,2,2.4,5,-.55,'#1D5F39'); bk(-.20,.16,3,.2,7,-.42,'#2F7D42'); bk(-1.25,.08,2,.9,5,-.30,LEAF)
    def baris(y,w,m,z,s):
        n=len(w)
        for i,(h,c) in enumerate(zip(w,m)):
            x=(i-(n-1)/2)*1.02*s; r=(-3,2,-1,3,-2,1,-3,2)[i]; g=G(x,y,s,z,r)
            if c=='p': g.s(rr(0,0,.88,.88,.16),0,'#0D4422'); g.s(rr(0,.035,.88,.86,.16),.05,'#2F8F4A'); t=PAPER
            elif c=='a': g.s(rr(0,0,.88,.88,.40),0,ORANGED); g.s(rr(0,.035,.88,.86,.40),.05,GOLD); t='#3A2A08'
            else: g.s(rr(0,0,.88,.88,.16),0,STONE); g.s(rr(0,.035,.88,.86,.16),.05,PAPER); t='#3E4741'
            o=huruf(h,x,y+.03*s,.60*s,z+.12,t); o.rotation_euler[2]=math.radians(r)
    baris(.86,'API','ppp',-.05,.80); baris(.0,'KANCIL','pttapt',-.02,.80); baris(-.86,'PETUALANG'[:8] if False else 'SEMANGAT','ptatppat',.02,.66)
    shot('sampul-kata',1170,720,5.85,0,-.15)
# ── Congklak ──
def papan_bentuk():
    b=rr(0,0,9.6,15.6,2.4)
    st=[ell(0,6.55,3.3,.92),ell(0,-6.55,3.3,.92)]
    lb=[rr(x,4.8-1.6*i,3.7,1.26,.62) for x in (-2.2,2.2) for i in range(7)]
    return b,st,lb
def kayu_congklak(g,s=1):
    b,st,lb=papan_bentuk(); q=lambda e:S_(e,s); L=unary_union(st+lb)
    g.s(q(b),-.20*s,'#6E4420',.10*s); g.s(q(b.buffer(-.10)),-.10*s,'#8A5A2E',.05*s); g.s(q(b.buffer(-.10).difference(L)),.0,'#B97C42',.22*s,.05*s)
    g.s(q(b.buffer(-.42).difference(b.buffer(-.56)).difference(L.buffer(.12))),.225*s,'#E2B06E',.02*s,.004)
    for e in st+lb: g.s(q(e.buffer(.13).difference(e.buffer(.02))),.225*s,'#9A6431',.03*s,.008)
    for i in range(6):
        y=4.0-1.6*i; g.s(q(P((0,y+.24),(.24,y),(0,y-.24),(-.24,y))),.225*s,'#E2B06E' if i%2 else GOLD,.03*s,.006)
def biji(g,c,d):
    g.s(ell(0,0,.44,.31),0,c,.10,.05); g.s(rr(0,0,.50,.07,.03),.105,d,.02,.004)
    for x in (-.18,-.06,.06,.18): g.s(sbox(x-.012,-.075,x+.012,.075),.108,d,.02,.003)
BIJI=((CREAM,WOODD),(ORANGEP,ORANGED),(JADEP,SEADD),('#F6DC9C','#A06A12'))
def do_congklak():
    start(); catcher(-.21); kayu_congklak(G()); shot('papan-congklak',1000,1600,10,0,0,48)
    for i,(c,d) in enumerate(BIJI): start(); catcher(-.02); biji(G(),c,d); shot(f'biji-{i}',72,54,1.06,0,0)
def sampul_congklak():
    start(); langit(sunx=2.25,suny=1.2,r=.32); bk(.30,.18,2,2.4,5,-.60,'#1D5F39'); bk(-.20,.16,3,.2,7,-.50,'#2F7D42'); bk(-1.25,.10,2,.9,5,-.40,LEAF)
    s=.335; b,st,lb=papan_bentuk(); g=G(0,-.28,1,-.05,90-6); kayu_congklak(g,s)
    import random; random.seed(4)
    a=math.radians(84)
    def taruh(cx,cy,rx,ry,n):
        for k_ in range(n):
            t=2.4*k_+random.random(); r=math.sqrt((k_+.5)/n)*.78; x=cx+rx*r*math.cos(t); y=cy+ry*r*math.sin(t); x*=s; y*=s
            c,d=BIJI[random.randrange(4)]; biji(G(x*math.cos(a)-y*math.sin(a),-.28+x*math.sin(a)+y*math.cos(a),.20,.02+.02*(k_%3),random.uniform(0,180),dz=.4),c,d)
    for i,e in enumerate(lb): c=e.centroid; taruh(c.x,c.y,1.6,.42,(4,5,3,0,6,5,4,5,2,6,5,0,4,5)[i])
    taruh(0,6.55,2.9,.60,11); taruh(0,-6.55,2.9,.60,14)
    for i,(x,y,r) in enumerate(((1.55,1.18,20),(1.95,.98,-30),(-1.75,1.12,50))): biji(G(x,y,.20,.30,r,dz=.4),*BIJI[i])
    shot('sampul-congklak',1170,720,5.85,0,-.15)
# ── Ular Kebun ──
def buah(g,n):
    daun=lambda x,y,r=0:g.s(T_(R_(path([(0,0),(.10,.09),(.24,.05)],[(.24,.05),(.12,-.05),(0,0)]),r),x,y),.04,LEAF)
    if n=='mangga': g.s(path([(-.30,-.10),(-.24,.22),(.06,.32),(.30,.12),(.24,-.20),(-.06,-.32),(-.30,-.10)]),0,GOLD,.06,.03); g.s(path([(-.24,-.04),(-.18,.17),(.02,.25)],[(.02,.25),(-.10,.10),(-.24,-.04)]),.06,ORANGE); g.s(line([(.06,.30),(.10,.42)],.05),-.02,WOODD); daun(.10,.38)
    if n=='apel': g.s(C(-.13,0,.22).union(C(.13,0,.22)).union(rr(0,-.10,.34,.34,.16)),0,RED,.06,.03); g.s(ell(-.18,.08,.05,.08),.06,'#F0A79B'); g.s(line([(0,.16),(.04,.34)],.05),-.02,WOODD); daun(.03,.30)
    if n=='semangka': g.s(P((-.40,.14),(.40,.14),(.30,-.12),(0,-.28),(-.30,-.12)).buffer(.03),0,MID,.05,.02); g.s(P((-.33,.14),(.33,.14),(.24,-.08),(0,-.20),(-.24,-.08)).buffer(.02),.05,RED); [g.s(ell(x,y,.022,.04),.09,INK) for x,y in ((-.17,.04),(0,-.03),(.17,.04))]
    if n=='pisang': g.s(path([(-.34,.18),(-.22,-.14),(.08,-.26),(.34,-.12)],[(.34,-.12),(.32,-.02)],[(.32,-.02),(.08,-.06),(-.12,.04),(-.24,.24)],[(-.24,.24),(-.34,.18)]).buffer(.02),0,GOLD,.06,.03); g.s(rr(-.29,.22,.10,.08,.02),.05,WOODD)
    if n=='jeruk': g.s(C(0,-.02,.29),0,ORANGE,.06,.03); g.s(C(-.10,.08,.05),.06,ORANGEP); daun(.0,.25,20); g.s(C(0,.24,.035),.06,WOODD)
    if n=='belimbing': g.s(star5(.36,.185,0,-.01,.05),0,'#8FBF3A',.05,.02); g.s(star5(.32,.16,0,-.01,.045),.05,GOLD,.05,.02); g.s(star5(.17,.08,0,-.01,.03),.10,CREAM); g.s(line([(0,.30),(.03,.42)],.05),-.02,WOODD); daun(.03,.38)
def do_buah():
    for n in ('mangga','apel','semangka','pisang','jeruk','belimbing'): start(); catcher(-.06); buah(G(),n); shot(f'buah-{n}',96,96,1.02,.01,.02)
def ular_badan(g,pts,w,c,d,z=0):
    L=LineString(cr(pts,16)); g.s(L.buffer(w/2,cap_style=1),z,d,.05,.02); g.s(L.buffer(w/2-.05,cap_style=1),z+.05,c,.05,.03)
    n=int(L.length/.34)
    for i in range(1,n): p=L.interpolate(i*.34); g.s(C(p.x,p.y,w*.17),z+.10,GOLD if i%2 else CREAM)
def ular_kepala(g,x,y,s,r=0,z=.12,c=LEAF,d=FOREST):
    q=lambda e:T_(R_(S_(e,s),r),x,y); g.s(q(path([(.62,0),(.70,-.05)],[(.70,-.05),(.92,.05)],[(.92,.05),(.72,.02),(.90,-.10)],[(.90,-.10),(.62,-.04),(.62,0)]).buffer(.01)),z,RED); h=path([(-.42,-.30),(-.44,0),(-.42,.30),(.10,.40),(.52,.24),(.62,0),(.52,-.24),(.10,-.40),(-.42,-.30)]); g.s(q(h),z+.02,d,.05,.02); g.s(q(h.buffer(-.05)),z+.07,c,.05,.03)
    for sy in (-1,1): g.s(q(C(.08,sy*.20,.13)),z+.12,PAPER); g.s(q(C(.12,sy*.20,.07)),z+.16,INK); g.s(q(C(.50,sy*.08,.025)),z+.12,d)
def do_ularkepala():
    start(); catcher(-.05); ular_kepala(G(),0,0,.86,0,.02); shot('ular-kepala',150,120,1.50,.14,0)
def sampul_ular():
    start(); g=G(); g.s(sbox(-5,-4,5,4),-.9,'#5E9A2C')
    for i in range(12):
        for j in range(8):
            if (i+j)%2==0: g.s(rr(-3.3+i*.6,-2.2+j*.6,.6,.6,.02),-.86,'#6BAA34',.02)
    for x,y,s_ in ((-2.35,1.10,.75),(2.45,-1.55,.8),(-2.5,-1.6,.6),(2.5,1.2,.55)): pohonb(G(x,y-.3,s_,-.55),FOREST,MID)
    batu(G(.75,-1.62,.6,-.5),GRAY,STONE); bunga(G(-.95,1.02,.55,-.5),PINK); bunga(G(1.75,.95,.5,-.5),PAPER)
    ular_badan(g,[(-2.05,-1.30),(-1.2,-1.45),(-.65,-.85),(-1.15,-.25),(-1.85,.10),(-1.5,.70),(-.6,.55),(.0,-.10),(.65,-.62),(1.28,-.35),(1.18,.05),(1.08,.30)],.50,LEAF,FOREST,-.40)
    ular_kepala(g,1.02,.42,.78,118,-.20)
    buah(G(.45,1.05,1.05,-.30,-8),'mangga'); buah(G(1.95,-.30,.8,-.40,10),'apel'); buah(G(-.35,-1.45,.75,-.40),'semangka')
    shot('sampul-ular',1170,720,5.85,0,-.15)
if __name__=='__main__':
    a=[x for x in sys.argv[1:] if x!='pre' and not x.startswith('l:')]
    for x in a: globals().get('do_'+x, globals().get(x))()
