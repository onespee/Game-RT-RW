#!/usr/bin/env python3
"""Generator karakter 'maling' -> maling.glb (butuh numpy + Pillow, tanpa Blender).
Satuan meter, Y-up, menghadap +Z, origin di antara telapak kaki (Y=0).
Jalankan: python3 buat_maling.py
"""
import io, json, struct
import numpy as np
from PIL import Image, ImageDraw

V = lambda *a: np.array(a, float)
def norm(v): return v / (np.linalg.norm(v) + 1e-12)
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- rig
BONES = []          # (nama, induk, posisi dunia saat bind)
def bone(n, p, pos): BONES.append((n, p, V(*pos)))
bone('hips', None, (0, .82, 0))
bone('spine', 'hips', (0, .95, 0))
bone('chest', 'spine', (0, 1.13, 0))
bone('neck', 'chest', (0, 1.34, 0))
bone('head', 'neck', (0, 1.40, .005))
for s, S in ((1, 'L'), (-1, 'R')):          # kiri karakter = +X
    bone('upperArm_' + S, 'chest', (s * .185, 1.27, 0))
    bone('foreArm_' + S, 'upperArm_' + S, (s * .305, 1.045, 0))
    bone('hand_' + S, 'foreArm_' + S, (s * .405, .855, .01))
    bone('thigh_' + S, 'hips', (s * .095, .80, 0))
    bone('shin_' + S, 'thigh_' + S, (s * .105, .44, .012))
    bone('foot_' + S, 'shin_' + S, (s * .11, .085, -.005))
bone('sack', 'chest', (-.13, 1.31, -.09))
NAMES = [b[0] for b in BONES]
IDX = {n: i for i, n in enumerate(NAMES)}
PARENT = [IDX[b[1]] if b[1] else -1 for b in BONES]
REST = {b[0]: b[2] for b in BONES}

# ---------------------------------------------------------------- tekstur atlas 512x512
SWATCH = {'skin': (205, 150, 112), 'black': (26, 26, 31), 'pants': (49, 55, 70),
          'shoe': (36, 33, 34), 'sole': (222, 216, 204), 'white': (245, 244, 238),
          'sack': (168, 132, 84), 'rope': (101, 74, 45), 'lip': (126, 70, 62),
          'stubble': (150, 112, 92), 'belt': (92, 58, 34), 'metal': (196, 170, 96),
          'glove': (38, 37, 44), 'beanie': (42, 40, 50), 'patch': (122, 92, 60)}
def texture():
    rng = np.random.default_rng(7)
    img = np.zeros((512, 512, 3), float)
    for y in range(512):                       # kiri: kaus garis-garis
        img[y, :256] = (223, 218, 204) if (y // 24) % 2 else (40, 42, 52)
    for i, (k, c) in enumerate(SWATCH.items()):
        cx, cy = i % 4, i // 4
        img[cy * 128:(cy + 1) * 128, 256 + cx * 64:256 + (cx + 1) * 64] = c
    img += rng.normal(0, 2.2, (512, 512, 1))   # sedikit grain kain
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
def swatch_uv(name):
    i = list(SWATCH).index(name)
    return V((256 + (i % 4) * 64 + 32) / 512, ((i // 4) * 128 + 64) / 512)

# ---------------------------------------------------------------- mesh
P, N, UV, J, W, F = [], [], [], [], [], []
def add_part(verts, faces, uvs, weights):
    """weights: list dict {bone: w} per vertex. Normal dihaluskan per bagian."""
    verts = np.array(verts, float); faces = np.array(faces)
    fn = np.cross(verts[faces[:, 1]] - verts[faces[:, 0]], verts[faces[:, 2]] - verts[faces[:, 0]])
    keys = [tuple(k) for k in np.round(verts, 5)]
    acc = {}
    for f, n in zip(faces, fn):
        for i in f: acc[keys[i]] = acc.get(keys[i], 0) + n
    base = len(P)
    for i, v in enumerate(verts):
        P.append(v); N.append(norm(acc.get(keys[i], V(0, 1, 0)))); UV.append(uvs[i])
        w = sorted(weights[i].items(), key=lambda kv: -kv[1])[:4]
        tot = sum(x for _, x in w)
        J.append([IDX[b] for b, _ in w] + [0] * (4 - len(w)))
        W.append([x / tot for _, x in w] + [0] * (4 - len(w)))
    for f, n in zip(faces, fn):
        if np.linalg.norm(n) > 1e-10: F.append([base + i for i in f])

def loft(rings, seg, color, weight_fn, cap0=True, cap1=True):
    """rings: list (pusat, rx, rz[, arah]). Jika color=='stripe', UV = garis-garis."""
    centers = [V(*r[0]) for r in rings]
    verts, uvs, faces = [], [], []
    for k, r in enumerate(rings):
        c = centers[k]; rx, rz = r[1], r[2]
        d = norm(V(*r[3])) if len(r) > 3 else norm(centers[min(k + 1, len(rings) - 1)] - centers[max(k - 1, 0)])
        ref = V(0, 0, 1) if abs(d[2]) < .9 else V(0, 1, 0)
        a = norm(np.cross(d, ref))            # samping
        b = norm(np.cross(a, d))              # depan
        if a[0] < 0: a = -a
        if np.dot(np.cross(b, a), d) < 0: b = -b
        for i in range(seg + 1):
            t = 2 * np.pi * i / seg
            p = c + a * np.cos(t) * rx + b * np.sin(t) * rz
            verts.append(p)
            uvs.append(V(.03 + .44 * i / seg, np.clip((1.56 - p[1]) * .9, .005, .995))
                       if color == 'stripe' else swatch_uv(color))
    n = seg + 1
    for k in range(len(rings) - 1):
        for i in range(seg):
            q = k * n + i
            faces += [[q, q + n + 1, q + n], [q, q + 1, q + n + 1]]
    for k, on, flip in ((0, cap0, True), (len(rings) - 1, cap1, False)):
        if not on: continue
        ci = len(verts); verts.append(centers[k])
        uvs.append(uvs[k * n] if color == 'stripe' else swatch_uv(color))
        for i in range(seg):
            f = [ci, k * n + i + 1, k * n + i]
            faces.append(f[::-1] if not flip else f)
    # pastikan arah muka keluar (volume bertanda positif)
    vv = np.array(verts); o = vv.mean(0)
    vol = sum(np.dot(vv[f[0]] - o, np.cross(vv[f[1]] - o, vv[f[2]] - o)) for f in faces)
    if vol < 0: faces = [f[::-1] for f in faces]
    add_part(verts, faces, uvs, [weight_fn(v) for v in verts])

def only(b): return lambda v: {b: 1.0}
def blob(c, r, color, b, seg=12, stacks=8, rot=None, lump=0, wf=None, y0=-1.0, y1=1.0):
    """Elipsoid (atau potongannya, y0..y1 relatif jari-jari)."""
    c = V(*c); verts, faces = [], []
    la0, la1 = np.arcsin(y0), np.arcsin(y1)
    for k in range(stacks + 1):
        la = la0 + (la1 - la0) * k / stacks
        for i in range(seg + 1):
            lo = 2 * np.pi * (i % seg) / seg
            m = 1 + lump * np.sin(3 * lo + 5 * la) * np.cos(la) ** 2
            p = V(np.cos(la) * np.sin(lo) * r[0], np.sin(la) * r[1], np.cos(la) * np.cos(lo) * r[2]) * m
            if rot is not None: p = rot @ p
            verts.append(c + p)
    n = seg + 1
    for k in range(stacks):
        for i in range(seg):
            q = k * n + i
            faces += [[q, q + 1, q + n + 1], [q, q + n + 1, q + n]]
    add_part(verts, faces, [swatch_uv(color)] * len(verts), [wf(v) if wf else {b: 1} for v in verts])

def rot_axis(axis, ang):
    x, y, z = norm(V(*axis)); c, s = np.cos(ang), np.sin(ang); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s],
                     [y*x*C + z*s, c + y*y*C, y*z*C - x*s],
                     [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])

def build_mesh():
    # badan (kaus garis)
    def torso_w(v):
        y = v[1]
        a = smooth(.89, 1.00, y); b = smooth(1.07, 1.19, y)
        return {'hips': 1 - a, 'spine': a * (1 - b), 'chest': a * b}
    rows = [(.875, .142, .103), (.92, .138, .100), (.97, .130, .096), (1.02, .134, .100),
            (1.07, .144, .106), (1.12, .157, .114), (1.17, .170, .120), (1.22, .181, .118),
            (1.265, .184, .105), (1.30, .160, .090), (1.33, .105, .074), (1.35, .062, .058)]
    loft([((0, y, 0), rx, rz, (0, 1, 0)) for y, rx, rz in rows], 20, 'stripe', torso_w)
    # panggul + sabuk
    loft([((0, y, 0), rx, rz, (0, 1, 0)) for y, rx, rz in
          [(.735, .075, .062), (.765, .135, .095), (.82, .150, .108), (.885, .147, .108)]], 20, 'pants', only('hips'))
    loft([((0, y, 0), .150, .111, (0, 1, 0)) for y in (.868, .900)], 20, 'belt', only('hips'), False, False)
    blob((0, .884, .112), (.026, .019, .008), 'metal', 'hips', 8, 4)
    # leher & kepala
    loft([((0, 1.32, 0), .052, .052, (0, 1, 0)), ((0, 1.40, .006), .048, .048, (0, 1, 0))], 12, 'skin',
         lambda v: {'neck': 1} if v[1] < 1.38 else {'neck': .5, 'head': .5})
    blob((0, 1.485, .01), (.105, .122, .108), 'skin', 'head', 24, 18)
    blob((0, 1.472, .012), (.104, .108, .109), 'stubble', 'head', 24, 6, y0=-.97, y1=-.36)
    # topeng mata, mata, alis, hidung, mulut, telinga, kupluk
    loft([((0, y, .01), rx, rz, (0, 1, 0)) for y, rx, rz in
          [(1.472, .1075, .1105), (1.495, .1100, .1135), (1.522, .1065, .1095)]], 24, 'black', only('head'), False, False)
    for s in (1, -1):
        blob((s * .037, 1.497, .118), (.023, .017, .010), 'white', 'head', 12, 6)
        blob((s * .029, 1.495, .1275), (.0085, .0095, .005), 'black', 'head', 8, 4)   # lirikan
        blob((s * .040, 1.527, .114), (.030, .0065, .009), 'black', 'head', 8, 4, rot_axis((0, 0, 1), s * .28))
        blob((s * .106, 1.48, .0), (.016, .030, .022), 'skin', 'head', 10, 6)
        blob((s * .114, 1.505, -.012), (.018, .030, .014), 'black', 'head', 8, 4)    # simpul/tali topeng
    blob((0, 1.462, .122), (.019, .025, .026), 'skin', 'head', 12, 8)
    blob((.012, 1.422, .107), (.030, .0065, .009), 'lip', 'head', 10, 4, rot_axis((0, 0, 1), .18))
    blob((0, 1.527, -.002), (.115, .123, .121), 'beanie', 'head', 24, 10, y0=.04)
    loft([((0, y, -.002), rx, rz, (0, 1, 0)) for y, rx, rz in
          [(1.526, .119, .125), (1.545, .120, .126), (1.562, .114, .120)]], 24, 'black', only('head'), False, False)
    # lengan, tangan, kaki, sepatu
    for s, S in ((1, 'L'), (-1, 'R')):
        ua, fa, ha = REST['upperArm_' + S], REST['foreArm_' + S], REST['hand_' + S]
        d1, d2 = norm(fa - ua), norm(ha - fa)
        l1, l2 = np.linalg.norm(fa - ua), np.linalg.norm(ha - fa)
        def arm_w(v, S=S, ua=ua, fa=fa, d1=d1, d2=d2, l1=l1):
            u = np.dot(v - ua, d1)
            if u < l1 * .7:
                a = smooth(-.03, .055, u); return {'chest': 1 - a, 'upperArm_' + S: a}
            t = smooth(-.055, .055, np.dot(v - fa, norm(d1 + d2)))
            return {'upperArm_' + S: 1 - t, 'foreArm_' + S: t}
        pts = [(ua + d1 * (l1 * t), r) for t, r in
               [(-.12, .035), (0, .062), (.2, .059), (.45, .052), (.7, .047), (.86, .046), (1.0, .045)]]
        pts += [(fa + d2 * (l2 * t), r) for t, r in [(.14, .046), (.3, .047), (.55, .042), (.78, .036), (.92, .032)]]
        loft([(p, r, r) for p, r in pts], 12, 'stripe', arm_w)
        loft([(fa + d2 * (l2 * t), r, r, d2) for t, r in [(.84, .037), (1.02, .034)]], 12, 'glove', only('foreArm_' + S))
        h = 'hand_' + S
        down = d2; front = norm(V(0, 0, 1) - down * down[2]); side = norm(np.cross(down, front)) * 1.0
        loft([(ha + down * t, rx, rz, down) for t, rx, rz in
              [(-.01, .026, .026), (.025, .024, .040), (.062, .022, .042), (.080, .017, .036)]], 10, 'glove', only(h))
        for k, ln in enumerate((.050, .062, .060, .047)):       # jari
            o = ha + down * .075 + front * (.027 - .018 * k)
            loft([(o, .0105, .0095, down), (o + down * ln * .6, .0095, .0088, down),
                  (o + down * ln, .007, .007, down)], 6, 'glove', only(h))
        o = ha + down * .028 + front * .036
        t = norm(down * .8 + front * .6)
        loft([(o, .014, .014, t), (o + t * .03, .012, .012, t), (o + t * .052, .008, .008, t)], 6, 'glove', only(h))

        th, sh, ft = REST['thigh_' + S], REST['shin_' + S], REST['foot_' + S]
        def leg_w(v, S=S, th=th, sh=sh):
            y = v[1]
            if y > .62:
                a = smooth(.73, .84, y); return {'thigh_' + S: 1 - a, 'hips': a}
            t = smooth(.38, .50, y); return {'shin_' + S: 1 - t, 'thigh_' + S: t}
        L = lambda a, b, t: a + (b - a) * t
        legs = [(L(th, sh, -.12), .055), (L(th, sh, 0), .083), (L(th, sh, .22), .079), (L(th, sh, .5), .068),
                (L(th, sh, .76), .056), (L(th, sh, .9), .054), (sh, .054), (L(sh, ft, .1), .054),
                (L(sh, ft, .28), .057), (L(sh, ft, .55), .050), (L(sh, ft, .82), .043), (L(sh, ft, .92), .045)]
        loft([(p, r, r) for p, r in legs], 14, 'pants', leg_w)
        blob(L(th, sh, .98) + V(0, 0, .046), (.035, .042, .012), 'patch', None, 10, 6, wf=leg_w)
        x = ft[0]; f = 'foot_' + S
        loft([((x, .085, -.005), .044, .047, (0, 1, 0)), ((x, .125, -.004), .047, .050, (0, 1, 0))], 12, 'black', only(f))
        Z = (0, 0, 1)
        loft([((x, y, z), rx, ry, Z) for z, y, rx, ry in
              [(-.068, .058, .030, .030), (-.052, .062, .048, .045), (-.005, .066, .054, .050),
               (.045, .055, .056, .038), (.100, .046, .056, .028), (.140, .042, .045, .024), (.158, .040, .022, .015)]],
             14, 'shoe', only(f))
        loft([((x, y, z), rx, .014, Z) for z, y, rx in
              [(-.070, .016, .034), (-.050, .014, .054), (.040, .014, .061), (.110, .014, .060),
               (.150, .017, .047), (.165, .020, .022)]], 14, 'sole', only(f))
    # karung hasil curian, dipanggul di bahu kanan
    sw = only('sack')
    blob((-.085, 1.115, -.265), (.165, .185, .140), 'sack', 'sack', 20, 14, rot_axis((0, 0, 1), -.3), lump=.07)
    blob((-.10, 1.12, -.397), (.052, .058, .014), 'patch', 'sack', 10, 6)
    loft([((-.120, 1.250, -.235), .075, .060), ((-.160, 1.330, -.150), .036, .032),
          ((-.185, 1.370, -.055), .028, .026), ((-.187, 1.352, .040), .024, .024),
          ((-.180, 1.305, .105), .022, .022)], 10, 'sack', sw)
    loft([((-.180, 1.306, .104), .029, .029), ((-.177, 1.290, .118), .029, .029)], 10, 'rope', sw)
    loft([((-.177, 1.290, .118), .020, .020), ((-.168, 1.250, .138), .038, .030),
          ((-.165, 1.238, .142), .026, .020)], 10, 'sack', sw)

# ---------------------------------------------------------------- animasi (IK -> keyframe)
def basis(d, pole):
    d = norm(d); p = norm(pole - d * np.dot(pole, d))
    return np.column_stack([d, p, np.cross(d, p)])

def ik(root, target, l1, l2, pole):
    d = target - root; dist = np.clip(np.linalg.norm(d), abs(l1 - l2) + .01, (l1 + l2) * .9995)
    u = norm(d); ca = (l1*l1 + dist*dist - l2*l2) / (2 * l1 * dist)
    p = norm(pole - u * np.dot(pole, u))
    mid = root + u * (l1 * ca) + p * (l1 * np.sqrt(max(0, 1 - ca * ca)))
    return mid, root + u * dist

RX = lambda a: rot_axis((1, 0, 0), a)     # + = condong ke depan (+Z)
RY = lambda a: rot_axis((0, 1, 0), a)
RZ = lambda a: rot_axis((0, 0, 1), a)

def pose(c):
    """c: dict kontrol satu frame -> (rotasi lokal, translasi hips, translasi sack)."""
    R = {}; pos = {}
    def place(n, rot):
        i = IDX[n]; R[n] = rot
        if PARENT[i] >= 0:
            p = NAMES[PARENT[i]]; pos[n] = pos[p] + R[p] @ (REST[n] - REST[p])
    pos['hips'] = V(0, c['hipY'], 0)       # in-place: X dan Z hips selalu 0
    R['hips'] = RY(c['twist']) @ RX(c['lean'] * .3)
    place('spine', RY(0) @ RX(c['lean'] * .7))
    place('chest', RY(-c['twist'] * .8) @ RX(c['lean'] + c['breath']))
    place('neck', RY(c['look'] * .4) @ RX(c['lean'] * .35))
    place('head', RY(c['look']) @ RX(c['headPitch']))
    C = R['chest']
    sack_rest = REST['sack'] - REST['chest']
    pos['sack'] = pos['chest'] + C @ (sack_rest + V(0, c['sackY'], 0)); R['sack'] = C @ RX(c['sackR'])
    for s, S in ((1, 'L'), (-1, 'R')):
        # lengan
        n1, n2, n3 = 'upperArm_' + S, 'foreArm_' + S, 'hand_' + S
        i_sh = pos['chest'] + C @ (REST[n1] - REST['chest'])
        if S == 'R':      # menggenggam leher karung
            grip = V(-.178, 1.292, .117)
            target = pos['sack'] + R['sack'] @ (grip - REST['sack']) + C @ V(-.045, -.035, -.012)
            pole = C @ V(-.5, -1, .15)
        else:
            target = i_sh + C @ c['handL']; pole = C @ V(.8, -.5, -.6)
        a, b, h = REST[n1], REST[n2], REST[n3]
        l1, l2 = np.linalg.norm(b - a), np.linalg.norm(h - b)
        elbow, wrist = ik(i_sh, target, l1, l2, pole)
        rp = V(0, 0, -1)
        place(n1, basis(elbow - i_sh, pole) @ basis(b - a, rp).T)
        place(n2, basis(wrist - elbow, pole) @ basis(h - b, rp).T)
        if S == 'R':
            hd = norm(C @ V(1, -.1, .25))
            place(n3, basis(hd, C @ V(0, 0, 1)) @ basis(h - b, V(0, 0, 1)).T)
        else:             # jari menjuntai seperti mengendap
            fore = norm(wrist - elbow)
            hd = norm(fore * c['wrist'][0] + V(0, -1, 0) * c['wrist'][1])
            place(n3, basis(hd, C @ V(0, .3, 1)) @ basis(h - b, V(0, 0, 1)).T)
        # kaki
        t, sn, f = 'thigh_' + S, 'shin_' + S, 'foot_' + S
        hip = pos['hips'] + R['hips'] @ (REST[t] - REST['hips'])
        x, lift, z, pitch = c['foot' + S]
        Rf = RY(s * c['toeOut']) @ RX(pitch)
        corners = [V(0, y, z_) - V(0, REST[f][1], REST[f][2]) for y, z_ in ((0, -.062), (0, .15), (.012, .17))]
        ankle = V(s * x, lift - min((Rf @ q)[1] for q in corners), z)
        a, b, e = REST[t], REST[sn], REST[f]
        pole = V(s * c['kneeOut'], 0, 1)
        knee, ankle = ik(hip, ankle, np.linalg.norm(b - a), np.linalg.norm(e - b), pole)
        rp = V(0, 0, 1)
        place(t, basis(knee - hip, pole) @ basis(b - a, rp).T)
        place(sn, basis(ankle - knee, pole) @ basis(e - b, rp).T)
        place(f, Rf)
    local = {n: (R[NAMES[PARENT[i]]].T @ R[n] if PARENT[i] >= 0 else R[n]) for i, n in enumerate(NAMES)}
    return local, pos['hips'], REST['sack'] - REST['chest'] + V(0, c['sackY'], 0)

def idle(p):
    b = np.sin(2 * np.pi * p)          # 1 napas per loop
    b2 = np.sin(4 * np.pi * p)
    look = .62 * np.tanh(2.6 * np.sin(2 * np.pi * p)) / np.tanh(2.6)    # celingak-celinguk
    return dict(hipY=.710 + .007 * b, twist=.04 * b, lean=.36, breath=-.022 * b, look=look,
                headPitch=.04, sackY=.003 * b, sackR=0, toeOut=.18, kneeOut=.25,
                footL=(.145, 0, .10, 0), footR=(.145, 0, -.09, 0),
                handL=V(.035, -.135 + .008 * b2, .275), wrist=(.45, .85))

def gait(p, duty, stride, lift, land_pitch, swing_pitch):
    """Posisi kaki in-place: fase tumpu meluncur ke belakang dengan laju konstan."""
    p %= 1
    if p < duty:
        u = p / duty
        z = stride * (1 - 2 * u)
        pitch = land_pitch + (.55 - land_pitch) * smooth(.6, 1, u)
        return 0.0, z, pitch
    u = (p - duty) / (1 - duty)
    m = -2 * stride * (1 - duty) / duty               # kecepatan sama di awal/akhir ayun
    h00, h10, h01, h11 = 2*u**3-3*u*u+1, u**3-2*u*u+u, -2*u**3+3*u*u, u**3-u*u
    z = h00 * -stride + h10 * m + h01 * stride + h11 * m
    y = lift * np.sin(np.pi * u) ** 1.3
    pitch = (.55 * (1 - smooth(0, .45, u)) + swing_pitch * np.sin(np.pi * u) + land_pitch * smooth(.55, 1, u))
    return y, z, pitch

WALK = dict(T=1.2, duty=.62, stride=.21)
RUN = dict(T=.60, duty=.40, stride=.24)

def walk(p):
    yl, zl, pl = gait(p, WALK['duty'], WALK['stride'], .19, .22, .45)   # jinjit
    yr, zr, pr = gait(p + .5, WALK['duty'], WALK['stride'], .19, .22, .45)
    c2 = np.cos(4 * np.pi * (p - .31)); s = np.cos(2 * np.pi * p)
    return dict(hipY=.715 + .028 * c2, twist=-.10 * s, lean=.42, breath=.02 * c2,
                look=.22 * np.sin(2 * np.pi * p), headPitch=.06, sackY=-.006 * c2, sackR=.025 * c2,
                toeOut=.12, kneeOut=.18, footL=(.115, yl, zl, pl), footR=(.115, yr, zr, pr),
                handL=V(.04, -.12 - .03 * c2, .26 - .055 * s), wrist=(.45, .85))

def run(p):
    yl, zl, pl = gait(p, RUN['duty'], RUN['stride'], .24, 0.0, .8)
    yr, zr, pr = gait(p + .5, RUN['duty'], RUN['stride'], .24, 0.0, .8)
    c2 = np.cos(4 * np.pi * (p - .45)); s = np.cos(2 * np.pi * p)
    return dict(hipY=.735 + .035 * c2, twist=-.18 * s, lean=.50, breath=.03 * c2,
                look=0, headPitch=-.06, sackY=-.014 * c2, sackR=.07 * np.cos(4 * np.pi * (p - .55)),
                toeOut=.06, kneeOut=.08, footL=(.10, yl, zl, pl), footR=(.10, yr, zr, pr),
                handL=V(.035, -.24 + .10 * max(0, -s), .02 - .25 * s), wrist=(1, .25))

CLIPS = {'idle': (idle, 3.2), 'walk': (walk, WALK['T']), 'run': (run, RUN['T'])}

def quat(m):
    t = np.trace(m)
    if t > 0:
        s = np.sqrt(t + 1) * 2
        q = [(m[2,1]-m[1,2])/s, (m[0,2]-m[2,0])/s, (m[1,0]-m[0,1])/s, s/4]
    else:
        i = int(np.argmax(np.diag(m))); j, k = (i+1) % 3, (i+2) % 3
        s = np.sqrt(1 + m[i,i] - m[j,j] - m[k,k]) * 2
        q = [0, 0, 0, (m[k,j]-m[j,k])/s]
        q[i] = s/4; q[j] = (m[j,i]+m[i,j])/s; q[k] = (m[k,i]+m[i,k])/s
    return norm(np.array(q))

# ---------------------------------------------------------------- tulis GLB
def export(path='maling.glb'):
    build_mesh()
    blobdata = bytearray(); views, accs = [], []
    def view(b, target=None):
        while len(blobdata) % 4: blobdata.append(0)
        v = {'buffer': 0, 'byteOffset': len(blobdata), 'byteLength': len(b)}
        if target: v['target'] = target
        blobdata.extend(b); views.append(v); return len(views) - 1
    def acc(arr, ctype, typ, target=None, minmax=False):
        dt = {5126: '<f4', 5123: '<u2', 5121: 'u1'}[ctype]
        a = np.ascontiguousarray(arr, dtype=dt)
        d = {'bufferView': view(a.tobytes(), target), 'componentType': ctype, 'count': len(a), 'type': typ}
        if minmax:
            d['min'] = np.atleast_1d(a.min(0)).tolist(); d['max'] = np.atleast_1d(a.max(0)).tolist()
        accs.append(d); return len(accs) - 1
    w = np.array(W, np.float32); w /= w.sum(1, keepdims=True)
    j = np.array(J); j[w == 0] = 0
    prim = {'attributes': {
                'POSITION': acc(P, 5126, 'VEC3', 34962, True), 'NORMAL': acc(N, 5126, 'VEC3', 34962),
                'TEXCOORD_0': acc(UV, 5126, 'VEC2', 34962), 'JOINTS_0': acc(j, 5121, 'VEC4', 34962),
                'WEIGHTS_0': acc(w, 5126, 'VEC4', 34962)},
            'indices': acc(np.array(F).ravel(), 5123, 'SCALAR', 34963), 'material': 0}
    nodes = []
    for i, (n, p, pos) in enumerate(BONES):
        nodes.append({'name': n, 'translation': (pos - (REST[p] if p else 0)).tolist()})
    for i, p in enumerate(PARENT):
        if p >= 0: nodes[p].setdefault('children', []).append(i)
    mesh_node = len(nodes); nodes.append({'name': 'MalingMesh', 'mesh': 0, 'skin': 0})
    root = len(nodes); nodes.append({'name': 'Maling', 'children': [IDX['hips'], mesh_node]})
    ibm = []
    for n, p, pos in BONES:
        m = np.eye(4); m[:3, 3] = -pos; ibm.append(m.T.ravel())
    ibm_acc = acc(ibm, 5126, 'MAT4')
    anims = []
    for name, (fn, T) in CLIPS.items():
        nf = int(round(T * 30)) + 1
        times = np.linspace(0, T, nf)
        frames = [pose(fn((k % (nf - 1)) / (nf - 1))) for k in range(nf)]
        t_acc = acc(times, 5126, 'SCALAR', minmax=True)
        samplers, channels = [], []
        def channel(node, path_, data, typ):
            samplers.append({'input': t_acc, 'output': acc(data, 5126, typ), 'interpolation': 'LINEAR'})
            channels.append({'sampler': len(samplers) - 1, 'target': {'node': node, 'path': path_}})
        for i, n in enumerate(NAMES):
            q = np.array([quat(f[0][n]) for f in frames])
            for k in range(1, nf):
                if np.dot(q[k], q[k-1]) < 0: q[k] = -q[k]
            channel(i, 'rotation', q, 'VEC4')
        channel(IDX['hips'], 'translation', [f[1] for f in frames], 'VEC3')
        channel(IDX['sack'], 'translation', [f[2] for f in frames], 'VEC3')
        anims.append({'name': name, 'samplers': samplers, 'channels': channels})
    png = io.BytesIO(); texture().save(png, 'PNG', optimize=True)
    img_view = view(png.getvalue())
    while len(blobdata) % 4: blobdata.append(0)
    gltf = {'asset': {'version': '2.0', 'generator': 'buat_maling.py'}, 'scene': 0,
            'scenes': [{'nodes': [root]}], 'nodes': nodes,
            'meshes': [{'name': 'Maling', 'primitives': [prim]}],
            'skins': [{'joints': list(range(len(BONES))), 'inverseBindMatrices': ibm_acc, 'skeleton': IDX['hips']}],
            'materials': [{'name': 'MalingMat', 'pbrMetallicRoughness': {
                'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.85}}],
            'textures': [{'source': 0, 'sampler': 0}],
            'images': [{'bufferView': img_view, 'mimeType': 'image/png', 'name': 'atlas'}],
            'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
            'animations': anims, 'accessors': accs, 'bufferViews': views,
            'buffers': [{'byteLength': len(blobdata)}]}
    js = json.dumps(gltf, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blobdata)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js)
        f.write(struct.pack('<I4s', len(blobdata), b'BIN\0') + blobdata)
    P_ = np.array(P)
    print(f'{path}: {len(F)} tris, {len(P)} verts, {len(BONES)} bones, tinggi {P_[:,1].max():.3f} m, '
          f'minY {P_[:,1].min():.4f}, {(28+len(js)+len(blobdata))/1024:.0f} KB')
    for n, g in (('walk', WALK), ('run', RUN)):
        print(f'kecepatan gerak yang cocok untuk {n}: {2*g["stride"]/(g["duty"]*g["T"]):.2f} m/s')

if __name__ == '__main__':
    export()
