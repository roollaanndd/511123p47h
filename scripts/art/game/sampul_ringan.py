"""Sampul empat game ringan. python scripts/art/game/sampul_ringan.py kuis beda kata tumpuk [pre]"""
import sys
from ringan import *
import ringan as cari
from adegan import langit, bk, bukit
def huruf(s,x,y,size,z,col,g=None):
    m=k.pap('h'+col,col); o=k.text(s,size,.012,m,font='sora'); k.place(o,(x,y,z)); return o
def pendaki2(g):
    orang(g,0,.50,JADE,1,0); g.s(rr(-.13,.44,.16,.28,.05),-.03,ORANGED); g.s(sbox(-.13,0,-.03,.12).union(sbox(.03,0,.13,.12)),-.02,INK); g.s(C(0,.80,.13).intersection(sbox(-.2,.78,.2,1)).union(rr(.05,.785,.30,.04,.015)),.10,GOLD); g.s(line([(.26,0),(.24,.62)],.025),.04,WOODD); g.s(line([(.10,.46),(.25,.42)],.05),.07,'#E8C39A')
def kuis():
    start(); langit(sunx=-1.9,suny=1.0,r=.36); bk(.35,.18,2,2.4,5,-.55,'#1D5F39'); bk(-.10,.14,3,.2,7,-.42,'#2F7D42')
    r=[(-3.3,-1.75),(-2.2,-1.35),(-1.3,-1.22),(-.4,-.62),(.4,-.45),(1.1,.12),(1.75,.34),(2.3,.30),(3.3,-.1)]
    hill=cr(r,14); hill=list(hill.coords) if hasattr(hill,'coords') else list(hill)
    g=G(); g.s(Polygon([(x+.12,y+.16) for x,y in hill]+[(3.5,-4),(-3.5,-4)]).buffer(0),-.28,MID); g.s(Polygon(hill+[(3.5,-4),(-3.5,-4)]).buffer(0),-.18,LEAF)
    for x,y in ((-2.45,-1.62),(-1.95,-1.50),(-.95,-1.14),(-.55,-.88),(.18,-.68),(.62,-.52),(1.12,-.12),(1.48,.08)): g.s(C(x,y+.02,.055),-.12,PAPER,.02)
    pohon(G(-2.75,-1.42,.62,-.30),'#1C5F36'); pohon(G(2.75,.10,.60,-.30),'#1C5F36')
    tenda(G(-1.42,-1.24,.92,-.10)); bendera(G(1.80,.33,1.12,-.10)); pendaki2(G(.42,-.52,1.38,.02)); awan(G(.55,.72,.62,-.45),'#EAF4DA')
    shot('sampul-kuis',1170,720,5.85,0,-.15)
def beda():
    start(); g=G(); g.s(sbox(-5,-4,5,4),-.9,'#0F4A2B'); g.s(C(-2.2,1.4,1.5),-.84,'#155434'); g.s(C(2.6,-1.6,1.7),-.80,'#155434')
    for x,rot,at,kc,mt in ((-1.32,3,RED,ORANGE,True),(1.36,-3,JADE,ORANGE,False)):
        q=G(x,-.12,1,-.1,rot)
        q.s(rr(0,0,2.62,2.55,.16),0,PAPER); w=rr(0,0,2.40,2.33,.10); q.s(w,.045,'#CFE7DF')
        q.s(w.intersection(P((-1.3,-.35),(-.5,.02),(.4,-.18),(1.3,.10),(1.3,-1.3),(-1.3,-1.3))),.09,'#7DB878'); q.s(w.intersection(P((-1.3,-.62),(1.3,-.50),(1.3,-1.3),(-1.3,-1.3))),.13,LEAF)
        def p(px,py,s,z): 
            a=math.radians(rot); return G(x+px*math.cos(a)-py*math.sin(a),-.12+px*math.sin(a)+py*math.cos(a),s,z,rot)
        rumah(p(-.45,-.62,1.25,.10),at); pohonb(p(.62,-.58,.95,.10),FOREST,MID); kucing(p(.30,-1.04,.62,.24),kc,ORANGED)
        if mt: matahari(p(.62,.35,.72,.08),GOLD,ORANGEP)
        else: awan(p(.60,.52,.62,.08),PAPER)
    def cincin(x,y,r): G().s(C(x,y,r).difference(C(x,y,r-.075)),.20,GOLD,.03)
    cincin(1.94,.52,.46)
    shot('sampul-beda',1170,720,5.85,0,-.15)
def kata():
    start(); langit(sunx=2.0,suny=1.05,r=.36); bk(.30,.18,2,2.4,5,-.55,'#1D5F39'); bk(-.20,.16,3,.2,7,-.42,'#2F7D42'); bk(-1.25,.08,2,.9,5,-.30,LEAF)
    def baris(y,w,m,z,s=.92):
        for i,(h,c) in enumerate(zip(w,m)):
            x=(i-2)*1.0; r=(-3,2,-1,3,-2)[i]; g=G(x,y,s,z,r)
            if c=='p': g.s(rr(0,0,.88,.88,.16),0,'#0D4422'); g.s(rr(0,.035,.88,.86,.16),.05,'#2F8F4A'); t=PAPER
            elif c=='a': g.s(rr(0,0,.88,.88,.40),0,ORANGED); g.s(rr(0,.035,.88,.86,.40),.05,GOLD); t='#3A2A08'
            else: g.s(rr(0,0,.88,.88,.16),0,STONE); g.s(rr(0,.035,.88,.86,.16),.05,PAPER); t='#3E4741'
            o=huruf(h,x,y+.03,.60*s,z+.12,t); o.rotation_euler[2]=math.radians(r)
    baris(.42,'KERAS','ptapt',-.05); baris(-.66,'KABAR','ppppp',.02,1.0)
    shot('sampul-kata',1170,720,5.85,0,-.15)
def tumpuk():
    start(); langit(sunx=-1.8,suny=.95,r=.40); bk(-.15,.18,2,.4,5,-.55,'#1D5F39'); bk(-.75,.14,3,1.6,7,-.42,'#2F7D42'); bk(-1.35,.08,2,.9,5,-.30,LEAF)
    awan(G(1.95,.10,.72,-.45),'#EAF4DA'); awan(G(-2.25,-.45,.56,-.45),'#EAF4DA')
    col=[(PAPER,STONE,SKYB),(ORANGE,ORANGED,ORANGEP),(JADE,SEADD,'#CFE7DF'),(GOLD,'#C08A22',CREAM),(LEAF,MID,MINT),(RED,'#963324',ORANGEP)]
    y=-1.98
    def balok(x,y,w,c,z=0,r=0):
        f,s,j=c; g=G(x,y,1,z,r); g.s(rr(0,0,w,.46,.05),0,s); g.s(rr(0,.045,w,.40,.05),.06,f)
        n=int((w-.12)/.34)
        for i in range(n): g.s(rr((i-(n-1)/2)*.34,.05,.17,.19,.02),.11,j,.02)
    for i,(x,w) in enumerate(((0,2.3),(.02,2.3),(.10,2.14),(.10,2.14),(.02,1.98),(.02,1.98))): balok(x,y+i*.46,w,col[i%6],.01*i)
    balok(.92,y+6*.46+.16,1.98,col[0],.10)
    shot('sampul-tumpuk',1170,720,5.85,0,-.15)
if __name__=='__main__':
    for w in sys.argv[1:]:
        if w!='pre': globals()[w]()
