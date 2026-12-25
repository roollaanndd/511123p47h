"""Latar, papan, dan sampul game: python adegan.py <nama...> [pre]. Lihat seni.py."""
import sys, json, math
from seni import *
T=7.8
def gel(x,y,am,n,ph,n2=None): return y+am*math.sin(2*math.pi*n*x/T+ph)+(am*.38*math.sin(2*math.pi*n2*x/T+ph*1.7) if n2 else 0)
def bukit(y,am,n,ph,n2,lo=-3,x0=-T,x1=T):
    N=400; return Polygon([(x0+(x1-x0)*i/N,gel(x0+(x1-x0)*i/N,y,am,n,ph,n2)) for i in range(N+1)]+[(x1,lo),(x0,lo)])
def lapis(name,h,layers,trees,extra=None):
    start(); H=h/100; g=G()
    for (y,am,n,ph,n2,z,c) in layers: g.s(bukit(y,am,n,ph,n2),z,c)
    for (x,s,c,li,z) in trees:
        y,am,n,ph,n2,_,_=layers[li]
        for d in (-T,0,T):
            if abs(x+d)<T: q=G(x+d,gel(x+d,y,am,n,ph,n2)-.03*s,s,z); pohon(q,c)
    if extra: extra()
    shot(name,1560,int(h*2),T,0,0)
def do_latar():
    lapis('latar-1',150,[(.12,.26,2,.4,5,0,'#1D5F39'),(.02,.24,2,.9,5,.07,'#1A5533')],[(-2.6,.42,'#174D2E',0,.02),(-.9,.36,'#174D2E',0,.02),(2.2,.44,'#174D2E',0,.02)])
    lapis('latar-2',150,[(.05,.22,3,1.9,7,0,'#3C8F4C'),(-.07,.20,3,2.3,7,.07,'#2F7D42')],[(-3.2,.66,'#1C5F36',0,.03),(-2.8,.5,'#236B3D',0,.05),(.5,.6,'#1C5F36',0,.03),(2.9,.7,'#236B3D',0,.05),(3.3,.5,'#1C5F36',0,.03)])
    lapis('latar-3',130,[(.10,.13,4,.8,9,0,'#A9D568'),(-.02,.12,4,1.3,9,.07,'#7DB534')],[(-1.9,.72,'#2F7D42',0,.04),(1.5,.6,'#1C5F36',0,.04),(3.6,.74,'#2F7D42',0,.04)])
    def jalan():
        g=G(); g.s(sbox(-T,-3,T,.36),0,PALE); g.s(sbox(-T,-.40,T,.26),.05,PAPER)
        for i in range(-13,14): g.s(rr(i*.6,-.06,.30,.035,.015),.09,LEAF,.02)
        g.s(sbox(-T,-3,T,-.40),.11,'#B9DB84')
    start(); jalan(); shot('latar-jalan',1560,220,T,0,-.06)

# ── Papan Juragan Jalur ──────────────────────────────────────────────────
W,Hh=3.58,4.50
CP=[(0,-1.84),(-.74,-1.86),(-1.37,-1.52),(-1.36,-.88),(-.92,-.34),(-.86,.24),(-1.30,.72),(-1.38,1.34),(-.88,1.84),(-.22,1.50),(.36,1.52),(.94,1.88),(1.38,1.40),(1.22,.80),(.86,.34),(1.06,-.24),(1.38,-.80),(1.34,-1.46),(.72,-1.72)]
def lintas():
    p=cr(CP,40,True); d=[0]
    q=p+[p[0]]
    for a,b in zip(q,q[1:]): d.append(d[-1]+math.dist(a,b))
    L=d[-1]
    def at(s):
        s%=L
        for i in range(len(d)-1):
            if d[i+1]>=s: t=(s-d[i])/(d[i+1]-d[i]); return (q[i][0]+(q[i+1][0]-q[i][0])*t,q[i][1]+(q[i+1][1]-q[i][1])*t)
    return p,L,at
JENIS='G LLgLL K LLgLL K LLgLL'.replace(' ','')
def do_papan():
    p,L,at=lintas(); n=18; pet=[at(L*i/n) for i in range(n)]
    json.dump(dict(w=W,h=Hh,petak=[[round((x+W/2)/W*100,2),round((Hh/2-y)/Hh*100,2)] for x,y in pet],jalur=[[round((x+W/2)/W*100,2),round((Hh/2-y)/Hh*100,2)] for x,y in (at(L*i/(n*8)) for i in range(n*8))]),open(OUT/'papan.json','w'))
    start(); g=G(); card=rr(0,0,W+.4,Hh+.4,.1); inner=Polygon(p)
    # danau di kiri bawah (lembah), dipotong ke dalam
    danau=Polygon(cr([(-1.9,-.95),(-.95,-.95),(-.50,-.62),(-.10,-.95),(.02,-1.35),(-.3,-2.5),(-1.9,-2.5)],14,True)).intersection(card)
    sungai=line(cr([(-.50,-.80),(-.26,-.42),(-.30,-.12),(-.55,.02),(-1.95,.10)],16),.24)
    air=danau.union(sungai).buffer(.03).buffer(-.03)
    g.s(card,-.20,'#8CCBBB'); g.s(card.difference(air.buffer(-.05)),-.13,'#BFE3D8'); g.s(card.difference(air),-.06,'#E4F1CC')
    # kota: pelataran di atas
    kota=Polygon(cr([(-2.6,1.16),(-1.0,1.20),(-.62,.66),(.10,.72),(.56,.84),(1.10,1.10),(2.6,1.0),(2.8,3),(-2.8,3)],14,True)).buffer(0).intersection(card); g.s(kota.buffer(.05).intersection(card),-.02,'#F3EFE2'); g.s(kota,.03,'#FAF7EE')
    # lereng: garis tinggi di kanan
    for i,(s,c) in enumerate(((1,'#CDE59F'),(.80,'#A9D568'),(.60,'#86BE4C'),(.40,'#5F9F41'))):
        h=Polygon(cr([(2.6,.74),(1.02,.70),(.58,.36),(.50,-.10),(.72,-.62),(.42,-1.10),(.62,-1.52),(1.2,-2.9),(2.8,-2.9)],14,True)).buffer(0); h=affinity.scale(h,.45+.55*s,.45+.55*s,origin=(1.95,-.7)).intersection(card); g.s(h,-.02+i*.055,c)
    # gedung kota di dalam lintasan
    for x,y,w,h,c in ((-.70,.72,.24,.40,'#DDE9CB'),(-.44,.72,.20,.50,'#C9DDB0'),(-.10,.76,.22,.40,'#DDE9CB'),(.16,.76,.24,.32,'#C9DDB0')):
        g.s(sbox(x,y,x+w,y+h),.08,c)
        for a in range(2):
            for b in range(int(h/.13)-1): g.s(sbox(x+w*(.18+.38*a),y+.07+b*.13,x+w*(.18+.38*a)+w*.24,y+.13+b*.13),.115,PAPER,.012,.002)
    # jalan
    R=LineString(p+[p[0],p[1]]); g.s(R.buffer(.315),.16,'#C9DDB0'); g.s(R.buffer(.275),.21,PAPER)
    dash=[]; m=n*5
    for i in range(m):
        a,b=at(L*(i+.25)/m),at(L*(i+.75)/m); dash.append(line([a,b],.022))
    g.s(unary_union(dash),.245,LEAF,.012,.003)
    zon=['#BFE3D8','#F6E3A8','#CFE6A6']
    for i,(x,y) in enumerate(pet):
        j=JENIS[i]; c={'G':FOREST,'g':'#EBD6B4','K':'#D8EBB4'}.get(j) or zon[(i-1)//6]
        q=G(x,y,1); w=.50 if j=='L' else .52; q.s(rr(0,0,w+.05,w+.05,.13),.25,PAPER); q.s(rr(0,0,w,w,.11),.285,c)
        if j=='g': peti(G(x,y+.01,.30,.33,dz=.5))
        if j=='K': tameng(G(x,y+.01,.36,.33,dz=.6))
        if j=='G': 
            a=G(x,y-.17,.34,.33,dz=.6); a.s(sbox(-.42,0,-.30,.86).union(sbox(.30,0,.42,.86)),0,PAPER); a.s(rr(0,.86,1.04,.28,.06),.05,LEAF)
    for x,y,s,c in ((-1.62,.46,.5,FOREST),(-1.44,.36,.38,MID),(.34,.42,.42,FOREST),(.12,-.42,.46,MID),(.28,-.50,.34,FOREST),(-1.62,-.34,.42,MID),(1.62,1.02,.34,FOREST),(.30,-1.36,.36,MID),(1.66,-.4,.4,DEEP),(1.62,.10,.44,DEEP),(.84,-.98,.42,DEEP)): pohon(G(x,y,s,.20),c)
    shot('papan',1074,1350,W,0,0,128)

# ── Sampul ───────────────────────────────────────────────────────────────
def langit(c='#0F4A2B',sunx=1.9,suny=1.05,r=.42,bulan=False):
    g=G(); g.s(sbox(-5,-4,5,4),-.9,c)
    for i,(q,cc) in enumerate(((1.75,'#155434'),(1.38,'#1C603C'))): g.s(C(sunx,suny,r*q),-.84+i*.06,cc)
    g.s(C(sunx,suny,r),-.70,GOLD if not bulan else '#F1E9C4')
def bk(y,am,n,ph,n2,z,c): G().s(bukit(y,am,n,ph,n2),z,c)
def do_sampul_tameng():
    start(); langit(); bk(.20,.20,2,.6,5,-.55,'#1D5F39'); bk(-.12,.18,3,2.0,7,-.42,'#2F7D42'); 
    for x,y,s,c in ((-2.5,-.02,.7,'#1C5F36'),(-2.1,.04,.5,'#236B3D'),(.55,.0,.55,'#1C5F36')): pohon(G(x,y,s,-.40),c)
    bk(-.55,.10,3,.4,7,-.30,LEAF); G().s(sbox(-5,-4,5,-.74),-.20,PALE); G().s(sbox(-5,-1.42,5,-.86),-.14,PAPER)
    for i in range(-9,10): G().s(rr(i*.6,-1.12,.30,.035,.015),-.10,LEAF,.02)
    G().s(sbox(-5,-4,5,-1.42),-.06,'#B9DB84')
    bh_banjir(G(1.62,-.50,1.18,.02)); mobil(G(-1.35,-1.30,1.25,.02)); tameng(G(.28,-.62,1.22,.10)); shot('sampul-tameng',1170,720,5.85,0,-.15)
def do_sampul_catur():
    start(); langit(sunx=-1.95,suny=1.0); bk(.30,.18,2,2.4,5,-.55,'#1D5F39'); bk(-.05,.16,3,.2,7,-.42,'#2F7D42')
    for x,y,s,c in ((2.45,.1,.7,'#1C5F36'),(2.05,.02,.5,'#236B3D'),(-2.5,-.05,.55,'#1C5F36')): pohon(G(x,y,s,-.40),c)
    bk(-.52,.08,2,.9,5,-.30,LEAF); g=G()
    # papan catur melengkung ke depan
    y0=-.72; rows=[-.72,-.92,-1.18,-1.52,-2.0]
    g.s(P((-3.4,-.72),(3.4,-.72),(5,-2.0),(-5,-2.0)),-.20,PAPER)
    for r in range(4):
        ya,yb=rows[r],rows[r+1]; wa,wb=[.62*(1+.30*q) for q in (r,r+1)]
        wa,wb=.62+.17*r,.62+.17*(r+1)
        for c in range(-6,6):
            if (r+c)%2==0: g.s(P((c*wa,ya),((c+1)*wa,ya),((c+1)*wb,yb),(c*wb,yb)),-.15,'#8FB97C',.03,.004)
    catur('putih','k',G(.95,-1.12,1.55,.02)); catur('hijau','n',G(-.72,-1.38,1.95,.12)); catur('putih','p',G(2.10,-1.18,1.12,.08)); catur('hijau','p',G(-2.15,-1.10,1.02,.05)); shot('sampul-catur',1170,720,5.85,0,-.15)
def do_sampul_juragan():
    start(); langit(sunx=.35,suny=1.16,r=.36); bk(.42,.18,2,.2,5,-.55,'#1D5F39'); bk(.05,.20,3,1.2,7,-.42,'#2F7D42'); bk(-.42,.14,2,2.6,5,-.30,LEAF); bk(-.95,.10,2,.6,5,-.20,PALE)
    r=k.road([(.55,.18),(-.15,-.18),(.9,-.62),(-.5,-1.08),(.4,-2.3)],[.05,.13,.30,.55,.95]); G().s(r,-.12,PAPER); r2=k.road([(.55,.18),(-.15,-.18),(.9,-.62),(-.5,-1.08),(.4,-2.3)],[.006,.012,.026,.045,.07]); G().s(r2,-.085,LEAF,.02)
    for x,y,s,c in ((-2.6,.05,.6,'#1C5F36'),(1.35,.02,.5,'#1C5F36'),(2.65,-.35,.7,MID),(-1.25,-.42,.5,'#236B3D')): pohon(G(x,y,s,-.25),c)
    toko(G(-1.72,-1.02,1.18,.0)); toko(G(1.78,-.92,1.05,-.02),ORANGE,ORANGEP,'#6E3512'); warung(G(-.55,-.34,.52,-.16)); warung(G(2.42,-1.52,.86,.10),ORANGE,ORANGEP,'#6E3512') if False else None
    mobil(G(.18,-1.62,.86,.10),FOREST,'#0A3319','#0D4422'); shot('sampul-juragan',1170,720,5.85,0,-.15)
def do_kartu():
    """Gambar kecil untuk kartu di Beranda, latar transparan, rata kanan bawah"""
    start(); g=G(); g.s(bukit(-.28,.16,2,1.0,5),-.30,'#CFE6A6'); g.s(bukit(-.52,.12,2,2.6,5),-.18,LEAF); g.s(bukit(-.80,.09,2,.3,5),-.08,MID)
    warung(G(.95,-.62,.78,-.10)); tameng(G(-.98,-.12,.74,-.12)); catur('putih','n',G(.02,-.92,1.42,.05)); pohon(G(1.62,-.62,.6,-.12),FOREST); shot('kartu-main',660,390,3.6,0,-.02)
if __name__=='__main__':
    for w in sys.argv[1:]:
        if w!='pre': globals()['do_'+w]()
