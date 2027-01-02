"""Anak perempuan modular -> anak_perempuan.glb. Butuh buat_kakek.py di folder yang sama."""
import io, json, struct
import numpy as np
from PIL import Image
import buat_kakek as k
from buat_kakek import V3, qa, qm, qi, X, Y, Z, loft, ball, grid, mix, unit, TAU
for L in (k.P,): pass
# --- rig (tanpa tongkat, bahu lebih lebar) ---
k.NAMES.remove("cane"); k.ID={n:i for i,n in enumerate(k.NAMES)}; del k.PAR["cane"]; del k.REST["cane"]
R=k.REST
R.update(hips=V3(0,.60,0),spine=V3(0,.68,0),chest=V3(0,.80,0),neck=V3(0,.96,0),head=V3(0,1.01,0))
for s,x in (("L",1),("R",-1)):
    for n,p in (("upperarm",(.125,.915,0)),("forearm",(.168,.74,-.004)),("hand",(.19,.57,.008)),("thigh",(.066,.60,0)),("shin",(.068,.33,.006)),("foot",(.07,.058,0))):
        R[n+"_"+s]=V3(p[0]*x,p[1],p[2])
P,N,UV,JN,W,F=[],[],[],[],[],[]
k.P,k.N,k.UV,k.JN,k.W,k.F=P,N,UV,JN,W,F
k.T.update(batik=(0,3),celana=(1,3))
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
    return mix("hips","spine",(p[1]-.63)/.08) if p[1]<.70 else mix("spine","chest",(p[1]-.74)/.10)
H=lambda p:"head"
def L(sec,tex,w,n=20,caps=(False,False)): loft([((0,y,z),rx,rz) for y,rx,rz,z in sec],tex,w,n=n,caps=caps)
def arm_w(s):
    sh,el=R["upperarm_"+s],R["forearm_"+s]
    return lambda p: mix("upperarm_"+s,"chest",(p[1]-(sh[1]-.04))/.08) if p[1]>sh[1]-.04 else mix("upperarm_"+s,"forearm_"+s,(el[1]+.035-p[1])/.07)
def leg_w(s): return lambda p: mix("thigh_"+s,"shin_"+s,(R["shin_"+s][1]+.04-p[1])/.08)
def sw(p):
    if p[1]>.63: return torso_w(p)
    side=float(np.clip(.5+p[0]/.11,0,1)); d=float(np.clip((.63-p[1])/.14,0,1))
    return {"hips":1-d,"thigh_L":d*side,"thigh_R":d*(1-side)}
# --- badan: kepala besar, pipi bulat, mata besar ---
L([(.94,.035,.034,0),(1.02,.034,.034,.004)],"skin",lambda p:mix("neck","head",(p[1]-.98)/.04),n=10)
L([(1.005,.030,.028,.030),(1.022,.072,.068,.018),(1.055,.100,.096,.008),(1.095,.108,.106,.004),(1.140,.108,.108,.002),
   (1.185,.098,.100,0),(1.220,.072,.076,-.002),(1.238,.028,.030,-.004)],"skin","head",caps=(False,True))
loft([((0,1.068,.110),.010,.009),((0,1.088,.108),.005,.005)],"skin","head",n=8)
for x in (-1,1):
    ball((x*.108,1.09,0),(.012,.026,.017),"skin","head",n=8,m=5)
    ball((x*.040,1.103,.103),(.018,.017,.007),"white","head",n=10,m=5)
    ball((x*.039,1.102,.1095),(.0105,.0125,.003),"dark","head",n=10,m=5)
    ball((x*.036,1.107,.1128),(.0033,.0033,.0015),"white","head",n=6,m=3)
    pita([(x*.022,1.130,.108),(x*.042,1.136,.108),(x*.062,1.129,.098)],.002,"hair","head")
pita([(-.022,1.048,.105),(0,1.042,.108),(.022,1.048,.105)],.0030,"lip","head")
for s,x in (("L",1),("R",-1)):
    sh,el,wr=R["upperarm_"+s],R["forearm_"+s],R["hand_"+s]
    loft([(wr,.019,.019),(el,.026,.026),(sh+V3(0,-.03,0),.032,.032)],"skin",arm_w(s),n=10,along=True)
    loft([(wr+V3(0,-.065,.008),.012,.018),(wr+V3(0,-.040,.012),.016,.027),(wr+V3(0,-.014,.002),.016,.024),(wr+V3(0,.01,0),.017,.018)],"skin","hand_"+s,n=8)
    h,kn,an=R["thigh_"+s],R["shin_"+s],R["foot_"+s]
    loft([(an,.024,.026),(kn*.4+an*.6,.036,.038),(kn,.036,.038),(h+V3(0,-.03,0),.040,.042)],"skin",leg_w(s),n=10,along=True)
grup("badan")
def iris(s,sec,tex):
    x=R["foot_"+s][0]
    rows=[[V3(x-r*np.sin(t),y+hh*np.cos(t),z) for t in np.linspace(0,TAU,13)] for z,y,r,hh in sec]
    grid([[V3(x,sec[0][1],sec[0][0])]*13]+rows+[[V3(x,sec[-1][1],sec[-1][0])]*13],tex,"foot_"+s)
def alas(s,tex,t): iris(s,[(-.052,t,.026,t),(-.025,t,.036,t),(.045,t,.040,t),(.095,t,.032,t),(.115,t,.016,t)],tex)
def kaki_telanjang(s): iris(s,[(-.042,.034,.022,.021),(-.015,.040,.028,.030),(.03,.032,.031,.021),(.075,.026,.032,.014),(.102,.023,.020,.009)],"skin")
for s in "LR":
    alas(s,"white",.012); iris(s,[(-.048,.048,.030,.028),(-.02,.052,.038,.036),(.03,.045,.040,.030),(.08,.037,.037,.020),(.108,.030,.022,.012)],"leather")
    an=R["foot_"+s]
    loft([(an+V3(0,.0,0),.030,.032),(an+V3(0,.055,0),.031,.033)],"white",leg_w(s),n=10)
    pita([(an[0]-.018,.084,.028),(an[0],.076,.045),(an[0]+.018,.084,.028)],.005,"white","foot_"+s)
grup("sepatu_kets")
for s in "LR":
    kaki_telanjang(s); alas(s,"leather",.008)
    iris(s,[(-.048,.034,.027,.022),(-.020,.026,.034,.018)],"leather"); iris(s,[(.06,.027,.038,.018),(.105,.023,.028,.012)],"leather")
    an=R["foot_"+s]; loft([(an+V3(-.032,.004,.015),.005,.005),(an+V3(0,.014,.030),.005,.005),(an+V3(.032,.004,.015),.005,.005)],"leather","foot_"+s,n=6,along=True)
grup("sepatu_pantofel")
for s in "LR":
    kaki_telanjang(s); alas(s,"leather",.009); an=R["foot_"+s]
    for d in (-1,1): loft([(V3(an[0]+d*.028,.018,.035),.004,.004),(V3(an[0],.048,.070),.004,.004)],"leather","foot_"+s,n=6,along=True)
grup("sepatu_sandal")
def tutup():
    L([(1.168,.108,.111,-.004),(1.205,.094,.100,-.006),(1.238,.068,.072,-.008),(1.252,.026,.028,-.008)],"hair","head",caps=(False,True))
    ball((0,1.115,-.032),(.112,.100,.086),"hair","head",n=16,m=8)
    pita([(-.085,1.165,.075),(-.040,1.176,.104),(.005,1.170,.108),(.050,1.180,.100),(.088,1.160,.072)],.014,"hair","head")
def ikat(p): ball(p,(.022,.022,.022),"wood","head",n=8,m=5)
tutup()
for x in (-1,1):
    ikat((x*.116,1.125,-.035)); loft([((x*.150,.985,-.040),.008,.008),((x*.158,1.04,-.040),.034,.030),((x*.128,1.12,-.035),.018,.018)],"hair","head",n=10,along=True)
grup("rambut_kuncirdua")
tutup()
for x in (-1,1): loft([((x*.092,1.015,-.012),.022,.040),((x*.108,1.055,-.012),.028,.052),((x*.103,1.13,-.014),.022,.048)],"hair","head",n=10,along=True)
loft([((0,1.015,-.085),.070,.030),((0,1.07,-.095),.090,.035)],"hair","head",n=12); ikat((.085,1.19,.060)); grup("rambut_bob")
tutup()
for x in (-1,1):
    for i,(y,r) in enumerate([(1.065,.032),(1.020,.028),(.975,.025),(.935,.021)]): ball((x*(.100+.004*i),y,-.025+.012*i),(r,.030,r),"hair","head",n=8,m=5)
    ikat((x*.118,.905,.022))
grup("rambut_kepang")
tutup(); ikat((0,1.185,-.125)); loft([((0,.955,-.140),.008,.008),((0,1.04,-.185),.044,.032),((0,1.15,-.175),.040,.032),((0,1.188,-.130),.018,.018)],"hair","head",n=10,along=True); grup("rambut_ekorkuda")
# --- baju ---
def badan_baju(tex,bawah=.575): L([(bawah,.108,.082,.006),(.66,.097,.076,.008),(.74,.098,.076,.008),(.82,.108,.080,.004),(.89,.120,.076,0),(.935,.112,.062,-.002),(.965,.042,.040,0)],tex,sw,n=24)
def lengan(tex,panjang):
    for s,x in (("L",1),("R",-1)):
        sh,el,wr=R["upperarm_"+s],R["forearm_"+s],R["hand_"+s]
        sec=[(sh*.5+el*.5,.038,.038),(sh+V3(-x*.002,-.022,0),.047,.046),(sh+V3(-x*.022,.022,0),.026,.030)]
        if panjang: sec=[(wr+V3(0,.008,0),.024,.024),(el,.032,.032)]+sec
        loft(sec,tex,arm_w(s),n=10,caps=(False,True),along=True)
def kerah():
    for x in (-1,1): pita([(x*.040,.967,.026),(x*.036,.945,.060),(x*.010,.925,.077)],.012,"white","chest")
badan_baju("lurik"); lengan("lurik",False); loft([((0,.955,0),.046,.045),((0,.968,0),.042,.041)],"white","chest",n=14,caps=(False,False))
ball((0,.825,.086),(.028,.028,.006),"white",torso_w,n=10,m=5); grup("baju_kaos")
badan_baju("lurik"); lengan("lurik",True); kerah()
for y in (.89,.82,.75,.68): ball((0,y,.083 if y>.7 else .086),(.007,.007,.006),"white",torso_w,n=6,m=3)
grup("baju_kemeja")
badan_baju("batik",.62); lengan("batik",False); kerah()
L([(.36,.172,.132,0),(.48,.142,.108,.002),(.645,.100,.079,.007)],"batik",sw,n=28)
loft([((0,.625,.007),.103,.082),((0,.665,.008),.100,.080)],"wood",torso_w,n=24,caps=(False,False)); grup("baju_terusan")
# --- bawahan ---
L([(.35,.168,.128,0),(.46,.144,.108,.002),(.56,.120,.092,.004),(.64,.090,.070,.007)],"celana",sw,n=28); grup("bawah_rok")
def celana(pendek):
    L([(.50,.075,.055,0),(.55,.102,.078,0),(.64,.090,.070,.007)],"celana",lambda p: mix("thigh_L" if p[0]>0 else "thigh_R","hips",(p[1]-.50)/.08),caps=(True,False))
    for s,x in (("L",1),("R",-1)):
        h,kn,an=R["thigh_"+s],R["shin_"+s],R["foot_"+s]
        sec=[(kn+V3(0,.02,0),.046,.048),(h+V3(0,-.015,0),.052,.060)]
        if not pendek: sec=[(an+V3(0,.025,0),.036,.038),(kn,.046,.048)]+sec[1:]
        loft(sec,"celana",leg_w(s),n=12,caps=(False,False),along=True)
celana(False); grup("bawah_panjang")
celana(True); grup("bawah_pendek")
k.P,k.N,k.UV,k.JN,k.W,k.F=(np.array(P,np.float32),np.array(N,np.float32),np.array(UV,np.float32),np.array(JN,np.uint8),np.array(W,np.float32),np.array(F,np.uint16))
# --- animasi ---
def pose(clip,t):
    loc={n:np.array([0,0,0,1.]) for n in k.NAMES}; c,s=np.cos(TAU*t),np.sin(TAU*t); hips=R["hips"].copy()
    if clip=="idle":
        br=(1-c)/2; hips[1]-=.012+.004*br
        loc["spine"]=qa(X,3-br); loc["chest"]=qa(X,1-br); loc["head"]=qa(Y,3*s)
        feet={a:(0,0,0) for a in "LR"}; sw_,el=0,-9
    elif clip=="walk":
        hips[1]-=.03-.016*np.cos(2*TAU*(t-.31))
        loc["spine"]=qm(qa(Y,4*c),qa(X,4)); loc["chest"]=qm(qa(Y,3*c),qa(X,2)); loc["head"]=qa(Y,-7*c)
        feet={"L":k.foot_path(t,.30,.05,.6),"R":k.foot_path(t+.5,.30,.05,.6)}; sw_,el=22*c,-18
    else:
        hips[1]-=.05-.04*(1-np.cos(2*TAU*(t-.15)))/2
        loc["spine"]=qm(qa(Y,6*c),qa(X,9)); loc["chest"]=qm(qa(Y,4*c),qa(X,5)); loc["neck"]=qa(X,-5); loc["head"]=qm(qa(Y,-10*c),qa(X,-6))
        feet={"L":k.foot_path(t,.34,.13,.42),"R":k.foot_path(t+.5,.34,.13,.42)}; sw_,el=40*c,-75
    for a,x in (("L",1),("R",-1)):
        z,y,air=feet[a]; target=V3(x*.07,R["foot_L"][1]+y,z)
        pitch=(22 if clip=="run" else 10)*air*np.cos(np.pi*((t+(0 if a=="L" else .5))%1))
        target[1]+=max(0,.11*np.sin(np.radians(abs(pitch)))-y*.5)
        k.ik(loc,hips,"thigh_"+a,"shin_"+a,"foot_"+a,target,V3(0,0,1))
        wq,_=k.world(loc,hips); loc["foot_"+a]=qm(qi(wq["shin_"+a]),qa(X,pitch))
        loc["upperarm_"+a]=qm(qa(Z,x*8),qa(X,x*sw_)); loc["forearm_"+a]=qa(X,el)
    return loc,hips
k.pose=pose; k.CLIPS={"idle":3.2,"walk":0.95,"run":0.6}
# --- tekstur ---
png0,atlas=k.textures(); A=Image.fromarray(atlas)
def pakai(n,im): A.paste(im,(k.T[n][0]*256,k.T[n][1]*256))
pakai("lurik",k.tile((242,190,76),3)[0])
im,d=k.tile((238,128,150),3)
for y in range(0,257,40):
    for x in range((y//40%2)*20,280,40): d.ellipse((x-7,y-7,x+7,y+7),fill=(255,240,232))
pakai("batik",im)
for n,c in [("celana",(70,96,160)),("leather",(196,52,62)),("wood",(222,60,90)),("hair",(40,28,24)),("lip",(190,100,96))]: pakai(n,k.tile(c,3)[0])
buf=io.BytesIO(); A.save(buf,"PNG",optimize=True); png=buf.getvalue()
# --- ekspor, lalu pecah jadi satu mesh per bagian ---
OUT="/mnt/user-data/outputs/anak_perempuan.glb"
k.export(OUT,png,k.bake())
g=open(OUT,'rb').read(); n=struct.unpack('<I',g[12:16])[0]; j=json.loads(g[20:20+n]); bin_=g[20+n:]
prim=j["meshes"][0]["primitives"][0]; iv=j["accessors"][prim["indices"]]["bufferView"]
J=len(k.NAMES); j["nodes"]=j["nodes"][:J]; j["meshes"]=[]
for i,(nama,a,b) in enumerate(GRUP):
    j["accessors"].append({"bufferView":iv,"byteOffset":a*6,"componentType":5123,"count":(b-a)*3,"type":"SCALAR"})
    j["meshes"].append({"name":nama,"primitives":[{**prim,"indices":len(j["accessors"])-1}]})
    j["nodes"].append({"name":nama,"mesh":i,"skin":0})
j["scenes"][0]["nodes"]=[0]+list(range(J,J+len(GRUP)))
js=json.dumps(j,separators=(",",":")).encode(); js+=b" "*(-len(js)%4)
open(OUT,'wb').write(struct.pack("<III",0x46546C67,2,20+len(js)+len(bin_))+struct.pack("<II",len(js),0x4E4F534A)+js+bin_)
print("total tris",len(k.F),"verts",len(k.P),[(n,b-a) for n,a,b in GRUP],k.P[:,1].max())
