"""Ibu-ibu modular -> ibu_jawa.glb. Butuh buat_kakek.py di folder yang sama."""
import io, json, struct
import numpy as np
from PIL import Image
import buat_kakek as k
from buat_kakek import V3, qa, qm, qi, X, Y, Z, loft, ball, grid, mix, unit, TAU
for L in (k.P,): pass
# --- rig (tanpa tongkat, bahu lebih lebar) ---
k.NAMES.remove("cane"); k.ID={n:i for i,n in enumerate(k.NAMES)}; del k.PAR["cane"]; del k.REST["cane"]
R=k.REST
R.update(hips=V3(0,.84,0),spine=V3(0,.95,0),chest=V3(0,1.12,0),neck=V3(0,1.33,0),head=V3(0,1.40,.005))
for s,x in (("L",1),("R",-1)):
    for n,p in (("upperarm",(.182,1.275,0)),("forearm",(.228,1.03,-.005)),("hand",(.252,.80,.012)),("thigh",(.092,.84,0)),("shin",(.094,.46,.008)),("foot",(.098,.075,0))):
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
    return mix("hips","spine",(p[1]-.90)/.10) if p[1]<1.0 else mix("spine","chest",(p[1]-1.06)/.14)
H=lambda p:"head"
def L(sec,tex,w,n=20,caps=(False,False),**kw): loft([((0,y,z),rx,rz) for y,rx,rz,z in sec],tex,w,n=n,caps=caps,**kw)
def sw(p):
    if p[1]>.92: return torso_w(p)
    side=float(np.clip(.5+p[0]/.15,0,1)); d=float(np.clip((.92-p[1])/.2,0,1)); b=float(np.clip((.54-p[1])/.18,0,1))
    w={"hips":1-d}
    for s,f in (("L",side),("R",1-side)): w["thigh_"+s]=d*f*(1-b); w["shin_"+s]=d*f*b
    return w
def arm_w(s):
    sh,el=R["upperarm_"+s],R["forearm_"+s]
    return lambda p: mix("upperarm_"+s,"chest",(p[1]-(sh[1]-.06))/.11) if p[1]>sh[1]-.06 else mix("upperarm_"+s,"forearm_"+s,(el[1]+.05-p[1])/.10)
def leg_w(s): return lambda p: mix("thigh_"+s,"shin_"+s,(R["shin_"+s][1]+.06-p[1])/.12)
# --- badan ---
L([(1.30,.052,.050,0),(1.42,.049,.049,.008)],"skin",lambda p:mix("neck","head",(p[1]-1.36)/.05),n=12)
L([(1.392,.036,.032,.032),(1.410,.072,.068,.020),(1.440,.088,.087,.012),(1.478,.090,.093,.008),(1.515,.087,.093,.004),
   (1.550,.081,.087,0),(1.580,.060,.068,-.004),(1.594,.022,.028,-.006)],"skin","head",caps=(False,True))
loft([((0,1.458,.103),.017,.013),((0,1.478,.101),.011,.010),((0,1.512,.092),.006,.005)],"skin","head",n=8)
for x in (-1,1):
    ball((x*.088,1.478,0),(.012,.027,.018),"skin","head",n=8,m=5); ball((x*.089,1.452,.006),(.008,.010,.008),"gold","head",n=6,m=4)
    ball((x*.032,1.495,.094),(.013,.006,.006),"white","head",n=8,m=4); ball((x*.032,1.495,.0995),(.0055,.0055,.003),"dark","head",n=6,m=4)
    pita([(x*.014,1.510,.101),(x*.034,1.517,.101),(x*.056,1.509,.089)],.0025,"dark","head")
    pita([(x*.018,1.484,.098),(x*.036,1.481,.098),(x*.052,1.487,.090)],.0012,"lip","head")
    pita([(x*.022,1.462,.103),(x*.038,1.440,.100),(x*.042,1.422,.090)],.0014,"lip","head")
ball((0,1.430,.097),(.025,.009,.009),"lip","head",n=10,m=5)
for s,x in (("L",1),("R",-1)):
    sh,el,wr=R["upperarm_"+s],R["forearm_"+s],R["hand_"+s]
    loft([(wr,.028,.028),(el*.4+wr*.6,.038,.038),(el,.040,.040),(sh*.5+el*.5,.047,.047),(sh+V3(0,-.04,0),.046,.046)],"skin",arm_w(s),n=10,along=True)
    loft([(wr+V3(0,-.095,.012),.016,.025),(wr+V3(0,-.062,.018),.021,.036),(wr+V3(0,-.024,.004),.021,.032),(wr+V3(0,.014,0),.023,.025)],"skin","hand_"+s,n=10)
    loft([(wr+V3(-x*.008,-.066,.052),.008,.008),(wr+V3(-x*.004,-.024,.028),.012,.012)],"skin","hand_"+s,n=6,along=True)
    h,kn,an=R["thigh_"+s],R["shin_"+s],R["foot_"+s]
    loft([(an+V3(0,-.01,0),.032,.034),(an+V3(0,.07,0),.034,.037),(kn*.4+an*.6,.050,.054),(kn,.050,.052),(h*.5+kn*.5,.066,.068)],"skin",leg_w(s),n=10,along=True)
def kaki_iris(x,sec,tex,w,n=12):
    rows=[[V3(x-r*np.sin(t),y+hh*np.cos(t),z) for t in np.linspace(0,TAU,n+1)] for z,y,r,hh in sec]
    grid([[V3(x,sec[0][1],sec[0][0])]*(n+1)]+rows+[[V3(x,sec[-1][1],sec[-1][0])]*(n+1)],tex,w)
for s in "LR": kaki_iris(R["foot_"+s][0],[(-.062,.044,.030,.028),(-.03,.052,.036,.038),(.03,.043,.040,.028),(.095,.033,.044,.018),(.135,.028,.030,.012)],"skin","foot_"+s)
grup("badan")
# --- sepatu ---
def alas(s,t=.010): kaki_iris(R["foot_"+s][0],[(-.076,t,.034,t),(-.04,t,.048,t),(.07,t,.053,t),(.135,t,.044,t),(.160,t,.022,t)],"leather","foot_"+s)
for s in "LR":
    alas(s); x=R["foot_"+s][0]
    for d in (-1,1): loft([((x+d*.040,.022,.045),.006,.006),((x+d*.022,.058,.065),.006,.006),((x,.052,.108),.005,.005)],"leather","foot_"+s,n=6,along=True)
grup("sepatu_jepit")
for s in "LR":
    alas(s); kaki_iris(R["foot_"+s][0],[(-.072,.040,.036,.034),(-.04,.044,.046,.028),(.03,.044,.049,.031),(.095,.035,.052,.026),(.15,.028,.034,.018)],"leather","foot_"+s)
grup("sepatu_flat")
for s in "LR":
    alas(s,.007); x=R["foot_"+s][0]
    kaki_iris(x,[(.045,.044,.050,.028),(.105,.035,.054,.028),(.150,.026,.034,.018)],"leather","foot_"+s)
    kaki_iris(x,[(-.080,.024,.032,.024),(-.035,.022,.036,.022)],"leather","foot_"+s)
    ball((x,.064,.085),(.010,.006,.010),"gold","foot_"+s,n=6,m=3)
grup("sepatu_selop")
# --- rambut ---
def tutup(): 
    L([(1.532,.087,.096,-.004),(1.562,.083,.091,-.006),(1.592,.063,.072,-.008),(1.606,.028,.034,-.008)],"hair","head",caps=(False,True))
    ball((0,1.492,-.040),(.089,.072,.062),"hair","head",n=16,m=8)
tutup(); ball((0,1.440,-.100),(.066,.054,.050),"hair","head",n=14,m=8); loft([((-.082,1.455,-.122),.004,.004),((.082,1.455,-.122),.004,.004)],"gold","head",n=6,along=True); grup("rambut_sanggul")
tutup()
for x in (-1,1):
    for y,z in [(1.49,-.012),(1.455,-.030),(1.43,-.055)]: ball((x*.082,y,z),(.032,.032,.034),"hair","head",n=8,m=5)
for px in (-.04,.04): ball((px,1.42,-.078),(.040,.034,.032),"hair","head",n=8,m=5)
grup("rambut_keriting")
tutup(); ball((0,1.515,-.108),(.030,.028,.026),"trim","head",n=8,m=5)
loft([((0,1.33,-.150),.008,.008),((0,1.41,-.160),.036,.030),((0,1.50,-.125),.022,.020)],"hair","head",n=10,along=True); grup("rambut_kuncir")
# --- hijab ---
def kerudung():   # selubung kepala dengan bukaan wajah
    rows=[]
    for y,rx,rz,z,buka in [(1.350,.082,.082,.018,0),(1.385,.078,.088,.022,0),(1.410,.092,.096,.018,34),(1.440,.102,.106,.008,54),(1.480,.104,.111,.004,60),
        (1.515,.101,.111,.002,56),(1.535,.099,.109,0,42),(1.548,.097,.107,-.002,0),(1.585,.078,.089,-.006,0),(1.608,.042,.050,-.008,0),(1.614,.002,.002,-.008,0)]:
        rows.append([V3(rx*np.sin(t),y,z+rz*np.cos(t)) for t in np.linspace(np.radians(buka),TAU-np.radians(buka),25)])
    grid(rows,"blangkon",lambda p: mix("neck","head",(p[1]-1.37)/.05))
def juntai(sec): L(sec+[(1.355,.084,.084,.017)],"blangkon",lambda p: mix("chest","neck",(p[1]-1.28)/.09),n=24)
kerudung(); juntai([(1.12,.185,.152,.012),(1.21,.222,.142,.006),(1.28,.192,.115,0)]); grup("hijab_bergo")
kerudung(); juntai([(1.23,.172,.128,.008),(1.29,.160,.108,.004)])
pita([(0,1.25,.142),(0,1.19,.150),(0,1.13,.150)],.030,"blangkon",torso_w); ball((0,1.325,.108),(.014,.014,.008),"gold","chest",n=8,m=4); grup("hijab_segiempat")
kerudung(); juntai([(.86,.275,.195,.008),(1.02,.270,.182,.012),(1.18,.250,.160,.008),(1.28,.198,.120,0)]); grup("hijab_panjang")
# --- baju ---
BADAN=[(.93,.166,.126,.010),(1.00,.158,.125,.018),(1.08,.156,.124,.018),(1.16,.170,.132,.020),(1.23,.180,.118,.006),(1.29,.182,.100,-.005),(1.33,.140,.082,-.005),(1.355,.062,.060,0)]
def lengan(tex,panjang):
    for s,x in (("L",1),("R",-1)):
        sh,el,wr=R["upperarm_"+s],R["forearm_"+s],R["hand_"+s]
        sec=[(sh*.35+el*.65,.056,.056),(sh*.6+el*.4,.058,.058),(sh+V3(-x*.004,-.035,0),.066,.064),(sh+V3(-x*.032,.028,0),.034,.040)]
        if panjang: sec=[(wr+V3(0,.012,0),.035,.035),(el*.4+wr*.6,.044,.044),(el,.050,.050)]+sec[1:]
        loft(sec,tex,arm_w(s),n=12,caps=(False,True),along=True)
L([(.15,.188,.146,.005),(.34,.182,.142,.005),(.50,.180,.144,.004),(.66,.188,.148,0),(.82,.194,.150,0)]+BADAN,"batik",sw,n=28); lengan("batik",False)
loft([((0,1.344,0),.075,.068),((0,1.356,0),.064,.062)],"trim","chest",n=14,caps=(False,False)); grup("baju_daster")
L([(.73,.198,.156,.004),(.83,.192,.150,.004)]+BADAN,"lurik",sw,n=28); lengan("lurik",True)
for y,z in [(1.28,.104),(1.21,.130),(1.14,.150),(1.07,.144),(1.00,.144)]: ball((0,y,z),(.008,.008,.006),"gold",torso_w,n=6,m=3)
grup("baju_tunik")
L([(.79,.194,.152,.002),(.86,.186,.144,.004)]+BADAN,"lurik",sw,n=28); lengan("lurik",True)
for x in (-1,1): pita([(x*.006,.80,.158),(x*.008,1.00,.146),(x*.012,1.16,.156),(x*.034,1.27,.114),(x*.052,1.355,.058)],.009,"gold",torso_w)
for y,z in [(1.17,.160),(1.08,.150)]: ball((0,y,z),(.013,.013,.008),"gold",torso_w,n=8,m=4)
grup("baju_kebaya")
# --- bawahan ---
def pinggul(): L([(.74,.130,.095,0),(.81,.180,.135,0),(.92,.162,.122,.010),(.96,.150,.118,.014)],"celana",lambda p: mix("thigh_L" if p[0]>0 else "thigh_R","hips",(p[1]-.74)/.12),n=24,caps=(True,False))
def kaki(bawah):
    for s,x in (("L",1),("R",-1)):
        h,kn,an=R["thigh_"+s],R["shin_"+s],R["foot_"+s]
        loft([(an+V3(0,.02,0),bawah,bawah),(kn*.4+an*.6,(bawah+.07)/2,(bawah+.07)/2),(kn,.070,.074),(h*.5+kn*.5,.080,.084),(h+V3(0,-.03,0),.090,.100)],"celana",leg_w(s),n=14,caps=(False,False),along=True)
pinggul(); kaki(.048); grup("celana_panjang")
pinggul(); kaki(.086); grup("celana_kulot")
L([(.14,.160,.122,.005),(.30,.160,.122,.005),(.50,.168,.134,.004),(.68,.182,.142,0),(.82,.188,.144,0),(.96,.150,.118,.014)],"sarung",sw,n=28); grup("celana_rok")
# --- aksesori ---
for x in (-1,1):
    o=[(x*.010+0,1.508),(x*.056,1.508),(x*.054,1.480),(x*.014,1.480),(x*.010,1.508)]
    for (x1,y1),(x2,y2) in zip(o,o[1:]): loft([((x1,y1,.111),.0025,.0025),((x2,y2,.111),.0025,.0025)],"dark","head",n=4,along=True)
    loft([((x*.056,1.502,.111),.0025,.0025),((x*.096,1.498,.050),.0025,.0025),((x*.097,1.485,-.002),.0025,.0025)],"dark","head",n=4,along=True)
loft([((-.010,1.502,.112),.002,.002),((.010,1.502,.112),.002,.002)],"dark","head",n=4,along=True); grup("aks_kacamata")
hx,hy,hz=R["hand_L"]
loft([((.305,hy-.29,.01),.052,.105),((.305,hy-.17,.01),.050,.100),((.300,hy-.13,.01),.026,.082)],"wood","hand_L",n=14)
for d in (-.022,.022): loft([((.298,hy-.135,.01-.045),.006,.006),((hx+.006,hy-.035,.01+d),.006,.006),((.298,hy-.135,.01+.055),.006,.006)],"wood","hand_L",n=6,along=True)
grup("aks_tas")
for s in "LR":
    wr=R["hand_"+s]
    for dy in (.022,.040): loft([(wr+V3(0,dy,0),.033,.033),(wr+V3(0,dy+.008,0),.033,.033)],"gold","forearm_"+s,n=12,caps=(False,False),along=True)
grup("aks_gelang")
pita([(-.052,1.352,.052),(-.040,1.30,.105),(0,1.255,.136),(.040,1.30,.105),(.052,1.352,.052)],.005,"gold","chest"); ball((0,1.243,.142),(.014,.017,.007),"gold","chest",n=8,m=4); grup("aks_kalung")
for px,py in [(-.045,1.598),(0,1.612),(.045,1.598)]: loft([((px,py,-.035),.020,.020),((px,py+.004,.050),.020,.020)],"white","head",n=10,along=True)
grup("aks_rol")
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
        feet={"L":k.foot_path(t,.38,.06,.62),"R":k.foot_path(t+.5,.38,.06,.62)}; sw_,el=22*c,-18
    else:
        hips[1]-=.05-.04*(1-np.cos(2*TAU*(t-.15)))/2
        loc["spine"]=qm(qa(Y,6*c),qa(X,9)); loc["chest"]=qm(qa(Y,4*c),qa(X,5)); loc["neck"]=qa(X,-5); loc["head"]=qm(qa(Y,-10*c),qa(X,-6))
        feet={"L":k.foot_path(t,.42,.14,.44),"R":k.foot_path(t+.5,.42,.14,.44)}; sw_,el=40*c,-75
    for a,x in (("L",1),("R",-1)):
        z,y,air=feet[a]; target=V3(x*.095,R["foot_L"][1]+y,z)
        pitch=(22 if clip=="run" else 10)*air*np.cos(np.pi*((t+(0 if a=="L" else .5))%1))
        target[1]+=max(0,.17*np.sin(np.radians(abs(pitch)))-y*.5)
        k.ik(loc,hips,"thigh_"+a,"shin_"+a,"foot_"+a,target,V3(0,0,1))
        wq,_=k.world(loc,hips); loc["foot_"+a]=qm(qi(wq["shin_"+a]),qa(X,pitch))
        loc["upperarm_"+a]=qm(qa(Z,x*9),qa(X,x*sw_)); loc["forearm_"+a]=qa(X,el)
    return loc,hips
k.pose=pose; k.CLIPS={"idle":3.2,"walk":1.15,"run":0.72}
# --- tekstur ---
png0,atlas=k.textures(); A=Image.fromarray(atlas)
def pakai(n,im): A.paste(im,(k.T[n][0]*256,k.T[n][1]*256))
def bunga(dasar,kelopak,inti,j=48):
    im,d=k.tile(dasar,3)
    for y in range(0,257,j):
        for x in range((y//j%2)*j//2,280,j):
            for dx,dy in ((8,0),(-8,0),(0,8),(0,-8)): d.ellipse((x+dx-6,y+dy-6,x+dx+6,y+dy+6),fill=kelopak)
            d.ellipse((x-4,y-4,x+4,y+4),fill=inti); d.line([(x+14,y+18),(x+24,y+24)],fill=(70,120,80),width=5)
    return im
pakai("batik",bunga((126,60,104),(240,196,208),(240,204,90)))
pakai("lurik",bunga((178,80,88),(206,120,124),(236,200,150),32))
im,d=k.tile((92,58,40),4)
for x in range(-256,512,36): d.line([(x,0),(x+256,256)],fill=(196,156,100),width=11); d.line([(x+16,0),(x+272,256)],fill=(40,24,16),width=4)
pakai("sarung",im)
for n,c in [("celana",(52,54,72)),("blangkon",(74,128,112)),("leather",(112,62,44)),("wood",(140,40,48)),("hair",(44,34,30)),("lip",(160,62,64))]:
    pakai(n,k.tile(c,3)[0])
buf=io.BytesIO(); A.save(buf,"PNG",optimize=True); png=buf.getvalue()
# --- ekspor, lalu pecah jadi satu mesh per bagian ---
OUT="/mnt/user-data/outputs/ibu_jawa.glb"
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
