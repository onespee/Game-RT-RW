"""pemuda_kustom.glb: satu rig + 3 animasi, beberapa model rambut/baju/celana, warna bisa diganti.
Butuh buat_karakter.py di folder yang sama."""
import io, json, struct
import numpy as np
from PIL import Image
import buat_karakter as k

PI = np.pi
POS, loft, grid, rigid, blend = k.POS, k.loft, k.grid, k.rigid, k.blend
SIDES = (("Left", 1), ("Right", -1))
BASE = 235  # abu terang: warna akhir = tekstur x warna material
PARTS = []  # (nama node, material, face_awal, face_akhir)
DEFAULT = {"Tetap": "#ffffff", "Rambut": "#231a18", "Baju": "#bc2a30", "Celana": "#385584", "Sepatu": "#30343c"}


def part(node, mat, fn, *a):
    start = len(k.F)
    fn(*a)
    PARTS.append((node, mat, start, len(k.F)))


# ---------------- tekstur: daerah berwarna dibuat abu-abu agar bisa di-tint
def texture():
    img = Image.open(io.BytesIO(k.texture())).convert("RGB")
    for r in ("shirt", "sleeve", "jeans", "pelvis", "hair", "shoe", "collar"):
        x, y, w, h = k.REG[r]
        g = np.asarray(img.crop((x, y, x+w, y+h)).convert("L")).astype(float)
        g = g/np.median(g)*BASE
        if r in ("collar",):
            g *= .85
        img.paste(Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).convert("RGB"), (x, y))
    buf = io.BytesIO()
    img.quantize(256, dither=Image.Dither.NONE).save(buf, "PNG", optimize=True)
    return buf.getvalue()


# ---------------- badan tetap
def neck():
    loft([(1.35, 0, -.008, .047, .047), (1.41, 0, -.006, .043, .044), (1.47, 0, -.004, .045, .046)], "skin",
         lambda p, i: blend("Neck", "Head", (p[1]-1.42)/.05) if p[1] > 1.40 else blend("Chest", "Neck", (p[1]-1.355)/.04), 14)


def hands():
    for side, s in SIDES:
        hx, hz = POS[side+"Hand"][0], POS[side+"Hand"][2]
        loft([(.828, hx, hz, .017, .023), (.79, hx+s*.004, hz+.002, .019, .036), (.745, hx+s*.006, hz+.003, .017, .039),
              (.70, hx+s*.005, hz+.004, .013, .033), (.668, hx+s*.001, hz+.004, .009, .022)],
             "skin", rigid(side+"Hand"), 12, .8, caps=(False, True))
        loft([(.805, hx-s*.004, hz+.022, .012, .012), (.768, hx-s*.008, hz+.044, .012, .012),
              (.728, hx-s*.008, hz+.052, .008, .008)], "skin", rigid(side+"Hand"), 8, caps=(False, True))


def belt():
    loft([(.893, 0, .001, .1455, .1015), (.915, 0, .001, .1440, .1000)], "belt", rigid("Hips"), 24, .85)


# ---------------- baju
TORSO = [(.905, 0, .002, .152, .108), (.935, 0, .002, .148, .104), (.99, 0, .002, .136, .095),
         (1.05, 0, .002, .134, .094), (1.12, 0, .004, .144, .102), (1.19, 0, .006, .160, .112),
         (1.25, 0, .004, .174, .112), (1.30, 0, -.002, .190, .100), (1.338, 0, -.006, .184, .084),
         (1.368, 0, -.008, .132, .070), (1.392, 0, -.008, .060, .055)]


def torso(region, grow=0.0, hem=None):
    rings = [(y, x, z, rx+grow*(y < 1.35), rz+grow*(y < 1.35)) for y, x, z, rx, rz in TORSO]
    if hem:
        rings = [hem]+rings
    loft(rings, region, k.torso_w, 24, .82, (1, 0))
    loft([(1.378, 0, -.007, .064, .060), (1.398, 0, -.007, .051, .051)], "collar", rigid("Chest"), 20)


def arm_point(side, y, rx, rz):
    sh, el, wr = POS[side+"UpperArm"], POS[side+"LowerArm"], POS[side+"Hand"]
    a, b = (sh, el) if y >= el[1] else (el, wr)
    c = a+(b-a)*(y-a[1])/(b[1]-a[1])
    return (y, c[0], c[2], rx, rz)


def sleeves(long=False, g=0.0):
    for side, s in SIDES:
        def w(p, i, side=side, s=s):
            if p[1] < 1.15:
                return blend(side+"LowerArm", side+"UpperArm", (p[1]-1.015)/.08)
            t = float(np.clip((p[1]-1.27)/.07, 0, 1)*np.clip((.20-s*p[0])/.07, 0, 1))
            return {side+"UpperArm": 1-t, side+"Shoulder": t} if t > 0 else {side+"UpperArm": 1.0}
        rings = [(1.352, s*.150, -.008, .010, .030), (1.336, s*.168, -.008, .030+g, .048+g),
                 (1.308, s*.179, -.008, .044+g, .055+g)]
        dims = [(1.265, .046, .052), (1.22, .044, .048), (1.165, .042, .045)]
        if long:
            dims += [(1.10, .039, .042), (1.055, .038, .041), (1.01, .039, .042), (.95, .037, .039),
                     (.88, .031, .033), (.855, .028, .031), (.832, .025, .030), (.815, .023, .029)]
        rings += [arm_point(side, y, rx+g, rz+g) for y, rx, rz in dims]
        loft(rings, "sleeve", w, 16, 1.0, (0, 1), caps=(True, False))


def arm_skin():
    for side, s in SIDES:
        loft([arm_point(side, y, rx, rz) for y, rx, rz in (
            (1.20, .036, .038), (1.14, .034, .037), (1.09, .030, .032), (1.055, .029, .031), (1.02, .031, .033),
            (.97, .033, .034), (.90, .026, .027), (.85, .021, .024), (.815, .019, .025))], "skin",
            lambda p, i, side=side: blend(side+"LowerArm", side+"UpperArm", (p[1]-1.015)/.08), 12)


def hood():
    loft([(1.27, 0, -.105, .030, .012), (1.31, 0, -.108, .078, .035), (1.355, 0, -.092, .100, .045),
          (1.395, 0, -.068, .088, .040), (1.415, 0, -.052, .052, .022)], "sleeve", rigid("Chest"), 18,
         caps=(True, True))


def pocket():  # kantong depan hoodie, mengikuti permukaan badan
    ys = np.array([r[0] for r in TORSO])
    rows = []
    for y, half in ((.945, .62), (.99, .62), (1.05, .45)):
        rx = np.interp(y, ys, [r[3] for r in TORSO])+.012
        rz = np.interp(y, ys, [r[4] for r in TORSO])+.012
        th = np.linspace(-half, half, 9)
        rows.append(np.stack([rx*np.sign(th)*np.abs(np.sin(th))**.82, np.full(9, y), .002+rz*np.cos(th)**.82], 1))
    grid(np.array(rows), "collar", k.torso_w, closed=False, flip=False)


def stripes():  # strip putih di dada kaos, tidak ikut warna baju
    ys = [x[0] for x in TORSO]
    th = np.linspace(-PI, PI, 25)
    for y0, y1 in ((1.278, 1.258), (1.247, 1.238)):
        rows = []
        for y in (y0, y1):
            rx = np.interp(y, ys, [x[3] for x in TORSO])+.003
            rz = np.interp(y, ys, [x[4] for x in TORSO])+.003
            zc = np.interp(y, ys, [x[2] for x in TORSO])
            xs = rx*np.sign(th)*np.abs(np.sin(th))**.82
            zs = zc+rz*np.sign(np.cos(th))*np.abs(np.cos(th))**.82
            a = np.linspace(-.63, .63, 11)
            rows.append(np.stack([np.interp(a, th, xs), np.full(11, y), np.interp(a, th, zs)], 1))
        grid(np.array(rows), "sole", k.torso_w, closed=False, flip=True)


# ---------------- celana
def pelvis():
    loft([(.785, 0, -.004, .030, .040), (.81, 0, -.004, .100, .078), (.85, 0, -.004, .153, .100),
          (.90, 0, 0, .144, .100), (.945, 0, .002, .136, .094)], "pelvis",
         rigid("Hips"), 24, .85, (1, 0), caps=(True, False))


LEG = [(.885, .068, 0, .055, .072), (.845, .076, 0, .072, .086), (.76, .089, .001, .074, .081),
       (.65, .091, .003, .064, .069), (.54, .092, .005, .055, .058), (.50, .092, .006, .053, .056),
       (.47, .092, .006, .052, .056), (.44, .092, .005, .052, .055), (.39, .093, 0, .054, .059),
       (.30, .094, -.004, .051, .055), (.18, .095, -.007, .045, .048), (.105, .095, -.007, .045, .049),
       (.082, .095, -.007, .046, .050)]


def leg_weight(side):
    def w(p, i):
        if p[1] > .75:
            return blend(side+"UpperLeg", "Hips", (p[1]-.80)/.09)
        return blend(side+"LowerLeg", side+"UpperLeg", (p[1]-.42)/.10)
    return w


def legs(rings, region):
    for side, s in SIDES:
        loft([(y, s*x, z, rx, rz) for y, x, z, rx, rz in rings], region, leg_weight(side), 16)


def loose():
    out = []
    for y, x, z, rx, rz in LEG:
        f = float(np.interp(y, [.08, .47, .70, .90], [1.45, 1.3, 1.1, 1.0]))
        out.append((y, x+(.004 if y < .7 else 0), z, rx*f, rz*f))
    return out


SHORTS = LEG[:4]+[(.56, .092, .005, .063, .067), (.52, .092, .005, .062, .066)]
LEG_SKIN = [(y, x, z, rx*.86, rz*.86) for y, x, z, rx, rz in LEG[3:]]


# ---------------- sepatu
def shoe(sections, region):
    for side, s in SIDES:
        th = np.linspace(-PI, PI, 17)
        sn, cs = np.sin(th), np.cos(th)
        sn[-1], cs[-1] = sn[0], cs[0]
        P = [np.stack([s*.095+hw*np.sign(sn)*np.abs(sn)**.75, (lo+hi)/2+(hi-lo)/2*np.sign(cs)*np.abs(cs)**.7,
                       np.full(17, z)], 1) for z, hw, lo, hi in sections]
        grid(np.array(P), region, rigid(side+"Foot"))


UPPER = [(-.073, .001, .04, .06), (-.068, .036, .020, .098), (-.045, .047, .020, .112), (-.008, .049, .020, .118),
         (.030, .049, .020, .100), (.075, .052, .020, .075), (.125, .050, .020, .064), (.155, .036, .022, .052),
         (.165, .001, .03, .04)]
SOLE = [(-.077, .001, .01, .02), (-.072, .040, .000, .028), (-.045, .052, .000, .028), (.030, .053, .000, .028),
        (.085, .057, .000, .028), (.135, .053, .000, .028), (.163, .038, .000, .028), (.174, .001, .01, .02)]


# ---------------- kepala dan rambut
def head():  # ambil kepala dari skrip asli, tanpa rambutnya
    real = k.grid
    k.grid = lambda P, region, *a, **kw: None if region == "hair" else real(P, region, *a, **kw)
    try:
        k.head()
    finally:
        k.grid = real


def hair(line, grow, top, lift, fringe, hang=None):
    th = np.linspace(-PI, PI, 33)
    ang = [0, .35, .70, .95, 1.22, 1.45, 1.72, 1.95, 2.4, PI]
    rows = []
    for i in range(13):
        row = []
        for t in th:
            lo = np.interp(abs(t), ang, line)
            u = i/12
            y = lo+(1.630-lo)*u
            g = .002+grow*min(1, u*3)
            p = k.head_point(t, max(y, hang) if hang else y, g if i < 12 else 0)
            p[1] = y
            front = max(0, np.cos(t))
            p[1] += lift*u**1.3+fringe*.5*front*np.sin(PI*u)
            p[2] += fringe*front**2*np.sin(PI*u)
            if i == 12:
                p = np.array([0, top, .004])
            row.append(p)
        rows.append(row)
    grid(np.array(rows), "hair", rigid("Head"))


HAIRS = {
    "Rambut_Pendek": dict(line=[1.583, 1.585, 1.578, 1.540, 1.500, 1.552, 1.548, 1.505, 1.478, 1.470],
                          grow=.009, top=1.650, lift=.020, fringe=.012),
    "Rambut_Cepak": dict(line=[1.590, 1.590, 1.582, 1.550, 1.515, 1.553, 1.550, 1.510, 1.485, 1.478],
                         grow=.0025, top=1.636, lift=.005, fringe=.001),
    "Rambut_Gondrong": dict(line=[1.580, 1.578, 1.560, 1.500, 1.435, 1.420, 1.415, 1.405, 1.400, 1.400],
                            grow=.017, top=1.655, lift=.022, fringe=.016, hang=1.505),
}


# ---------------- rakit
def assemble():
    part("Badan", "Tetap", lambda: (head(), neck(), hands(), belt(), shoe(SOLE, "sole")))
    for name, cfg in HAIRS.items():
        part(name, "Rambut", lambda: hair(**cfg))
    part("Baju_Kaos", "Baju", lambda: (torso("shirt"), sleeves()))
    part("Baju_Kaos", "Tetap", lambda: (arm_skin(), stripes()))
    part("Baju_LenganPanjang", "Baju", lambda: (torso("sleeve"), sleeves(True)))
    part("Baju_Hoodie", "Baju", lambda: (torso("sleeve", .007, (.878, 0, .001, .162, .116)),
                                         sleeves(True, .008), hood(), pocket()))
    part("Celana_Jeans", "Celana", lambda: (pelvis(), legs(LEG, "jeans")))
    part("Celana_Longgar", "Celana", lambda: (pelvis(), legs(loose(), "jeans")))
    part("Celana_Pendek", "Celana", lambda: (pelvis(), legs(SHORTS, "jeans")))
    part("Celana_Pendek", "Tetap", lambda: legs(LEG_SKIN, "skin"))
    part("Sepatu", "Sepatu", lambda: shoe(UPPER, "shoe"))


def lin(c):
    c = c/255
    return c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4


def factor(mat, hexc):
    ref = 1.0 if mat == "Tetap" else lin(BASE)
    return [min(1.0, lin(int(hexc[i:i+2], 16))/ref) for i in (1, 3, 5)]+[1.0]


def export(path="pemuda_kustom.glb"):
    assemble()
    # rig dan animasi diambil dari pemuda_indonesia.glb agar persis sama
    d = open("pemuda_indonesia.glb", "rb").read()
    jl = struct.unpack_from("<I", d, 12)[0]
    src, sbin = json.loads(d[20:20+jl]), d[28+jl:]
    blob, views, accs = bytearray(), [], []

    def view(data, target=None):
        while len(blob) % 4:
            blob.append(0)
        v = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(data)}
        if target:
            v["target"] = target
        blob.extend(data)
        views.append(v)
        return len(views)-1

    def acc(arr, ctype, typ, target=None, minmax=False):
        a = {"bufferView": view(arr.tobytes(), target), "componentType": ctype, "count": len(arr), "type": typ}
        if minmax:
            a["min"], a["max"] = arr.min(0).tolist(), arr.max(0).tolist()
        accs.append(a)
        return len(accs)-1

    copied = {}

    def copy(i):
        if i not in copied:
            a = dict(src["accessors"][i])
            v = src["bufferViews"][a["bufferView"]]
            a["bufferView"] = view(sbin[v["byteOffset"]:v["byteOffset"]+v["byteLength"]])
            accs.append(a)
            copied[i] = len(accs)-1
        return copied[i]

    allpos = np.array(k.V, np.float32)
    mats = list(DEFAULT)
    prims = {}
    for node, mat, a, b in PARTS:
        used, tri = np.unique(np.array(k.F[a:b]), return_inverse=True)
        tri = tri.reshape(-1, 3)
        pos = allpos[used]
        fn = np.cross(pos[tri[:, 1]]-pos[tri[:, 0]], pos[tri[:, 2]]-pos[tri[:, 0]])
        _, inv = np.unique(np.round(pos, 5), axis=0, return_inverse=True)
        s = np.zeros((inv.max()+1, 3))
        for i in range(3):
            np.add.at(s, inv[tri[:, i]], fn)
        n = s[inv]
        ln = np.linalg.norm(n, axis=1, keepdims=True)
        n = np.where(ln > 1e-12, n/np.maximum(ln, 1e-12), [0, 1, 0]).astype(np.float32)
        J, Wt = np.zeros((len(used), 4), np.uint8), np.zeros((len(used), 4), np.float32)
        for row, vi in enumerate(used):
            items = sorted(((x, y) for x, y in k.W[vi].items() if y > 0), key=lambda t: -t[1])[:4]
            tot = sum(y for _, y in items)
            for c, (bone, val) in enumerate(items):
                J[row, c], Wt[row, c] = k.IDX[bone], val/tot
        uv = np.array([k.UV[i] for i in used], np.float32)
        prims.setdefault(node, []).append({"attributes": {
            "POSITION": acc(pos, 5126, "VEC3", 34962, True), "NORMAL": acc(n, 5126, "VEC3", 34962),
            "TEXCOORD_0": acc(uv, 5126, "VEC2", 34962), "JOINTS_0": acc(J, 5121, "VEC4", 34962),
            "WEIGHTS_0": acc(Wt, 5126, "VEC4", 34962)},
            "indices": acc(tri.astype(np.uint16).reshape(-1), 5123, "SCALAR", 34963), "material": mats.index(mat)})

    nodes = src["nodes"][:-1]
    meshes, roots = [], [0]
    for name, p in prims.items():
        meshes.append({"name": name, "primitives": p})
        roots.append(len(nodes))
        nodes.append({"name": name, "mesh": len(meshes)-1, "skin": 0})
    skin = dict(src["skins"][0], inverseBindMatrices=copy(src["skins"][0]["inverseBindMatrices"]))
    anims = src["animations"]
    for an in anims:
        for sm in an["samplers"]:
            sm["input"], sm["output"] = copy(sm["input"]), copy(sm["output"])
    png = view(texture())
    g = {"asset": src["asset"], "scene": 0, "scenes": [{"nodes": roots}], "nodes": nodes, "meshes": meshes,
         "skins": [skin], "animations": anims,
         "materials": [{"name": m, "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0,
                        "roughnessFactor": .85, "baseColorFactor": factor(m, DEFAULT[m])}} for m in mats],
         "textures": src["textures"], "samplers": src["samplers"],
         "images": [{"mimeType": "image/png", "bufferView": png}], "accessors": accs, "bufferViews": views}
    while len(blob) % 4:
        blob.append(0)
    g["buffers"] = [{"byteLength": len(blob)}]
    js = json.dumps(g, separators=(",", ":")).encode()
    js += b" "*(-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28+len(js)+len(blob))+struct.pack("<II", len(js), 0x4E4F534A)+js)
        f.write(struct.pack("<II", len(blob), 0x004E4942)+bytes(blob))
    print("bytes", 28+len(js)+len(blob))
    for name, p in prims.items():
        print(name, sum(accs[x["indices"]]["count"]//3 for x in p), "tris")


if __name__ == "__main__":
    export()
