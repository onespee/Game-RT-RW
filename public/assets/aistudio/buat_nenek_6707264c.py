"""Generator karakter nenek Jawa -> .glb (butuh: numpy, pillow).  python buat_kakek.py [keluaran.glb]"""
import io, json, struct, sys
import numpy as np
from PIL import Image, ImageDraw

rng = np.random.default_rng(7)
TAU = 2*np.pi
V3 = lambda *a: np.array(a, float)
unit = lambda v: v/(np.linalg.norm(v)+1e-12)

# ---------------- TEKSTUR (atlas 1024, petak 256) ----------------
T = {n:(i%4, i//4) for i,n in enumerate("skin lurik sarung blangkon hair wood leather gold dark lip white trim".split())}
def tile(base, noise=5):
    a = np.clip(np.array(base)+rng.normal(0,noise,(256,256,1)),0,255).astype(np.uint8)
    im = Image.fromarray(np.broadcast_to(a,(256,256,3)).copy()); return im, ImageDraw.Draw(im)
def textures():
    atlas = Image.new("RGB",(1024,1024),(128,128,128))
    def put(n, im): atlas.paste(im,(T[n][0]*256,T[n][1]*256))
    put("skin", tile((176,122,87),3)[0])
    im,d = tile((44,104,92),4)
    for y in range(16,256,32):
        for x in range(16+(y//32%2)*16,256,32):
            for dx,dy in ((5,0),(-5,0),(0,5),(0,-5)): d.ellipse((x+dx-3,y+dy-3,x+dx+3,y+dy+3),fill=(132,180,160))
            d.ellipse((x-2,y-2,x+2,y+2),fill=(232,200,120))
    put("lurik",im)
    im,d = tile((74,44,26),4)
    for x in range(-256,512,40):
        d.line([(x,0),(x+256,256)],fill=(190,148,92),width=14)
        for t in range(0,256,22): d.ellipse((x+t-5,t-5,x+t+5,t+5),fill=(44,26,16))
        d.line([(x+20,0),(x+276,256)],fill=(228,206,160),width=3)
    for x in range(104,154,10): d.rectangle([x,0,x+4,255],fill=(52,30,18))
    d.rectangle([0,240,255,255],fill=(44,26,16))
    put("sarung",im)
    im,d = tile((150,52,40),4)
    for x in range(10,256,42):
        d.line([(x,0),(x,255)],fill=(226,180,96),width=5); d.line([(x+12,0),(x+12,255)],fill=(92,26,22),width=7)
    put("blangkon",im)
    im,d = tile((214,212,205),6)
    for x in rng.integers(0,256,160): d.line([(int(x),0),(int(x)+6,255)],fill=(176,174,170),width=1)
    put("hair",im)
    im,d = tile((104,64,34),5)
    for x in rng.integers(0,256,50): d.line([(int(x),0),(int(x)+int(rng.integers(-9,9)),255)],fill=(66,38,20),width=2)
    put("wood",im)
    for n,c in [("leather",(40,28,22)),("gold",(196,154,66)),("dark",(30,20,16)),("lip",(132,76,64)),("white",(222,216,200)),("trim",(34,23,16))]:
        put(n,tile(c,3)[0])
    b = io.BytesIO(); atlas.save(b,"PNG",optimize=True); return b.getvalue(), np.array(atlas)

# ---------------- RIG ----------------
J = [("root",None,V3(0,0,0)),("hips","root",V3(0,.87,0)),("spine","hips",V3(0,.98,0)),("chest","spine",V3(0,1.17,0)),
     ("neck","chest",V3(0,1.38,0)),("head","neck",V3(0,1.45,.005))]
for s,x in (("L",1),("R",-1)):
    J += [("upperarm_"+s,"chest",V3(x*.185,1.32,0)),("forearm_"+s,"upperarm_"+s,V3(x*.228,1.07,-.005)),
          ("hand_"+s,"forearm_"+s,V3(x*.25,.83,.01)),("thigh_"+s,"hips",V3(x*.085,.87,0)),
          ("shin_"+s,"thigh_"+s,V3(x*.09,.47,.008)),("foot_"+s,"shin_"+s,V3(x*.095,.075,0))]
GRIP = V3(-.253,.775,.025)
J.append(("cane","hand_R",GRIP))
NAMES = [j[0] for j in J]; ID = {n:i for i,n in enumerate(NAMES)}
REST = {j[0]:j[2] for j in J}; PAR = {j[0]:j[1] for j in J}

# ---------------- GEOMETRI ----------------
P,N,UV,JN,W,F = [],[],[],[],[],[]
def add(pts, uvs, tris, tex, weight):
    pts = np.array(pts,float); tris = np.array(tris,int)
    fn = np.cross(pts[tris[:,1]]-pts[tris[:,0]], pts[tris[:,2]]-pts[tris[:,0]])
    keep = np.linalg.norm(fn,axis=1)>1e-10; tris,fn = tris[keep],fn[keep]
    key = [tuple(np.round(p,5)) for p in pts]; acc = {}
    for t,n in zip(tris,fn):
        for i in t: acc[key[i]] = acc.get(key[i],0)+n
    base = len(P); tx,ty = T[tex]
    for i,p in enumerate(pts):
        P.append(p); N.append(unit(acc.get(key[i],V3(0,1,0))))
        u,v = uvs[i]; UV.append(((tx*256+4+u*248)/1024, (ty*256+4+v*248)/1024))
        w = weight(p) if callable(weight) else {weight:1}
        top = sorted(w.items(),key=lambda a:-a[1])[:4]; s = sum(a[1] for a in top)
        top += [("root",0)]*(4-len(top))
        JN.append([ID[a] for a,_ in top]); W.append([b/s for _,b in top])
    F.extend((tris+base).tolist())

def grid(rows, tex, weight):
    """rows: daftar cincin (n+1 titik, titik akhir = titik awal), urut dari bawah ke atas"""
    m,n = len(rows), len(rows[0])
    pts = [p for r in rows for p in r]
    uvs = [(i/(n-1), 1-k/(m-1)) for k in range(m) for i in range(n)]
    tr = []
    for k in range(m-1):
        for i in range(n-1):
            a=k*n+i; b=a+1; c=a+n; d=c+1
            tr += [(a,b,d),(a,d,c)]
    add(pts,uvs,tr,tex,weight)

def ring(c, rx, rz, n, ax=None):
    # sudut mulai dari belakang supaya sambungan UV tersembunyi
    if ax is None: a,b = V3(1,0,0),V3(0,0,1)
    else:
        ax = unit(ax); a = unit(np.cross(ax,V3(0,0,1))); b = unit(np.cross(a,ax))
        if a[0]<0: a = -a
    return [c - a*rx*np.sin(t) - b*rz*np.cos(t) for t in np.linspace(0,TAU,n+1)]

def loft(sec, tex, weight, n=12, caps=(True,True), along=False):
    """sec: [(pusat, rx, rz)] dari bawah ke atas"""
    c = [np.array(s[0],float) for s in sec]
    rows = []
    for k,(p,rx,rz) in enumerate(sec):
        ax = c[min(k+1,len(c)-1)]-c[max(k-1,0)] if along else None
        rows.append(ring(c[k],rx,rz,n,ax))
    if caps[0]: rows = [[c[0]]*(n+1)] + rows
    if caps[1]: rows = rows + [[c[-1]]*(n+1)]
    grid(rows,tex,weight)

def ball(c, r, tex, weight, n=10, m=6, lat0=-90, lat1=90):
    c = V3(*c); rows=[]
    for la in np.radians(np.linspace(lat0,lat1,m+1)):
        rows.append(ring(c+V3(0,r[1]*np.sin(la),0), r[0]*np.cos(la), r[2]*np.cos(la), n))
    grid(rows,tex,weight)

def mix(a,b,t):
    t = float(np.clip(t,0,1)); t = t*t*(3-2*t)
    return {a:1-t,b:t}

def torso_w(p):
    y = p[1]
    if y<1.03: return mix("hips","spine",(y-.93)/.10)
    return mix("spine","chest",(y-1.10)/.14)

def sarung_w(p):
    x,y = p[0],p[1]
    side = float(np.clip(.5+x/.14,0,1))
    down = float(np.clip((.93-y)/.20,0,1))
    knee = float(np.clip((.56-y)/.18,0,1))
    w = {"hips":1-down}
    for s,f in (("L",side),("R",1-side)):
        w["thigh_"+s] = down*f*(1-knee); w["shin_"+s] = down*f*knee
    return w

# sarung & badan (surjan)
loft([((0,.125,.005),.158,.125),((0,.22,.005),.156,.123),((0,.34,.005),.156,.123),((0,.44,.005),.157,.125),
      ((0,.52,.004),.158,.127),((0,.62,0),.162,.128),((0,.72,0),.166,.128),((0,.82,0),.168,.125),
      ((0,.90,0),.160,.115),((0,.96,0),.145,.105)], "sarung", sarung_w, n=28, caps=(False,False))
loft([((0,.855,0),.178,.135),((0,.90,0),.170,.125),((0,.97,.005),.150,.112),((0,1.05,.005),.148,.110),
      ((0,1.13,0),.158,.112),((0,1.22,0),.178,.118),((0,1.29,-.005),.188,.112),((0,1.345,-.008),.165,.095),
      ((0,1.385,-.005),.085,.07),((0,1.40,0),.055,.052)], "lurik", torso_w, n=24, caps=(False,True))
loft([((0,.905,0),.176,.133),((0,.945,0),.166,.124)], "trim", torso_w, n=24, caps=(False,False))   # sabuk
def pita(titik, sisi, tex, weight):
    c=[V3(*p) for p in titik]; rows=[]
    for k,p in enumerate(c):
        a=unit(c[min(k+1,len(c)-1)]-c[max(k-1,0)])
        w=unit(np.cross(a,V3(0,0,1)))*sisi
        rows.append([p-w, p, p+w])
    grid(rows,tex,weight)
for x in (-1,1):
    pita([(x*.006,.955,.118),(x*.008,1.08,.116),(x*.012,1.20,.124),(x*.032,1.30,.118),(x*.052,1.385,.068)],.010,"gold",torso_w)
for y,z in [(1.19,.130),(1.11,.121),(1.03,.120)]:
    ball((0,y,z),(.014,.014,.008),"gold",torso_w,n=8,m=4)
pita([(-.12,.97,.140),(-.03,1.09,.132),(.06,1.21,.142),(.12,1.33,.105),(.13,1.385,.0),(.11,1.31,-.125),(.02,1.17,-.132),(-.11,.98,-.142)],.048,"blangkon",torso_w)
# kepala
loft([((0,1.36,0),.045,.044),((0,1.46,.008),.043,.043)], "skin", lambda p: mix("neck","head",(p[1]-1.41)/.05), n=10, caps=(False,False))
loft([((0,1.432,.035),.028,.028),((0,1.448,.022),.060,.062),((0,1.475,.013),.076,.082),((0,1.51,.008),.084,.090),
      ((0,1.545,.004),.085,.092),((0,1.58,0),.080,.088),((0,1.61,-.004),.060,.068)], "skin","head",n=18)
loft([((0,1.492,.100),.018,.014),((0,1.515,.100),.012,.012),((0,1.548,.088),.007,.006)], "skin","head",n=8)  # hidung
for x in (-1,1):
    ball((x*.085,1.515,.0),(.012,.028,.018),"skin","head",n=8,m=5)            # telinga
    ball((x*.031,1.531,.090),(.012,.0065,.006),"white","head",n=8,m=4)
    ball((x*.031,1.531,.0955),(.0055,.0058,.003),"dark","head",n=6,m=4)
    loft([((x*.012,1.545,.096),.004,.005),((x*.032,1.552,.097),.006,.007),((x*.055,1.543,.084),.003,.004)],"hair","head",n=6,along=False)
    ball((x*.073,1.515,-.030),(.020,.040,.040),"hair","head",n=8,m=5)          # uban samping
ball((0,1.463,.089),(.022,.007,.008),"lip","head",n=8,m=4)
ball((0,1.52,-.035),(.078,.055,.068),"hair","head",n=12,m=6)
# rambut, sanggul, tusuk konde, anting
loft([((0,1.566,.002),.089,.096),((0,1.592,-.004),.088,.095),((0,1.620,-.008),.068,.076),((0,1.638,-.010),.030,.035)],"hair","head",n=18,caps=(False,True))
ball((0,1.495,-.112),(.068,.055,.052),"hair","head",n=14,m=8)
loft([((-.085,1.51,-.135),.004,.004),((.085,1.51,-.135),.004,.004)],"gold","head",n=6,along=True)
for x in (-1,1): ball((x*.088,1.482,.004),(.009,.012,.009),"gold","head",n=6,m=4)
# lengan, tangan, kaki
for s,x in (("L",1),("R",-1)):
    sh,el,wr = REST["upperarm_"+s],REST["forearm_"+s],REST["hand_"+s]
    ua,fa,hd = "upperarm_"+s,"forearm_"+s,"hand_"+s
    def arm_w(p,ua=ua,fa=fa,el=el,sh=sh):
        if p[1]>sh[1]-.06: return mix(ua,"chest",(p[1]-(sh[1]-.06))/.11)
        return mix(ua,fa,(el[1]+.05-p[1])/.10)
    pts = [(wr+V3(0,.012,0),.036,.036),(el*.35+wr*.65,.040,.040),(el+V3(0,-.04,0),.048,.048),(el,.050,.050),
           (el+V3(0,.045,0),.051,.051),(sh*.55+el*.45,.055,.055),(sh+V3(-x*.004,-.035,0),.064,.062),(sh+V3(-x*.03,.025,0),.035,.04)]
    loft(pts,"lurik",arm_w,n=12,caps=(False,True),along=True)
    loft([(wr+V3(0,.008,0),.038,.038),(wr+V3(0,.030,0),.040,.040)],"trim",fa,n=12,caps=(True,True),along=True)
    loft([(wr+V3(0,-.100,.012),.017,.025),(wr+V3(0,-.065,.018),.022,.038),(wr+V3(0,-.025,.004),.022,.033),(wr+V3(0,.015,0),.022,.025)],"skin",hd,n=10)
    loft([(wr+V3(-x*.008,-.070,.056),.008,.008),(wr+V3(-x*.004,-.025,.028),.012,.012)],"skin",hd,n=6,along=True)  # jempol
    h,k,a = REST["thigh_"+s],REST["shin_"+s],REST["foot_"+s]
    def leg_w(p,s=s,k=k): return mix("thigh_"+s,"shin_"+s,(k[1]+.06-p[1])/.12)
    loft([(a+V3(0,-.015,0),.033,.035),(a+V3(0,.07,0),.035,.038),(k*.4+a*.6,.048,.050),(k,.050,.052),(h*.5+k*.5,.060,.062),(h,.066,.068)],"skin",leg_w,n=10,along=True)
    fx,ft = a[0],"foot_"+s
    def foot(sec,tex,n=12):   # irisan sepanjang sumbu Z: (z, y, setengah-lebar, setengah-tinggi)
        rows=[[V3(fx - w*np.sin(t), y + hh*np.cos(t), z) for t in np.linspace(0,TAU,n+1)] for z,y,w,hh in sec]
        rows=[[V3(fx,sec[0][1],sec[0][0])]*(n+1)]+rows+[[V3(fx,sec[-1][1],sec[-1][0])]*(n+1)]
        grid(rows,tex,ft)
    foot([(-.065,.046,.032,.030),(-.03,.055,.040,.042),(.03,.046,.043,.030),(.10,.035,.048,.019),(.145,.030,.034,.013)],"skin")
    foot([(-.080,.011,.035,.011),(-.04,.011,.050,.011),(.07,.011,.055,.011),(.14,.011,.046,.011),(.170,.011,.022,.011)],"leather")
    foot([(.055,.044,.054,.028),(.110,.036,.055,.027)],"trim")                  # tali selop

# tongkat (ujung di y=0, gagang lengkung)
g = GRIP
loft([((g[0],0,g[2]),.014,.014),((g[0],.04,g[2]),.014,.014)],"dark","cane",n=8)
loft([((g[0],.035,g[2]),.012,.012),((g[0],.45,g[2]),.015,.015),(g+V3(0,.062,0),.018,.018)],"wood","cane",n=8)
crook = [g+V3(0,.055,0),g+V3(0,.085,.012),g+V3(0,.092,.045),g+V3(0,.074,.074),g+V3(0,.045,.080)]
rows=[]
for i,c in enumerate(crook):
    ax = unit(crook[min(i+1,4)]-crook[max(i-1,0)]); a=V3(1,0,0); b=np.cross(a,ax)
    rows.append([c + .019*(a*np.cos(t)-b*np.sin(t)) for t in np.linspace(0,TAU,9)])
rows = rows+[[crook[-1]]*9]
grid(rows,"wood","cane")

P,N,UV,JN,W,F = np.array(P,np.float32),np.array(N,np.float32),np.array(UV,np.float32),np.array(JN,np.uint8),np.array(W,np.float32),np.array(F,np.uint16)
# pastikan winding menghadap keluar (konsisten per loft)
vol = lambda t: np.einsum("ij,ij->i",P[t[:,0]],np.cross(P[t[:,1]],P[t[:,2]]))

# ---------------- MATEMATIKA ANIMASI ----------------
def qa(ax,deg):
    h=np.radians(deg)/2; return np.array([*(unit(V3(*ax))*np.sin(h)),np.cos(h)])
def qm(a,b):
    return np.array([*(a[3]*b[:3]+b[3]*a[:3]+np.cross(a[:3],b[:3])), a[3]*b[3]-a[:3]@b[:3]])
qi = lambda q: q*np.array([-1,-1,-1,1])
def qr(q,v): return v+2*np.cross(q[:3],np.cross(q[:3],v)+q[3]*v)
def qfrom(a,b):
    a,b=unit(a),unit(b); q=np.array([*np.cross(a,b),1+a@b]); return unit(q)
X,Y,Z=(1,0,0),(0,1,0),(0,0,1)

def world(loc, hips):
    wq,wp={},{}
    for n in NAMES:
        p=PAR[n]
        if p is None: wq[n]=loc[n]; wp[n]=REST[n].copy(); continue
        off = hips if n=="hips" else REST[n]-REST[p]
        wp[n]=wp[p]+qr(wq[p],off); wq[n]=qm(wq[p],loc[n])
    return wq,wp

def ik(loc,hips,up,lo,end,target,pole):
    wq,wp=world(loc,hips)
    a=wp[up]; l1=np.linalg.norm(REST[lo]-REST[up]); l2=np.linalg.norm(REST[end]-REST[lo])
    d=target-a; L=np.clip(np.linalg.norm(d),abs(l1-l2)+1e-3,l1+l2-1e-4); d=unit(d)
    ca=(l1*l1+L*L-l2*l2)/(2*l1*L); side=unit(pole-d*(pole@d))
    mid=a+l1*(d*ca+side*np.sqrt(max(0,1-ca*ca))); tip=a+d*L
    q1=qfrom(REST[lo]-REST[up],mid-a); q2=qfrom(REST[end]-REST[lo],tip-mid)
    loc[up]=qm(qi(wq[PAR[up]]),q1); loc[lo]=qm(qi(q1),q2)

def foot_path(t, stride, lift, duty):
    t%=1
    if t<duty:                        # menapak: bergeser ke belakang (in-place)
        s=t/duty; return stride*(.5-s), 0.0, 0.0
    s=(t-duty)/(1-duty); e=s*s*(3-2*s)
    return stride*(e-.5), lift*np.sin(np.pi*s), np.sin(np.pi*s)

def pose(clip,t):
    loc={n:np.array([0,0,0,1.]) for n in NAMES}
    c,s=np.cos(TAU*t),np.sin(TAU*t)
    hips=REST["hips"].copy()
    if clip=="idle":
        br=(1-c)/2
        hips[1]-=.018+.004*br; lean=11-1.6*br
        loc["spine"]=qa(X,lean*.6); loc["chest"]=qa(X,lean*.4); loc["neck"]=qa(X,-4+br); loc["head"]=qm(qa(Y,2.5*s),qa(X,-4))
        feet={k:(0.0,0.0,0.0) for k in "LR"}
        tip=V3(-.30,0,.27); hx,hz,poleR=-.27,.17,V3(-.5,0,-1)
        swingL=-2+1*br
    elif clip=="walk":
        hips[1]-=.035-.014*np.cos(2*TAU*(t-.31))
        loc["spine"]=qm(qa(Y,3*c),qa(X,8)); loc["chest"]=qm(qa(Y,2*c),qa(X,5)); loc["neck"]=qa(X,-5); loc["head"]=qm(qa(Y,-4*c),qa(X,-5+1.2*np.cos(2*TAU*t)))
        feet={"L":foot_path(t,.40,.065,.62),"R":foot_path(t+.5,.40,.065,.62)}
        z,y,_=foot_path(t,.30,.07,.62)           # tongkat maju bersama kaki kiri
        tip=V3(-.31,y,.22+z); hx,hz,poleR=-.27,.16+z*.45,V3(-.5,0,-1)
        swingL=16*c
    else:
        hips[1]-=.05-.035*(1-np.cos(2*TAU*(t-.15)))/2
        loc["spine"]=qm(qa(Y,6*c),qa(X,14)); loc["chest"]=qm(qa(Y,4*c),qa(X,8)); loc["neck"]=qa(X,-8); loc["head"]=qm(qa(Y,-7*c),qa(X,-10))
        feet={"L":foot_path(t,.46,.16,.42),"R":foot_path(t+.5,.46,.16,.42)}
        swingL=38*c
    for k,x in (("L",1),("R",-1)):
        z,y,air=feet[k]
        target=V3(x*.095,REST["foot_L"][1]+y,z)
        # pitch telapak saat melayang; ankle dinaikkan agar ujung kaki tidak menembus lantai
        pitch=(22 if clip=="run" else 10)*air*np.cos(np.pi*((t+(0 if k=="L" else .5))%1))
        target[1]+=max(0,.17*np.sin(np.radians(abs(pitch)))-y*.5)
        ik(loc,hips,"thigh_"+k,"shin_"+k,"foot_"+k,target,V3(0,0,1))
        wq,_=world(loc,hips)
        loc["foot_"+k]=qm(qi(wq["shin_"+k]),qa(X,pitch))
    # lengan kiri bebas
    if clip=="run":
        loc["upperarm_L"]=qm(qa(Z,7),qa(X,swingL)); loc["forearm_L"]=qa(X,-72+12*c)
    else:
        loc["upperarm_L"]=qm(qa(Z,4),qa(X,swingL)); loc["forearm_L"]=qa(X,-16-(6*c if clip=="walk" else 0))
    # lengan kanan + tongkat
    L_cane=GRIP[1]
    if clip=="run":                                 # tongkat dijinjing
        wq,wp=world(loc,hips)
        target=wp["upperarm_R"]+V3(-.09,-.36,.10-.12*c)
        ik(loc,hips,"upperarm_R","forearm_R","hand_R",target,V3(-.4,0,-1))
        cdir=unit(V3(-.18,-.55,-.80+.10*c))          # arah ke ujung tongkat (menyerong ke belakang)
    else:
        h=V3(hx,0,hz); gr=GRIP-REST["hand_R"]; q=np.array([0,0,0,1.])
        for _ in range(8):                          # cari posisi tangan agar ujung tepat di lantai
            flat=np.hypot(h[0]-tip[0],h[2]-tip[2])
            grip=V3(h[0],tip[1]+np.sqrt(L_cane**2-flat**2),h[2])
            wrist=grip-qr(q,gr)
            ik(loc,hips,"upperarm_R","forearm_R","hand_R",wrist,poleR)
            wq,wp=world(loc,hips); q=wq["forearm_R"]
        grip=wp["hand_R"]+qr(wq["hand_R"],gr); cdir=unit(tip-grip)
    wq,_=world(loc,hips)
    loc["cane"]=qm(qi(wq["hand_R"]),qfrom(V3(0,-1,0),cdir))
    return loc,hips

CLIPS={"idle":3.2,"walk":1.3,"run":0.75}
def bake():
    out={}
    for name,dur in CLIPS.items():
        n=int(round(dur*30)); times=np.linspace(0,dur,n+1).astype(np.float32)
        frames=[pose(name,(i%n)/n) for i in range(n+1)]
        rot={b:np.array([f[0][b] for f in frames],np.float32) for b in NAMES if b!="root"}
        for r in rot.values():
            for i in range(1,len(r)):
                if r[i]@r[i-1]<0: r[i]=-r[i]
        out[name]=(times,rot,np.array([f[1] for f in frames],np.float32))
    return out

# ---------------- EKSPOR GLB ----------------
def export(path, png, anims):
    bin_=bytearray(); views=[]; acc=[]
    def view(data,target=None):
        while len(bin_)%4: bin_.append(0)
        v={"buffer":0,"byteOffset":len(bin_),"byteLength":len(data)}
        if target: v["target"]=target
        bin_.extend(data); views.append(v); return len(views)-1
    def accessor(a,ctype,typ,target=None,mm=False):
        d={"bufferView":view(a.tobytes(),target),"componentType":ctype,"count":len(a),"type":typ}
        if mm: d["min"]=np.atleast_1d(a.min(0)).tolist(); d["max"]=np.atleast_1d(a.max(0)).tolist()
        acc.append(d); return len(acc)-1
    attrs={"POSITION":accessor(P,5126,"VEC3",34962,True),"NORMAL":accessor(N,5126,"VEC3",34962),
           "TEXCOORD_0":accessor(UV,5126,"VEC2",34962),"JOINTS_0":accessor(JN*(W>0),5121,"VEC4",34962),
           "WEIGHTS_0":accessor(W,5126,"VEC4",34962)}
    idx=accessor(F.reshape(-1),5123,"SCALAR",34963)
    ibm=np.array([np.array([[1,0,0,0],[0,1,0,0],[0,0,1,0],[*-REST[n],1]]) for n in NAMES],np.float32)
    ibm_a=accessor(ibm,5126,"MAT4")
    nodes=[]
    for n in NAMES:
        p=PAR[n]; nd={"name":n,"translation":(REST[n]-(REST[p] if p else 0)).tolist()}
        ch=[ID[m] for m in NAMES if PAR[m]==n]
        if ch: nd["children"]=ch
        nodes.append(nd)
    nodes.append({"name":"Nenek","mesh":0,"skin":0})
    an=[]
    for name,(times,rot,hips) in anims.items():
        ti=accessor(times,5126,"SCALAR",mm=True); sm=[]; ch=[]
        def track(node,path_,arr,typ):
            sm.append({"input":ti,"output":accessor(arr,5126,typ),"interpolation":"LINEAR"})
            ch.append({"sampler":len(sm)-1,"target":{"node":node,"path":path_}})
        for b,r in rot.items(): track(ID[b],"rotation",r,"VEC4")
        track(ID["hips"],"translation",hips,"VEC3")
        an.append({"name":name,"samplers":sm,"channels":ch})
    img=view(png)
    g={"asset":{"version":"2.0","generator":"buat_kakek.py"},"scene":0,"scenes":[{"nodes":[0,len(NAMES)]}],"nodes":nodes,
       "meshes":[{"name":"NenekMesh","primitives":[{"attributes":attrs,"indices":idx,"material":0}]}],
       "skins":[{"joints":list(range(len(NAMES))),"inverseBindMatrices":ibm_a,"skeleton":0}],
       "materials":[{"name":"NenekMat","doubleSided":True,"pbrMetallicRoughness":{"baseColorTexture":{"index":0},"metallicFactor":0,"roughnessFactor":0.85}}],
       "textures":[{"source":0,"sampler":0}],"samplers":[{"magFilter":9729,"minFilter":9987,"wrapS":33071,"wrapT":33071}],
       "images":[{"bufferView":img,"mimeType":"image/png"}],"animations":an,"accessors":acc,"bufferViews":views}
    while len(bin_)%4: bin_.append(0)
    g["buffers"]=[{"byteLength":len(bin_)}]
    js=json.dumps(g,separators=(",",":")).encode(); js+=b" "*(-len(js)%4)
    with open(path,"wb") as f:
        f.write(struct.pack("<III",0x46546C67,2,28+len(js)+len(bin_)))
        f.write(struct.pack("<II",len(js),0x4E4F534A)+js+struct.pack("<II",len(bin_),0x004E4942)+bin_)

png,ATLAS=textures()
ANIMS=bake()
SKALA=1.55/float(P[:,1].max())
P*=SKALA
REST={k:v*SKALA for k,v in REST.items()}
for a in ANIMS.values(): a[2][:]*=SKALA
if __name__=="__main__":
    out=sys.argv[1] if len(sys.argv)>1 else "nenek_jawa.glb"
    export(out,png,ANIMS); print("tris",len(F),"verts",len(P),"tinggi",P[:,1].max(),"min",P[:,1].min())
