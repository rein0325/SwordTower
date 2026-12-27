"""主角的臉（MPFB 人體＋腳本畫的眼線、眉、唇線＋髮束），輸出 public/models/hero_face.glb。
用法：bash scripts/character/blender/run.sh hero_face.py
座標一開始就換成遊戲的：Y 朝上、面向 +Z、左手 +X。COLOR_0 是給 tools/ink-material.js 的資料：r 凹縫、g 大範圍遮蔽、b／a 遮罩。
"""
import bpy, bmesh, os, json, struct, math, random, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bl_ext.user_default.mpfb.services.locationservice import LocationService

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'hero_face.glb')
DATA = LocationService.get_user_data()
t0 = time.time(); log = lambda *a: print(f'>[{time.time() - t0:5.1f}s]', *a, flush=True)

# ---------- 長相：改這裡。gender 0 女 1 男；age 0.5≈25 歲；t 是臉型微調（LR: 左右一起） ----------
HERO = dict(gender=1.0, age=.455, muscle=.58, weight=.42, height=.6, proportions=.97, race=dict(asian=.45, caucasian=.55, african=0), skin='young_caucasian_male',
    t={'head-oval': .35, 'head-fat-decr': .45, 'head-age-decr': .5, 'forehead-scale-vert-decr': .3, 'LR:eye-scale-incr': .85, 'LR:eye-height2-incr': .35, 'LR:eye-corner2-up': .3,
       'eyebrows-angle-down': .15, 'nose-scale-horiz-decr': .5, 'nose-volume-decr': .5, 'nose-point-width-decr': .4, 'nose-scale-vert-decr': .15, 'nose-hump-decr': .15, 'chin-triangle': .45,
       'chin-width-decr': .25, 'chin-prominent-incr': .25, 'LR:cheek-bones-incr': .3, 'LR:cheek-volume-decr': .2, 'mouth-scale-horiz-decr': .2, 'mouth-angles-up': .15, 'mouth-upperlip-volume-decr': .45, 'mouth-lowerlip-volume-decr': .3, 'neck-scale-horiz-decr': .15})

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
base = HumanService.create_human(macro_detail_dict=dict(cupsize=.5, firmness=.5, **{k: v for k, v in HERO.items() if k not in ('t', 'skin')}))
for n, w in HERO['t'].items():
    for q in ([n.replace('LR:', 'l-'), n.replace('LR:', 'r-')] if n.startswith('LR:') else [n]):
        p = TargetService.target_full_path(q)
        if p: TargetService.load_target(base, p, weight=w, name=q)
        else: log('缺少參數', q)
d = os.path.join(DATA, 'skins', HERO['skin'])
HumanService.set_character_skin(os.path.join(d, next(f for f in os.listdir(d) if f.endswith('.mhmat'))), base, skin_type='ENHANCED_SSS')
d = os.path.join(DATA, 'eyes', 'high-poly')
eye = HumanService.add_mhclo_asset(os.path.join(d, next(f for f in os.listdir(d) if f.endswith('.mhclo'))), base, asset_type='Eyes', subdiv_levels=0)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
game = lambda c: Vector((c.x, c.z, -c.y))

ev = eye.evaluated_get(dg); E = np.array([game(eye.matrix_world @ v.co) for v in ev.to_mesh().vertices]); ev.to_mesh_clear()
L = E[E[:, 0] > 0]; q = np.linalg.lstsq(np.c_[2 * L, np.ones(len(L))], (L ** 2).sum(1), rcond=None)[0] # 用最小平方找球心
EC = q[:3]; ER = float(math.sqrt(q[3] + EC @ EC)); log('眼球範圍', L.min(0).round(4), L.max(0).round(4))
EY, EZ = float(EC[1]), float(EC[2]); log('眼睛', EC.round(4), '半徑', round(ER, 4))

# ---------- 頭到肩膀的皮膚：細分兩次 ----------
me = bpy.data.meshes.new_from_object(base.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
lips = {i for i, sl in enumerate(base.material_slots) if sl.material and 'lips' in sl.material.name}
bm = bmesh.new(); bm.from_mesh(me); mw = base.matrix_world
bmesh.ops.delete(bm, geom=[v for v in bm.verts if (mw @ v.co).z < EY - .33], context='VERTS'); bm.to_mesh(me); bm.free()
o = bpy.data.objects.new('頭', me); o.matrix_world = mw; bpy.context.collection.objects.link(o)
m = o.modifiers.new('s', 'SUBSURF'); m.levels = 2
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); sm = o.evaluated_get(dg).to_mesh(); sm.calc_loop_triangles()
P = np.array([game(mw @ v.co) for v in sm.vertices]); N = np.array([game(v.normal) for v in sm.vertices])
T = np.array([t.vertices[:] for t in sm.loop_triangles]); lipv = np.zeros(len(P))
for f in sm.polygons:
    if f.material_index in lips: lipv[list(f.vertices)] = 1
GROW = 1.17 # 眼睛放大：眼睛周圍的皮膚一起往外撐，眼球同比例
for sg in (1, -1):
    dx, dy = P[:, 0] - sg * EC[0], P[:, 1] - EY; k = (GROW - 1) * np.exp(-(dx ** 2 + dy ** 2) / .023 ** 2) * (P[:, 2] > EZ - .02); P[:, 0] += dx * k; P[:, 1] += dy * k
log('皮膚頂點', len(P), '三角形', len(T), '唇', int(lipv.sum()))
skin = BVHTree.FromPolygons([Vector(p) for p in P], T.tolist())
F = Vector((0, 0, -1))
def front(x, y):
    """從正面往臉上打一條線，回傳表面深度 z"""
    h = skin.ray_cast(Vector((x, y, 1)), F)[0]
    return h.z if h else -9
def ball(x, y):
    q = ER ** 2 - ((abs(x) - EC[0]) ** 2 + (y - EY) ** 2) / GROW ** 2
    return EZ + math.sqrt(q) if q > 0 else -9

# ---------- 找出眼睛的開口、嘴縫 ----------
xs, up, lo = [], [], []
for x in np.linspace(EC[0] - .024, EC[0] + .024, 97):
    ys = [y for y in np.arange(EY - .016, EY + .016, .0002) if ball(x, y) > front(x, y)]
    if len(ys) > 3: xs.append(x); up.append(max(ys)); lo.append(min(ys))
xs = np.array(xs); X0, X1 = xs[0], xs[-1]; EW = X1 - X0
fu, fl = np.poly1d(np.polyfit(xs - EC[0], up, 5)), np.poly1d(np.polyfit(xs - EC[0], lo, 5))
U = lambda x: float(fu(min(max(x, X0), X1) - EC[0])); D = lambda x: float(fl(min(max(x, X0), X1) - EC[0]))
YU = max(up); log('眼寬', round(EW, 4), '眼高', round(YU - min(lo), 4))
LV = P[lipv > 0]; MY, MW = float(LV[:, 1].mean()), float(np.abs(LV[:, 0]).max())
seam = [(x, min(np.arange(LV[:, 1].min() + .003, LV[:, 1].max() - .003, .0002), key=lambda y: front(x, y) + 2 * abs(y - MY))) for x in np.linspace(0, MW * .9, 15)]
fm = np.poly1d(np.polyfit([a for a, _ in seam], [b for _, b in seam], 3)); log('嘴高', round(MY - EY, 4), '嘴半寬', round(MW, 4))

meshes = {}
def put(name, pos, nor, idx, col=None, uv=None):
    q = meshes.setdefault(name, dict(pos=[], nor=[], idx=[], col=[], uv=[])); b = sum(len(a) for a in q['pos'])
    q['pos'].append(np.asarray(pos, np.float32)); q['nor'].append(np.asarray(nor, np.float32)); q['idx'].append(np.asarray(idx, np.int64).ravel() + b)
    q['col'].append(np.asarray(col if col is not None else np.tile([1, 1, 0, 0], (len(pos), 1)), np.float32)); q['uv'].append(np.asarray(uv if uv is not None else np.zeros((len(pos), 2)), np.float32))

# ---------- 畫在臉上的線：沿中心線往上下長出寬度，每點貼回臉的表面 ----------
def stroke(name, pts, wu, wd, off=.0006, n=34, depth=front):
    pts = np.array(pts, float); s = np.linspace(0, 1, len(pts)); q = np.linspace(0, 1, n)
    X, Y = np.interp(q, s, pts[:, 0]), np.interp(q, s, pts[:, 1]); K = 5
    for sg in (1, -1):
        V, I = [], []
        for i in range(n):
            a, b = max(0, i - 1), min(n - 1, i + 1); tx, ty = X[b] - X[a], Y[b] - Y[a]; l = math.hypot(tx, ty) or 1; nx, ny = -ty / l, tx / l
            if ny < 0: nx, ny = -nx, -ny
            for k in range(K):
                w = -wd(q[i]) + (wu(q[i]) + wd(q[i])) * k / (K - 1); x, y = X[i] + nx * w, Y[i] + ny * w; V.append((sg * x, y, depth(x, y) + off))
                if i and k: c = i * K + k; I.append((c - K - 1, c - K, c)); I.append((c - K - 1, c, c - 1))
        V = np.array(V); I = np.array(I); fn = np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]])[:, 2]; I[fn < 0] = I[fn < 0][:, ::-1]
        put(name, V, np.tile([0, 0, 1], (len(V), 1)), I)
tap = lambda a, b: (lambda s: min(1, s / a if a else 1, (1 - s) / b if b else 1) ** .7 if 0 < s < 1 else 0)
lid = lambda x, y: front(x, max(y, U(x) + .0009)) if X0 <= x <= X1 else front(x, y)
lid2 = lambda x, y: front(x, min(y, D(x) - .0009)) if X0 <= x <= X1 else front(x, y)
line = [(x, U(x)) for x in np.linspace(X0 + .0008, X1, 30)] + [(X1 + EW * a, U(X1) + EW * b) for a, b in ((.05, .025), (.1, .06), (.15, .105))]
stroke('ink', line, lambda s: (.0007 + .0027 * s ** 1.3) * tap(.06, .16)(s), lambda s: .0008 * tap(.1, .2)(s), depth=lid, n=48)
stroke('ink', [(x, D(x)) for x in np.linspace(X0 + EW * .42, X1, 24)], lambda s: .0002, lambda s: .0008 * tap(.5, .1)(s), depth=lid2)
stroke('line', [(x, U(x) + .0042 + .0012 * (x - X0) / EW) for x in np.linspace(X0 + EW * .12, X1 + EW * .04, 24)], lambda s: .00032 * tap(.3, .25)(s), lambda s: .00032 * tap(.3, .25)(s))
# 眉毛：底形＋一筆一筆往外的毛流
bx = lambda s: X0 - EW * .1 + EW * 1.32 * s; by = lambda s: YU + .0082 + .0072 * s - .0098 * max(0, s - .62) ** 2 / .1444
stroke('brow', [(bx(s), by(s)) for s in np.linspace(0, 1, 26)], lambda s: .0021 * (1 - .8 * s ** 2.2) * min(1, s / .05 + .3), lambda s: .0023 * (1 - .85 * s ** 1.6) * min(1, s / .05 + .3), n=44)
R = random.Random(4)
for i in range(15):
    s = .0 + .8 * i / 14; h = R.uniform(-.0012, .0016) * (1 - .6 * s); ln = R.uniform(.12, .2)
    stroke('brow', [(bx(s + ln * k), by(s + ln * k) + h + .0016 * (1 - s) * k * (1.4 if h > 0 else -.3)) for k in (0, .5, 1)], lambda q: .0007 * tap(.25, .7)(q), lambda q: .0007 * tap(.25, .7)(q), off=.0008, n=10)
half = [(x, float(fm(x))) for x in np.linspace(0, MW * .96, 26)]
stroke('ink', half, lambda s: .00042 * (1 - .55 * s), lambda s: .0004 * (1 - .4 * s), off=.0012)

# ---------- 眼球 ----------
for sg in (1, -1):
    V, NN, UV, I = [], [], [], []; n, k = 40, 26
    for j in range(k + 1):
        for i in range(n):
            a, b = j / k * 1.7, i / n * math.tau; q = (math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a))
            V.append((sg * EC[0] + q[0] * ER * GROW, EY + q[1] * ER * GROW, EZ + q[2] * ER)); NN.append(q); UV.append((q[0] * sg, q[1]))
            if j < k: c = j * n; e = (i + 1) % n; I += [(c + i, c + n + i, c + n + e), (c + i, c + n + e, c + e)]
    put('eyes', V, NN, I, uv=UV)

# ---------- 頭髮 ----------
TOP = float(P[:, 1].max()); C = np.array([0, EY + (TOP - EY) * .36, EZ - .072]); rad = math.radians
g = np.zeros((72, 37)) # 頭骨半徑表：耳朵的地方用上面的值補平
for i in range(72):
    for j in range(37):
        a, e = rad(i * 5), rad(j * 5 - 90); q = Vector((math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))); h = skin.ray_cast(Vector(C) + q * .4, -q)[0]
        g[i, j] = (h - Vector(C)).length if h else .1
for i in range(72):
    a = abs((i * 5 + 180) % 360 - 180)
    if 60 <= a <= 125:
        for j in range(18, 5, -1): g[i, j] = min(g[i, j], g[i, j + 1] * 1.012)
for _ in range(3): g = (g + np.roll(g, 1, 0) + np.roll(g, -1, 0)) / 3; g[:, 1:-1] = (g[:, :-2] + g[:, 1:-1] + g[:, 2:]) / 3
def on(az, el, off):
    u, v = (az / 5) % 72, min(35.99, max(0, (el + 90) / 5)); i, j = int(u), int(v); a, b = u - i, v - j; k = (i + 1) % 72
    r = (g[i, j] * (1 - a) + g[k, j] * a) * (1 - b) + (g[i, j + 1] * (1 - a) + g[k, j + 1] * a) * b; e = rad(el); z = rad(az)
    return C + np.array([math.sin(z) * math.cos(e), math.sin(e), math.cos(z) * math.cos(e)]) * (r + off)
nz = lambda v: v / (np.linalg.norm(v) + 1e-12); rnd = random.Random(12); rr = rnd.uniform
def lock(pts, w, th, tw=0):
    pts = np.array(pts); n, M = 22, 14; V, NN, CC, I = [], [], [], []; Q = []
    for i in range(n + 1):
        t = i / n * (len(pts) - 1); k = min(len(pts) - 2, int(t)); u = t - k; a, b, c, d = (pts[min(len(pts) - 1, max(0, k + q))] for q in (-1, 0, 1, 2))
        Q.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    for i in range(n + 1):
        s = i / n; t = nz(Q[min(n, i + 1)] - Q[max(0, i - 1)]); O = Q[i] - (C + np.array([0, -.03, 0])); O = nz(O - t * O.dot(t)); X = np.cross(O, t); c_, s_ = math.cos(tw * s), math.sin(tw * s); X, O = X * c_ + O * s_, O * c_ - X * s_
        k = max(.012, .5 + 1.5 * s if s < .33 else 1 - ((s - .33) / .67) ** 1.75)
        for j in range(M):
            a = j / M * math.tau; ca, sa = math.cos(a), math.sin(a); gr = .86 if j % 2 else 1.03
            V.append(Q[i] + X * ca * w * k * gr + O * sa * th * k * gr); NN.append(nz(X * ca / w + O * sa / th)); CC.append((.15 if j % 2 else 1, min(1, .55 + .45 * sa), s, 0))
            if i < n: b = i * M; e = (j + 1) % M; I += [(b + j, b + e, b + M + e), (b + j, b + M + e, b + M + j)]
    put('hair', V, NN, I, CC)
def flow(az, e0, e1, tips, w, th, lift, bend=0):
    pts = [on(az + bend * t * t, e0 + (e1 - e0) * t, lift * (.3 + .7 * math.sin(math.pi * min(1, t * .8 + .1)))) for t in (0, .33, .66, 1)]
    q = pts[-1]
    for t in tips: q = q + np.array(t); pts.append(q)
    lock(pts, w, th, rr(-.5, .5))
def out(az, r, dy, tw=0, hook=.0):
    a = rad(az + tw); f = np.array([math.sin(a), 0, math.cos(a)]); return [f * r * .45 + [0, dy * .55, 0], f * r * (.55 + hook) + [0, dy * .45, 0]]
for i in range(34): az = 58 + i / 33 * 244; flow(az, 80, -36 if 108 < az < 252 else -2, out(az, .002, -.026), .0155, .006, .004) # 底層
for i in range(14): az = -62 + i * 9.5; flow(az, 82, 47, out(az, .004, -.006), .014, .006, .005)
for n, e0, e1, r, dy, w, l in ((16, 62, -34, .012, -.036, .0165, .011), (15, 76, -10, .019, -.05, .0185, .018), (13, 85, 16, .024, -.052, .02, .025)): # 後腦與側邊三層
    for i in range(n): az = 88 + (i + rr(-.3, .3)) / (n - 1) * 184; flow(az, e0, e1 + rr(-6, 6), out(az, r * rr(.7, 1.35), dy * rr(.75, 1.25), rr(-28, 28), rr(-.2, .7)), w * rr(.8, 1.15), .0078, l, rr(-12, 12))
for sg in (1, -1): # 鬢角：貼著臉側往下收
    for az, e1, dy, w in ((57, 20, -.068, .0125), (68, 12, -.082, .0135), (82, 6, -.07, .0155)): flow(sg * az, 78, e1, [(sg * .004, dy * .5, .003), (sg * -.005, dy * .5, .003)], w, .0065, .017)
# 瀏海：從左側分線，大束往右掃，中間留幾束細的；每束中段往外鼓、尾端往內收
for az, e1, dx, dy, w in ((-52, 33, -.014, -.066, .0155), (-40, 37, -.018, -.07, .017), (-27, 40, -.018, -.076, .018), (-14, 42, -.02, -.084, .0175), (-2, 44, -.018, -.07, .0165), (8, 44, -.006, -.088, .0135),
                          (19, 43, .013, -.07, .0165), (31, 39, .017, -.076, .017), (45, 34, .013, -.07, .0155), (-33, 41, -.03, -.046, .009), (-8, 45, .002, -.05, .008), (25, 42, .026, -.044, .009)):
    p = on(az, e1, .024); tip = p + np.array([dx, dy, 0]); need = max(front(tip[0], tip[1]), front(p[0] + dx * .4, p[1] + dy * .5)) + .009
    flow(az, 87, e1, [(dx * .35, dy * .48, max(.007, need + .004 - p[2])), (dx * .65, dy * .52, 0)], w, .0075, .024)
    a = need + .004 - p[2]
for i in range(11): az = i * 32.7 + rr(-9, 9); flow(az, 87, rr(44, 56), out(az, rr(.012, .022), rr(-.026, -.01), rr(-20, 20), .3), .0165, .0075, .029) # 頭頂蓬鬆的短束
log('頭髮三角形', sum(len(i) for i in meshes['hair']['idx']) // 3)

# ---------- 遮蔽：皮膚用射線量（頭髮也算，瀏海才會在額頭落影） ----------
HV = np.concatenate(meshes['hair']['pos']); HI = np.concatenate(meshes['hair']['idx']).reshape(-1, 3)
occ = BVHTree.FromPolygons([Vector(v) for v in np.concatenate([P, HV])], np.concatenate([T, HI + len(P)]).tolist())
dirs = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - z * z), math.sin(i * 2.39996) * math.sqrt(1 - z * z), z)) for i in range(20) for z in [(i + .5) / 20]]
col = np.ones((len(P), 4)); col[:, 3] = 0
for i in range(len(P)):
    n = Vector(N[i]).normalized(); q = Vector((0, 0, 1)).rotation_difference(n); p = Vector(P[i]) + n * .0004; a = b = w = 0
    for d in dirs:
        r = q @ d; h = occ.ray_cast(p, r, .06)[3]; w += d.z
        if h is not None: a += d.z * (1 - h / .06); b += d.z * (h < .0055)
    col[i, 0] = 1 - b / w; col[i, 1] = 1 - .8 * a / w
for _ in range(3): # 唇色邊緣柔化
    acc = np.zeros(len(P)); cnt = np.zeros(len(P))
    for a, b in ((0, 1), (1, 2), (2, 0)): np.add.at(acc, T[:, a], lipv[T[:, b]]); np.add.at(cnt, T[:, a], 1)
    lipv = (lipv + acc / np.maximum(1, cnt)) / 2
col[:, 2] = lipv
put('skin', P, N, T, col)
# 立領內襯：把脖子以下的皮膚往外推成一件
top_ = lambda p: EY - .15 - .018 * max(0, min(1, (p[2] - (EZ - .09)) / .06)); keep = np.array([p[1] < top_(p) + .012 for p in P]); Tk = T[keep[T].all(1)]
rim = np.array([top_(p) - p[1] for p in P]); SP = P + N * (.0075 + .003 * np.exp(-((rim - .004) / .005) ** 2))[:, None]
use = np.unique(Tk); mp = np.full(len(P), -1); mp[use] = np.arange(len(use)); sc = col[use].copy(); sc[:, 0] = 1; sc[:, 2] = np.clip(.5 + rim[use] / .06, 0, 1) # 0.5 = 領口邊緣
put('shirt', SP[use], N[use], mp[Tk], sc); log('遮蔽完成')

# ---------- 輸出 GLB ----------
buf = b''; views, acc, gm, nodes = [], [], [], []
def push(a, typ, comp, mm=False):
    global buf
    views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes)); buf += a.tobytes(); buf += b'\0' * (-len(buf) % 4)
    acc.append(dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=typ, **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if mm else {}))); return len(acc) - 1
for n, q in meshes.items():
    p, no, c, uv, i = (np.concatenate(q[k]) for k in ('pos', 'nor', 'col', 'uv', 'idx'))
    at = dict(POSITION=push(p, 'VEC3', 5126, True), NORMAL=push(no, 'VEC3', 5126), COLOR_0=push(c, 'VEC4', 5126)); at.update(dict(TEXCOORD_0=push(uv, 'VEC2', 5126)) if n == 'eyes' else {})
    gm.append(dict(name=n, primitives=[dict(attributes=at, indices=push(i.astype(np.uint32), 'SCALAR', 5125))])); nodes.append(dict(name=n, mesh=len(gm) - 1))
ex = dict(eye=[float(EC[0]), EY, EZ], top=TOP)
js = json.dumps(dict(asset=dict(version='2.0', generator='tower hero_face'), scene=0, scenes=[dict(nodes=list(range(len(nodes))), extras=ex)], nodes=nodes, meshes=gm, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))])).encode()
js += b' ' * (-len(js) % 4); os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'wb') as f: f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(buf), len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf)
log('完成', OUT, f'{os.path.getsize(OUT) / 1e6:.1f} MB')
