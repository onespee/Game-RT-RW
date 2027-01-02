"""Preman mabuk -> preman.glb. Butuh buat_kakek.py di folder yang sama."""
import io, json, struct
import numpy as np
from PIL import Image
import buat_kakek as k
from buat_kakek import V3, qa, qm, qi, X, Y, Z, loft, ball, grid, mix, unit, TAU
for L in (k.P,): pass
# --- rig (tanpa tongkat, bahu lebih lebar) ---
k.NAMES.remove("cane"); k.ID={n:i for i,n in enumerate(k.NAMES)}; del k.PAR["cane"]; del k.REST["cane"]
R=k.REST
R.update(hips=V3(0,.92,0),spine=V3(0,1.04,0),chest=V3(0,1.23,0),neck=V3(0,1.46,0),head=V3(0,1.53,.005))
for s,x in (("L",1),("R",-1)):
    for n,p in (("upperarm",(.232,1.39,0)),("forearm",(.292,1.12,-.005)),("hand",(.322,.87,.012)),("thigh",(.095,.92,0)),("shin",(.105,.50,.008)),("foot",(.115,.08,0))):
        R[n+"_"+s]=V3(p[0]*x,p[1],p[2])
P,N,UV,JN,W,F=[],[],[],[],[],[]
k.P,k.N,k.UV,k.JN,k.W,k.F=P,N,UV,JN,W,F
k.T.update(tato=(0,3),celana=(1,3),stubble=(2,3))
GRUP=[]; mulai=0
def grup(nama):
    global mulai
    GRUP.append((nama,mulai,len(F))); mulai=len(F)
def pita(titik,lebar,tex,w):
    c=[V3(*p) for p in titik]; rows=[]
    for i,p in enumerate(c):
        a=unit(c[min(i+1,len(c)-1)]-c[max(i-1,0)]); s=unit(np.cross(a,V3(0,0,1)))*lebar
        rows.append([p-s,p,p+s])
    grid(rows,tex,w)
def torso_w(p):
    return mix("hips","spine",(p[1]-.98)/.10) if p[1]<1.08 else mix("spine","chest",(p[1]-1.16)/.14)
H=lambda p:"head"
def L(sec,tex,w,n=20,caps=(False,False)): loft([((0,y,z),rx,rz) for y,rx,rz,z in sec],tex,w,n=n,caps=caps)
D=.04
def hb(x,y,z,r,tex,**kw): ball((x,y+D,z),r,tex,"head",**kw)
def hp(pts,lebar,tex): pita([(x,y+D,z) for x,y,z in pts],lebar,tex,"head")
def hl(sec,tex,n=16,caps=(False,False)): loft([((x,y+D,z),rx,rz) for x,y,z,rx,rz in sec],tex,"head",n=n,caps=caps)
# kepala & wajah
L([(1.43,.075,.072,0),(1.55,.068,.068,.008)],"skin",lambda p:mix("neck","head",(p[1]-1.50)/.05),n=12)
hl([(0,1.470,.035,.048,.040),(0,1.490,.022,.088,.074),(0,1.520,.012,.096,.090),(0,1.555,.008,.094,.094),(0,1.595,.004,.090,.095),(0,1.630,0,.084,.090),(0,1.662,-.004,.062,.070),(0,1.676,-.006,.022,.028)],"skin",n=20,caps=(False,True))
hl([(0,1.532,.108,.028,.017),(0,1.556,.105,.017,.014),(0,1.592,.092,.009,.006)],"skin",n=8)
for x in (-1,1):
    hb(x*.095,1.558,0,(.014,.030,.020),"skin",n=8,m=5)
    hb(x*.033,1.573,.094,(.013,.0045,.006),"white",n=8,m=4); hb(x*.031,1.573,.0995,(.0048,.0044,.003),"dark",n=6,m=4)
    hp([(x*.010,1.580,.104),(x*.036,1.594,.103),(x*.062,1.596,.088)],.007,"dark")
    hp([(x*.018,1.562,.099),(x*.036,1.558,.099),(x*.052,1.564,.092)],.0022,"lip")
hp([(.028,1.615,.097),(.046,1.578,.104),(.055,1.535,.094),(.058,1.515,.086)],.0028,"lip")      # bekas luka
hp([(-.032,1.500,.097),(0,1.508,.102),(.034,1.497,.096)],.0045,"lip")
hl([(0,1.468,.062,.040,.018),(0,1.483,.078,.058,.022),(0,1.494,.082,.050,.018)],"stubble",n=14,caps=(True,True))
hp([(-.046,1.515,.096),(0,1.524,.108),(.046,1.515,.096)],.006,"stubble")
hb(0,1.575,-.040,(.095,.080,.066),"hair",n=16,m=8)
for x in (-1,1):   # rambut gondrong
    hl([(x*.092,1.43,-.060,.018,.028),(x*.102,1.50,-.045,.030,.040),(x*.088,1.60,-.030,.022,.040)],"hair",n=8,caps=(True,True))
hl([(0,1.40,-.105,.045,.020),(0,1.50,-.100,.085,.035),(0,1.59,-.080,.075,.035)],"hair",n=12,caps=(True,True))
hl([(0,1.618,0,.098,.104),(0,1.655,-.004,.085,.093),(0,1.682,-.008,.045,.052),(0,1.688,-.008,.002,.002)],"blangkon",n=20)   # bandana
hb(0,1.625,-.108,(.025,.022,.022),"blangkon",n=8,m=5)
for x in (-1,1): loft([((x*.030,1.56+D,-.140),.004,.002),((x*.008,1.625+D,-.112),.018,.006)],"blangkon","head",n=6,along=True)
# badan: singlet + rompi kulit terbuka
BD=[(.95,.165,.120,.010),(1.04,.160,.125,.016),(1.13,.165,.125,.012),(1.25,.205,.135,.006),(1.36,.225,.120,-.004),(1.43,.180,.095,-.006),(1.47,.085,.072,0)]
L(BD,"lurik",torso_w,n=24)
def rompi():
    rows=[]
    for y,rx,rz,z,buka in [(1.00,.171,.135,.015,40),(1.13,.173,.133,.012,38),(1.25,.213,.143,.006,34),(1.36,.233,.128,-.004,36),(1.44,.184,.101,-.006,45),(1.475,.095,.080,0,60)]:
        rows.append([V3(rx*np.sin(t),y,z+rz*np.cos(t)) for t in np.linspace(np.radians(buka),TAU-np.radians(buka),25)])
    grid(rows,"wood",torso_w)
rompi()
pita([(-.062,1.47,.062),(-.045,1.38,.128),(0,1.28,.150),(.045,1.38,.128),(.062,1.47,.062)],.007,"gold","chest")
ball((0,1.265,.150),(.022,.026,.008),"gold","chest",n=8,m=4)
L([(.90,.125,.092,0),(.94,.172,.125,.006),(1.00,.170,.126,.012)],"celana",lambda p: mix("thigh_L" if p[0]>0 else "thigh_R","hips",(p[1]-.88)/.1),n=24,caps=(True,False))
L([(.965,.178,.133,.010),(1.005,.176,.133,.012)],"leather","hips",n=24)
ball((0,.985,.146),(.032,.022,.008),"gold","hips",n=8,m=4)
for s,x in (("L",1),("R",-1)):
    sh,el,wr=R["upperarm_"+s],R["forearm_"+s],R["hand_"+s]; fa="forearm_"+s; ua="upperarm_"+s
    def w(p,ua=ua,fa=fa,sh=sh,el=el):
        if p[1]>sh[1]-.07: return mix(ua,"chest",(p[1]-(sh[1]-.07))/.12)
        return mix(ua,fa,(el[1]+.05-p[1])/.10)
    loft([(wr,.036,.036),(el*.5+wr*.5,.054,.054),(el,.049,.049)],"skin",w,n=12,caps=(False,False),along=True)
    loft([(el,.049,.049),(sh*.5+el*.5,.070,.070),(sh+V3(0,-.03,0),.072,.070),(sh+V3(-x*.05,.035,0),.035,.045)],"tato",w,n=12,caps=(False,True),along=True)
    loft([(wr+V3(0,-.100,.012),.025,.032),(wr+V3(0,-.062,.016),.036,.046),(wr+V3(0,-.020,.004),.032,.040),(wr+V3(0,.016,0),.032,.034)],"skin","hand_"+s,n=10)
    loft([(wr+V3(0,.010,0),.041,.041),(wr+V3(0,.045,0),.045,.045)],"leather",fa,n=10,caps=(False,False),along=True)
    h,kn,an=R["thigh_"+s],R["shin_"+s],R["foot_"+s]
    loft([(an+V3(0,.06,0),.058,.062),(kn*.5+an*.5,.068,.072),(kn,.072,.076),(h*.5+kn*.5,.084,.088),(h+V3(0,-.03,0),.096,.100)],"celana",
         lambda p,s=s,kn=kn: mix("thigh_"+s,"shin_"+s,(kn[1]+.06-p[1])/.12),n=14,caps=(False,False),along=True)
    ball((kn[0],kn[1]+.01,kn[2]+.072),(.042,.020,.008),"skin","shin_"+s,n=8,m=4)                 # lutut sobek
    loft([(an+V3(0,-.02,0),.056,.060),(an+V3(0,.11,0),.062,.066)],"leather","foot_"+s,n=12,caps=(False,False))
    rows=[[V3(an[0]-r*np.sin(t),max(y+hh*np.cos(t),0),z) for t in np.linspace(0,TAU,13)] for z,y,r,hh in [(-.085,.048,.040,.045),(-.02,.055,.062,.055),(.07,.045,.066,.045),(.14,.038,.058,.036),(.18,.030,.030,.026)]]
    grid([[V3(an[0],.048,-.085)]*13]+rows+[[V3(an[0],.030,.18)]*13],"leather","foot_"+s)
# botol di tangan kanan
g=R["hand_R"]+V3(0,-.060,.055)
loft([(g+V3(0,y,0),r,r) for y,r in [(-.20,.040),(-.05,.042),(0,.030),(.03,.016),(.095,.015)]],"sarung","hand_R",n=12)
loft([(g+V3(0,.095,0),.018,.018),(g+V3(0,.110,0),.018,.018)],"gold","hand_R",n=8)
k.P,k.N,k.UV,k.JN,k.W,k.F=(np.array(P,np.float32),np.array(N,np.float32),np.array(UV,np.float32),np.array(JN,np.uint8),np.array(W,np.float32),np.array(F,np.uint16))
def pose(clip,t):
    loc={n:np.array([0,0,0,1.]) for n in k.NAMES}; hips=R["hips"].copy()
    c,s=np.cos(TAU*t),np.sin(TAU*t); c2,s2=np.cos(2*TAU*t),np.sin(2*TAU*t)
    xL,xR=.15,-.15
    if clip=="idle":                       # berdiri goyang
        hips[1]-=.03+.008*c2
        roll,pit,yaw=7*s+2*s2,7+6*np.sin(TAU*t+1.9),6*c
        head=(16+8*s2,12*c,13*np.sin(TAU*t-1))
        feet={"L":(.04,0,0),"R":(-.05,0,0)}; armL=(-6*s,14,-22); armR=(-14-8*c,16,-34)
    elif clip=="walk":                     # sempoyongan: dua siklus langkah tidak rata
        u=(2*t)%1; hips[1]-=.05-.022*np.cos(2*TAU*(2*u/2-.31))
        roll,pit,yaw=13*s+4*np.sin(3*TAU*t),9+7*s2,10*np.sin(TAU*t+1.2)
        head=(14+10*s2,14*np.sin(TAU*t+2),-14*np.sin(TAU*t-.6))
        feet={"L":k.foot_path(2*t,.38,.09,.62),"R":k.foot_path(2*t+.5+.05*s,.38,.05,.62)}
        xL,xR=.13-.15*max(0,s)**2,-.13+.15*max(0,-s)**2          # langkah menyilang
        armL=(28*np.sin(2*TAU*t)+8*s,22+14*s,-20-10*c); armR=(-18-14*np.sin(2*TAU*t),20-12*s,-40)
    else:                                  # lari terhuyung
        u=2*t; hips[1]-=.07-.045*(1-np.cos(2*TAU*(u-.15)))/2
        roll,pit,yaw=15*s,22+8*s2,12*np.sin(TAU*t+1)
        head=(-6+8*s2,12*c,-12*s)
        feet={"L":k.foot_path(u,.52,.18,.42),"R":k.foot_path(u+.5+.05*s,.52,.12,.42)}
        xL,xR=.13-.10*max(0,s),-.13+.10*max(0,-s)
        armL=(45*np.sin(2*TAU*t),32+18*s,-50-20*c); armR=(-40*np.sin(2*TAU*t),28-15*s,-65)
    loc["spine"]=qm(qa(Y,yaw*.5),qm(qa(Z,roll*.55),qa(X,pit*.6)))
    loc["chest"]=qm(qa(Y,yaw*.5),qm(qa(Z,roll*.45),qa(X,pit*.4)))
    loc["head"]=qm(qa(Y,head[1]),qm(qa(Z,head[2]),qa(X,head[0])))
    for a,x,fx,arm in (("L",1,xL,armL),("R",-1,xR,armR)):
        z,y,air=feet[a]; target=V3(fx,R["foot_L"][1]+y,z)
        ph=(2*t if clip!="idle" else 0)+(0 if a=="L" else .5)
        pitch=(0 if clip=="idle" else 14)*air*np.cos(np.pi*(ph%1))
        target[1]+=max(0,.17*np.sin(np.radians(abs(pitch)))-y*.5)
        k.ik(loc,hips,"thigh_"+a,"shin_"+a,"foot_"+a,target,V3(x*.35,0,1))
        wq,_=k.world(loc,hips); loc["foot_"+a]=qm(qi(wq["shin_"+a]),qm(qa(Y,x*12),qa(X,pitch)))
        loc["upperarm_"+a]=qm(qa(Z,x*arm[1]),qa(X,arm[0])); loc["forearm_"+a]=qa(X,arm[2])
    return loc,hips
k.pose=pose; k.CLIPS={"idle":3.6,"walk":2.6,"run":1.5}
png0,atlas=k.textures(); A=Image.fromarray(atlas)
def pakai(n,im): A.paste(im,(k.T[n][0]*256,k.T[n][1]*256))
im,d=k.tile((196,190,176),10)
for x in range(0,256,12): d.line([(x,0),(x,255)],fill=(176,170,156),width=3)
pakai("lurik",im)
im,d=k.tile((160,106,74),3)
for y in range(20,240,62):
    for x in range(0,257,64):
        d.arc((x-26,y-20,x+26,y+28),200,520,fill=(30,66,62),width=8); d.polygon([(x+32,y-18),(x+46,y+14),(x+18,y+14)],fill=(30,66,62))
        d.line([(x-30,y+36),(x+36,y+26)],fill=(30,66,62),width=6)
pakai("tato",im)
im,d=k.tile((56,76,104),9)
for x,y in [(40,60),(150,120),(210,40),(90,190),(180,220)]:
    d.line([(x-20,y),(x+22,y+3)],fill=(186,196,208),width=5); d.line([(x-14,y+9),(x+16,y+11)],fill=(140,156,178),width=3)
pakai("celana",im)
im,d=k.tile((160,32,30),5)
for y in range(16,256,40):
    for x in range((y//40%2)*20,256,40): d.ellipse((x-5,y-5,x+5,y+5),fill=(232,220,200))
pakai("blangkon",im)
for n,c,j in [("skin",(160,106,74),4),("wood",(32,28,28),4),("leather",(48,34,26),4),("hair",(22,18,16),9),("sarung",(48,110,66),4),("stubble",(82,58,46),22),("lip",(112,56,50),4)]:
    pakai(n,k.tile(c,j)[0])
buf=io.BytesIO(); A.save(buf,"PNG",optimize=True); png=buf.getvalue()
OUT="/mnt/user-data/outputs/preman.glb"; ANIMS=k.bake(); k.export(OUT,png,ANIMS)
g=open(OUT,'rb').read(); n=struct.unpack('<I',g[12:16])[0]
print("tris",len(k.F),"tinggi",k.P[:,1].max(),"MB",len(g)/1e6)
