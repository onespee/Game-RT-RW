"""Bapak-bapak modular -> bapak_jawa.glb. Butuh buat_kakek.py di folder yang sama."""
import io, json, struct
import numpy as np
from PIL import Image
import buat_kakek as k
from buat_kakek import V3, qa, qm, qi, X, Y, Z, loft, ball, grid, mix, unit, TAU
for L in (k.P,): pass
# --- rig (tanpa tongkat, bahu lebih lebar) ---
k.NAMES.remove("cane"); k.ID={n:i for i,n in enumerate(k.NAMES)}; del k.PAR["cane"]; del k.REST["cane"]
R=k.REST
R.update(hips=V3(0,.90,0),spine=V3(0,1.01,0),chest=V3(0,1.20,0),neck=V3(0,1.42,0),head=V3(0,1.49,.005))
for s,x in (("L",1),("R",-1)):
    for n,p in (("upperarm",(.205,1.36,0)),("forearm",(.243,1.10,-.005)),("hand",(.262,.85,.012)),("thigh",(.09,.90,0)),("shin",(.095,.49,.008)),("foot",(.10,.08,0))):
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
    return mix("hips","spine",(p[1]-.96)/.10) if p[1]<1.06 else mix("spine","chest",(p[1]-1.13)/.14)
H=lambda p:"head"
# --- tubuh tetap: kepala, wajah, lengan, kaki, sepatu ---
loft([((0,1.39,0),.056,.054),((0,1.50,.008),.054,.054)],"skin",lambda p:mix("neck","head",(p[1]-1.45)/.05),n=12,caps=(False,False))
loft([((0,1.472,.032),.040,.036),((0,1.490,.020),.076,.070),((0,1.518,.012),.090,.088),((0,1.555,.008),.092,.094),
      ((0,1.592,.004),.090,.095),((0,1.628,0),.084,.090),((0,1.660,-.004),.062,.070),((0,1.674,-.006),.025,.030)],"skin","head",n=20)
loft([((0,1.537,.105),.022,.015),((0,1.560,.103),.013,.012),((0,1.593,.092),.008,.006)],"skin","head",n=8)
for x in (-1,1):
    ball((x*.092,1.558,0),(.013,.030,.020),"skin","head",n=8,m=5)
    ball((x*.033,1.576,.093),(.013,.006,.006),"white","head",n=8,m=4)
    ball((x*.033,1.575,.0985),(.0052,.0052,.003),"dark","head",n=6,m=4)
    pita([(x*.014,1.590,.1005),(x*.036,1.596,.100),(x*.058,1.589,.088)],.0055,"hair","head")          # alis
    pita([(x*.018,1.564,.0975),(x*.036,1.561,.0975),(x*.052,1.566,.090)],.0016,"lip","head")          # kantung mata
    pita([(x*.022,1.540,.103),(x*.038,1.518,.100),(x*.043,1.499,.090)],.0018,"lip","head")            # garis senyum
for y in (1.616,1.628): pita([(-.035,y,.0955),(0,y+.002,.0975),(.035,y,.0955)],.0012,"lip","head")   # kerut dahi
ball((0,1.507,.096),(.025,.007,.008),"lip","head",n=8,m=4)
for s,x in (("L",1),("R",-1)):
    sh,el,wr=R["upperarm_"+s],R["forearm_"+s],R["hand_"+s]
    def arm_w(p,s=s,sh=sh,el=el):
        if p[1]>sh[1]-.06: return mix("upperarm_"+s,"chest",(p[1]-(sh[1]-.06))/.11)
        return mix("upperarm_"+s,"forearm_"+s,(el[1]+.05-p[1])/.10)
    loft([(wr,.031,.031),(el*.4+wr*.6,.040,.040),(el,.041,.041),(sh*.5+el*.5,.046,.046),(sh+V3(0,-.04,0),.046,.046)],"skin",arm_w,n=10,along=True)
    hd="hand_"+s
    loft([(wr+V3(0,-.105,.012),.019,.028),(wr+V3(0,-.068,.018),.024,.042),(wr+V3(0,-.026,.004),.024,.037),(wr+V3(0,.014,0),.025,.028)],"skin",hd,n=10)
    loft([(wr+V3(-x*.008,-.072,.060),.009,.009),(wr+V3(-x*.004,-.025,.030),.013,.013)],"skin",hd,n=6,along=True)
    h,kn,a=R["thigh_"+s],R["shin_"+s],R["foot_"+s]
    leg_w=lambda p,s=s,kn=kn: mix("thigh_"+s,"shin_"+s,(kn[1]+.06-p[1])/.12)
    loft([(a+V3(0,-.01,0),.036,.038),(a+V3(0,.09,0),.039,.042),(kn*.4+a*.6,.052,.056),(kn,.052,.054),(h*.5+kn*.5,.064,.066)],"skin",leg_w,n=10,along=True)
    rows=[]
    for z,y,w,hh in [(-.085,.045,.020,.030),(-.065,.050,.046,.048),(-.01,.052,.054,.050),(.06,.040,.056,.036),(.12,.033,.052,.030),(.165,.028,.028,.022)]:
        rows.append([V3(a[0]-w*np.sin(t),max(y+hh*np.cos(t),0),z) for t in np.linspace(0,TAU,13)])
    rows=[[V3(a[0],.045,-.085)]*13]+rows+[[V3(a[0],.028,.165)]*13]
    grid(rows,"leather","foot_"+s)
grup("badan")
# --- kumis ---
for x in (-1,1):
    loft([((x*.058,1.505,.088),.004,.004),((x*.030,1.516,.104),.012,.010),((x*.002,1.522,.108),.013,.011)],"hair","head",n=8,along=True)
grup("kumis")
# --- rambut: samping (selalu tampil) + atas (disembunyikan saat pakai topi/peci) ---
def samping():
    for x in (-1,1): ball((x*.078,1.575,-.028),(.022,.052,.050),"hair","head",n=10,m=6)
    ball((0,1.565,-.045),(.085,.068,.060),"hair","head",n=16,m=8)
def atas(sec): loft([((0,y,z),rx,rz) for y,z,rx,rz in sec],"hair","head",n=20,caps=(False,True))
samping(); grup("rambut_pendek")
atas([(1.628,-.003,.089,.097),(1.660,-.008,.074,.084),(1.686,-.010,.035,.042)]); grup("rambut_pendek_atas")
samping(); ball((0,1.535,-.062),(.072,.050,.042),"hair","head",n=12,m=6); grup("rambut_belah")
atas([(1.626,-.002,.096,.103),(1.668,.000,.088,.097),(1.697,-.006,.052,.062)])
pita([(.035,1.655,.090),(.036,1.690,.052),(.032,1.700,-.005)],.0025,"skin","head"); grup("rambut_belah_atas")
samping(); grup("rambut_botak")
# --- tutup kepala ---
atas2=lambda sec,tex: loft([((0,y,z),rx,rz) for y,z,rx,rz in sec],tex,"head",n=20,caps=(False,True))
atas2([(1.615,-.004,.100,.108),(1.665,-.006,.096,.103),(1.700,-.012,.070,.078),(1.715,-.015,.025,.030)],"blangkon")
loft([((0,1.622,.125),.070,.062),((0,1.630,.125),.068,.060)],"blangkon","head",n=16)            # lidah topi
ball((0,1.717,-.015),(.009,.006,.009),"blangkon","head",n=8,m=4)
grup("topi")
atas2([(1.615,-.002,.098,.106),(1.660,-.004,.096,.108),(1.712,-.006,.084,.104),(1.718,-.006,.060,.085)],"wood")
grup("peci")
# --- baju ---
def badan_baju(tex):
    loft([((0,y,z),rx,rz) for y,rx,rz,z in [(.915,.176,.135,.012),(.99,.172,.140,.022),(1.07,.174,.150,.028),(1.15,.176,.140,.018),
        (1.25,.192,.128,.002),(1.33,.205,.115,-.005),(1.39,.178,.096,-.006),(1.425,.082,.072,0),(1.44,.064,.062,0)]],tex,torso_w,n=24,caps=(False,False))
def lengan(tex,panjang):
    for s,x in (("L",1),("R",-1)):
        sh,el,wr=R["upperarm_"+s],R["forearm_"+s],R["hand_"+s]
        def w(p,s=s,sh=sh,el=el):
            if p[1]>sh[1]-.06: return mix("upperarm_"+s,"chest",(p[1]-(sh[1]-.06))/.11)
            return mix("upperarm_"+s,"forearm_"+s,(el[1]+.05-p[1])/.10)
        sec=[(sh*.25+el*.75+V3(0,.015,0),.054,.054),(sh*.55+el*.45,.060,.060),(sh+V3(-x*.004,-.035,0),.070,.068),(sh+V3(-x*.035,.028,0),.036,.042)]
        if panjang: sec=[(wr+V3(0,.012,0),.038,.038),(el*.4+wr*.6,.046,.046),(el,.052,.052)]+sec[1:]
        loft(sec,tex,w,n=12,caps=(False,True),along=True)
def depan(tex):   # titik di permukaan depan baju
    return [(0,y,z) for y,z in [(.93,.150),(.99,.165),(1.07,.181),(1.15,.161),(1.25,.133),(1.33,.113),(1.39,.093)]]
def kerah():
    for x in (-1,1): pita([(x*.052,1.445,.045),(x*.045,1.415,.085),(x*.020,1.380,.103)],.017,"white","chest")
def kancing():
    for y,z in [(1.33,.114),(1.25,.134),(1.17,.157),(1.09,.180),(1.01,.171)]: ball((0,y,z),(.007,.007,.006),"white",torso_w,n=6,m=3)
badan_baju("lurik"); lengan("lurik",False); pita(depan("lurik"),.012,"lurik",torso_w); kerah(); kancing()
loft([((.085,1.24,.112),.032,.004),((.085,1.30,.102),.034,.004)],"lurik","chest",n=8); grup("baju_kemeja")
badan_baju("batik"); lengan("batik",True); kerah(); kancing(); grup("baju_batik")
badan_baju("lurik"); lengan("lurik",False); loft([((0,1.432,0),.067,.066),((0,1.448,0),.063,.062)],"trim","chest",n=14,caps=(False,False)); grup("baju_kaos")
# --- bawahan ---
def pinggul(tex):
    loft([((0,.80,0),.120,.085),((0,.86,0),.172,.122),((0,.95,.012),.171,.132),((0,.99,.018),.166,.132)],tex,
         lambda p: mix("thigh_L" if p[0]>0 else "thigh_R","hips",(p[1]-.80)/.12),n=24,caps=(True,False))
    loft([((0,.955,.013),.170,.130),((0,.992,.018),.168,.132)],"leather","hips",n=24,caps=(False,False))
def kaki(tex,pendek):
    for s,x in (("L",1),("R",-1)):
        h,kn,a=R["thigh_"+s],R["shin_"+s],R["foot_"+s]
        sec=[(kn+V3(0,.015,0),.066,.068),(h*.5+kn*.5,.076,.078),(h+V3(0,-.03,0),.088,.094)]
        if not pendek: sec=[(a+V3(0,.015,0),.052,.056),(kn*.4+a*.6,.060,.064),(kn,.063,.067)]+sec[1:]
        loft(sec,tex,lambda p,s=s,kn=kn: mix("thigh_"+s,"shin_"+s,(kn[1]+.06-p[1])/.12),n=14,caps=(False,False),along=True)
pinggul("celana"); kaki("celana",False); grup("celana_panjang")
pinggul("celana"); kaki("celana",True); grup("celana_pendek")
def sw(p):
    side=float(np.clip(.5+p[0]/.14,0,1)); d=float(np.clip((.96-p[1])/.2,0,1)); b=float(np.clip((.58-p[1])/.18,0,1))
    w={"hips":1-d}
    for s,f in (("L",side),("R",1-side)): w["thigh_"+s]=d*f*(1-b); w["shin_"+s]=d*f*b
    return w
loft([((0,y,z),rx,rz) for y,rx,rz,z in [(.13,.170,.130,.005),(.28,.168,.130,.005),(.42,.170,.132,.005),(.52,.170,.135,.004),
     (.64,.174,.136,0),(.76,.178,.136,0),(.88,.176,.134,.006),(.95,.168,.130,.014),(.995,.164,.130,.018)]],"sarung",sw,n=28,caps=(False,False))
grup("celana_sarung")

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
        feet={"L":k.foot_path(t,.52,.08,.6),"R":k.foot_path(t+.5,.52,.08,.6)}; sw_,el=22*c,-18
    else:
        hips[1]-=.05-.04*(1-np.cos(2*TAU*(t-.15)))/2
        loc["spine"]=qm(qa(Y,6*c),qa(X,9)); loc["chest"]=qm(qa(Y,4*c),qa(X,5)); loc["neck"]=qa(X,-5); loc["head"]=qm(qa(Y,-10*c),qa(X,-6))
        feet={"L":k.foot_path(t,.56,.18,.42),"R":k.foot_path(t+.5,.56,.18,.42)}; sw_,el=40*c,-75
    for a,x in (("L",1),("R",-1)):
        z,y,air=feet[a]; target=V3(x*.10,R["foot_L"][1]+y,z)
        pitch=(22 if clip=="run" else 10)*air*np.cos(np.pi*((t+(0 if a=="L" else .5))%1))
        target[1]+=max(0,.17*np.sin(np.radians(abs(pitch)))-y*.5)
        k.ik(loc,hips,"thigh_"+a,"shin_"+a,"foot_"+a,target,V3(0,0,1))
        wq,_=k.world(loc,hips); loc["foot_"+a]=qm(qi(wq["shin_"+a]),qa(X,pitch))
        loc["upperarm_"+a]=qm(qa(Z,x*5),qa(X,x*sw_)); loc["forearm_"+a]=qa(X,el)
    return loc,hips
k.pose=pose; k.CLIPS={"idle":3.2,"walk":1.15,"run":0.72}
# --- tekstur ---
png0,atlas=k.textures(); A=Image.fromarray(atlas)
def pakai(n,im): A.paste(im,(k.T[n][0]*256,k.T[n][1]*256))
pakai("lurik",k.tile((74,110,150),3)[0])
im,d=k.tile((96,52,34),4)
for y in range(0,257,44):
    for x in range(0,257,44):
        d.polygon([(x,y-19),(x+19,y),(x,y+19),(x-19,y)],outline=(214,170,100),width=3); d.ellipse((x-6,y-6,x+6,y+6),fill=(232,204,150))
        d.ellipse((x+17,y+17,x+27,y+27),fill=(40,24,16))
pakai("batik",im)
pakai("celana",k.tile((62,62,68),5)[0])
im,d=k.tile((52,92,70),3)
for x in range(0,256,32): d.line([(x,0),(x,255)],fill=(206,196,150),width=4); d.line([(0,x),(255,x)],fill=(24,48,36),width=4)
pakai("sarung",im)
pakai("blangkon",k.tile((38,52,84),4)[0]); pakai("wood",k.tile((27,25,27),3)[0]); pakai("hair",k.tile((62,58,56),16)[0])
buf=io.BytesIO(); A.save(buf,"PNG",optimize=True); png=buf.getvalue()
# --- ekspor, lalu pecah jadi satu mesh per bagian ---
OUT="/mnt/user-data/outputs/bapak_jawa.glb"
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
