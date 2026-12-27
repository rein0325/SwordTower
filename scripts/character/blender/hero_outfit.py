"""主角的身體與奇幻服裝，輸出 public/models/hero_outfit.glb（頭在 hero_anime.glb，兩個檔案座標相同，直接疊在一起）。
用法：bash scripts/character/blender/run.sh hero_outfit.py [-- --fast]（--fast 不算遮蔽，調形狀時用）
座標：Y 朝上、面向 +Z、左手 +X，公尺。地面在 GROUND（鞋底厚度，所以是負的）。
每個零件的名字就是材質名（tools/soft-material.js 的 outfitMaterials）。
COLOR_0：r 遮蔽  g 皺褶高低（0.5 是平的）  b 離布邊多遠（1 = 10 公分以上，用來畫金邊）  a 隨機
"""
import bpy, sys, os, json, struct, math, time
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hero_spec import create, HumanService

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); OUT = os.path.join(ROOT, 'public', 'models', 'hero_outfit.glb')
FAST = '--fast' in sys.argv; GROUND = -.024
t0 = time.time(); log = lambda *a: print(f'>[{time.time() - t0:5.1f}s]', *a, flush=True)
nz = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12); rng = np.random.default_rng(5)
st = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(v, float) - a) / (b - a), 0, 1))
bump = lambda v, c, w: np.exp(-((np.asarray(v, float) - c) / w) ** 2)
V3 = lambda *a: np.array(a, float)

# ---------- 身體：綁骨架擺成自然站姿 ----------
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
base = create(log); rig = HumanService.add_builtin_rig(base, 'game_engine'); bpy.context.view_layer.update()
game = lambda c: V3(c.x, c.z, -c.y)
def aim(name, d): # 把骨頭轉到指定方向（遊戲座標）
    pb = rig.pose.bones[name]; d = Vector((d[0], -d[2], d[1])).normalized(); q = (pb.tail - pb.head).normalized().rotation_difference(d)
    pb.matrix = Matrix.Translation(pb.head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-pb.head) @ pb.matrix; bpy.context.view_layer.update()
for s, k in (('l', 1), ('r', -1)):
    aim('upperarm_' + s, (k * .30, -.95, -.03)); aim('lowerarm_' + s, (k * .17, -.95, .24)); aim('hand_' + s, (k * .06, -.97, .2))
    foot = rig.pose.bones['foot_' + s]; d0 = game(foot.tail - foot.head); aim('thigh_' + s, (k * .030, -1, .055)); aim('calf_' + s, (k * .045, -1, -.045)); aim('foot_' + s, (k * .035, d0[1], d0[2]))
J = {b.name: (game(b.head), game(b.tail)) for b in rig.pose.bones}
dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(base.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
names = [g.name for g in base.vertex_groups]; o = bpy.data.objects.new('身體', me); o.matrix_world = base.matrix_world; bpy.context.collection.objects.link(o)
for n in names: o.vertex_groups.new(name=n) if n not in o.vertex_groups else 0
m = o.modifiers.new('s', 'SUBSURF'); m.levels = 1; bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
sm = o.evaluated_get(dg).to_mesh(); sm.calc_loop_triangles(); P = np.array([game(o.matrix_world @ v.co) for v in sm.vertices]); T = np.array([t.vertices[:] for t in sm.loop_triangles])
isarm = np.array([any(k in n for k in ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')) for n in names]); ishand = np.array([any(k in n for k in ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')) for n in names])
AW, HW = np.zeros(len(P)), np.zeros(len(P))
for i, v in enumerate(sm.vertices):
    for g in v.groups:
        if isarm[g.group]: AW[i] += g.weight
        if ishand[g.group]: HW[i] += g.weight
squeeze = lambda p, w: p - np.sign(p[..., :1]) * V3(1, 0, 0) * (.024 * np.maximum(w, st(.07, .19, np.abs(p[..., 0])) * st(1.0, 1.25, p[..., 1])))[..., None] # 肩膀收窄成動漫比例
P = squeeze(P, st(.2, .7, AW)); J = {n: tuple(squeeze(q, np.float64(any(k in n for k in ('arm_', 'hand_')))) for q in v) for n, v in J.items()}
def slim(P, k=.90): # 手腳往骨頭收細，身形更修長；手掌和腳不縮
    Q = P.copy()
    for s, sg in (('l', 1), ('r', -1)):
        for path, w in (((J['upperarm_' + s][0], J['lowerarm_' + s][0], J['hand_' + s][0]), st(.5, .9, AW) * (1 - st(.3, .8, HW)) * (P[:, 0] * sg > 0)), ((J['thigh_' + s][0], J['calf_' + s][0], J['foot_' + s][0]), (1 - st(.78, .92, P[:, 1])) * st(.10, .2, P[:, 1]) * (P[:, 0] * sg > 0) * (AW < .5))):
            best = np.full(len(P), 9.); near = P.copy()
            for a, b in zip(path[:-1], path[1:]): d = b - a; t = np.clip((P - a) @ d / (d @ d), 0, 1); c = a + t[:, None] * d; e = np.linalg.norm(P - c, axis=1); m_ = e < best; best[m_] = e[m_]; near[m_] = c[m_]
            Q += (near - P) * ((1 - k) * w)[:, None]
    tw = (1 - st(.3, .7, AW)) * st(.92, 1.0, P[:, 1]) * (1 - st(1.2, 1.36, P[:, 1])); Q[:, 0] *= 1 - .08 * tw # 腰身收窄
    return Q
P = slim(P)
log('身體', len(P), '身高', P[:, 1].max().round(3), '腳踝', J['foot_l'][0].round(3), '手腕', J['hand_l'][0].round(3))

# ---------- 網格工具 ----------
def normals(V, T):
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); n = np.zeros_like(V)
    for k in range(3): n += np.stack([np.bincount(T[:, k], f[:, a], len(V)) for a in range(3)], 1)
    return nz(n)
def smooth(V, T, n, w=None): # 反覆取鄰居平均；w 是每點的強度
    a = np.r_[T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]]; b = np.r_[T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]]; c = np.bincount(a, minlength=len(V))[:, None] + 1; q = V.copy()
    for _ in range(n): q = (q + np.stack([np.bincount(a, q[b, k], len(V)) for k in range(V.shape[1])], 1)) / c
    return q if w is None else V + (q - V) * w[:, None]
def part(V, T, keep):
    t = T[keep[T].all(1)]; u = np.unique(t); mp = np.full(len(V), -1); mp[u] = np.arange(len(u)); return V[u].copy(), mp[t], u
def clip(V, T, s, *at): # 沿 s=0 切開，留 s>0；回傳切口的線段
    s = np.where(np.abs(s) < 1e-7, 1e-7, s); ks = s > 0; out, cut, new, seg = [], {}, [], []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cut: cut[k] = len(V) + len(new); new.append((a, b, s[a] / (s[a] - s[b])))
        return cut[k]
    c = ks[T].sum(1); out = T[c == 3].tolist()
    for t in T[(c > 0) & (c < 3)]:
        i = next(i for i in range(3) if ks[t[i]] != ks[t[(i + 1) % 3]] and ks[t[i]] != ks[t[(i + 2) % 3]]); a, b, d = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; p, q = mid(a, b), mid(a, d); seg.append((p, q))
        out += [(a, p, q)] if ks[a] else [(p, b, d), (p, d, q)]
    if new:
        A = np.array([x[0] for x in new]); B = np.array([x[1] for x in new]); w = np.array([x[2] for x in new]); f = lambda X: np.concatenate([X, X[A] + (X[B] - X[A]) * (w if X.ndim == 1 else w[:, None])])
    else: f = lambda X: X
    X = [f(V)] + [f(a) for a in at]; out = np.array(out); u = np.unique(out); mp = np.full(len(X[0]), -1); mp[u] = np.arange(len(u)); return [x[u] for x in X], mp[out], [(mp[a], mp[b]) for a, b in seg]
def chains(seg): # 線段串成折線
    nb = {}
    for a, b in seg: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    seen, res = set(), []
    for s in sorted(nb, key=lambda k: len(nb[k])):
        if s in seen: continue
        c = [s]; seen.add(s)
        while True:
            n = [x for x in nb[c[-1]] if x not in seen]
            if not n: break
            c.append(n[0]); seen.add(n[0])
        if len(c) > 4: res.append((c, len(nb[s]) == 2 and c[-1] in nb[s]))
    return res
def tree(V, T): return BVHTree.FromPolygons([Vector(v) for v in V], T.tolist())
meshes = {}
def put(name, V, T, nor=None, h=None, edge=None, uv=None):
    V = np.asarray(V, float); T = np.asarray(T, int).reshape(-1, 3); n = len(V); col = np.ones((n, 4)); col[:, 1] = .5 if h is None else np.clip(h, 0, 1); col[:, 2] = 1 if edge is None else np.clip(np.asarray(edge) / .1, 0, 1); col[:, 3] = rng.random()
    meshes.setdefault(name, []).append(dict(V=V, T=T, N=normals(V, T) if nor is None else nor, C=col, U=np.zeros((n, 2)) if uv is None else uv))
def grid(name, G, ref, closed=False, h=None, edge=None, uv=None): # G[列, 欄, 3]；ref 朝外的方向；closed 時最後一欄重複第一欄
    nv, nu = G.shape[:2]; i = np.arange(nv * nu).reshape(nv, nu); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); T = np.r_[np.c_[a, b, c], np.c_[a, c, d]]; V = G.reshape(-1, 3); N = normals(V, T)
    if closed: q = N.reshape(nv, nu, 3).copy(); q[:, 0] = q[:, -1] = nz(q[:, 0] + q[:, -1]); N = q.reshape(-1, 3)
    if (N * np.broadcast_to(ref, G.shape).reshape(-1, 3)).sum() < 0: N, T = -N, T[:, ::-1]
    f = lambda a: None if a is None else np.broadcast_to(a, (nv, nu)).ravel(); put(name, V, T, N, f(h), f(edge), None if uv is None else uv.reshape(-1, 2)); return V, T
def resample(p, n, closed=False):
    p = np.asarray(p, float); p = np.vstack([p, p[:1]]) if closed else p; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; q = np.linspace(0, s[-1], n + (1 if closed else 0)); r = np.stack([np.interp(q, s, p[:, k]) for k in range(3)], 1); return r[:-1] if closed else r
def tube(name, pts, r, closed=False, nor=None, flat=1, m=8): # 沿線掃出圓管（滾邊、鑲邊）；flat<1 時壓扁
    p = np.asarray(pts, float); n = len(p); t = nz(np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else nz(np.gradient(p, axis=0)); up = np.broadcast_to(V3(.13, .97, .2) if nor is None else nor, p.shape); a = nz(np.cross(t, up)); b = np.cross(a, t); r = np.broadcast_to(r, (n,)); G = np.zeros((n + closed, m + 1, 3)); ref = G.copy()
    for j in range(m + 1): q = j / m * math.tau; d = a * math.cos(q) + b * math.sin(q) * flat; ref[:n, j] = d; G[:n, j] = p + d * r[:, None]
    if closed: G[n] = G[0]; ref[n] = ref[0]
    grid(name, G, ref, True)
def smooth_line(p, n, closed):
    for _ in range(n): q = (np.roll(p, 1, 0) + p * 2 + np.roll(p, -1, 0)) / 4; p = q if closed else np.vstack([p[:1], q[1:-1], p[-1:]])
    return p
def piping(name, V, N, seg, r=.0022, sm_=6, flat=1):
    for c, cl in chains(seg):
        if len(c) < 8: continue
        L = np.linalg.norm(np.diff(V[c], axis=0), axis=1).sum(); n = max(12, int(L / .006)); p = smooth_line(resample(V[c], n, cl), sm_, cl); q = nz(smooth_line(resample(N[c], n, cl), sm_, cl)); tube(name, p, r, cl, q, flat)
def rounded(name, c, X, Y, Z, size, k=.35, n=14): # 圓角方塊：c 中心，X Y Z 三個軸，size 半徑
    u, v = np.meshgrid(np.linspace(0, math.tau, n * 4 + 1), np.linspace(-math.pi / 2, math.pi / 2, n * 2 + 1)); f = lambda a: np.sign(a) * np.abs(a) ** k; q = np.stack([f(np.cos(v)) * f(np.cos(u)) * size[0], f(np.sin(v)) * size[1], f(np.cos(v)) * f(np.sin(u)) * size[2]], -1)
    d = q[..., :1] * X + q[..., 1:2] * Y + q[..., 2:] * Z; grid(name, c + d, d, True)
wob = lambda p, f=1.: (np.sin(p[..., 0] * 23 * f + 1.3 * np.sin(p[..., 1] * 17 * f + 2)) + np.sin(p[..., 1] * 29 * f + 1.7 * np.sin(p[..., 2] * 19 * f + 1)) + np.sin(p[..., 2] * 31 * f + 1.1 * np.sin(p[..., 0] * 21 * f + 4))) / 3
fold = lambda a: 1 - np.abs(np.sin(a / 2)) ** .75 * 2 # 皺褶：尖的脊、寬的谷，-1～1
def cyl(tr, y, a, c=(0, 0), far=.6, last=None): # 從外往軸心打線，回傳半徑
    d = V3(math.sin(a), 0, math.cos(a)); h = tr.ray_cast(Vector(V3(c[0], y, c[1]) + d * far), Vector(-d), far)[3]; return far - h if h is not None else np.nan
def fill(R, closed=True): # 沒打中的地方用鄰居補
    for r in R:
        k = np.isnan(r)
        if k.any() and not k.all(): x = np.arange(len(r)); r[k] = np.interp(x[k], x[~k], r[~k], period=len(r) if closed else None)
    return R
def limb(tr, path, n, nu, a0=0, a1=math.tau, front=(0, 0, 1)): # 沿骨頭取截面：中心、朝外方向、半徑。角度 0 朝前，轉向 +X
    c = resample(path, n); t = nz(smooth_line(np.gradient(c, axis=0), 6, False)); X = nz(np.cross(np.broadcast_to(V3(*front), t.shape) * -1, t)); X *= np.sign((X * V3(1, 0, 0)).sum(1, keepdims=True)); F = nz(np.cross(X, t)); F *= np.sign((F * V3(*front)).sum(1, keepdims=True)); a = np.linspace(a0, a1, nu)
    D = X[:, None] * np.sin(a)[None, :, None] + F[:, None] * np.cos(a)[None, :, None]; R = np.full((n, nu), np.nan)
    for i in range(n):
        for j in range(nu): h = tr.ray_cast(Vector(c[i]), Vector(D[i, j]), .2)[3]; R[i, j] = h if h is not None else np.nan
    R = fill(R, a1 - a0 > 6.2)
    for _ in range(4): R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4; R = (np.roll(R[:, :-1], 1, 1) + 2 * R[:, :-1] + np.roll(R[:, :-1], -1, 1)) / 4 if a1 - a0 > 6.2 else R[:, :-1] if False else R; R = np.c_[R, R[:, :1]] if R.shape[1] == nu - 1 else R
    return c, D, R, a

# ---------- 軀幹：內衫、胸甲、外套上半 ----------
Pn = normals(P, T); torso = AW < .55; keep = (torso | ((AW < .93) & (P[:, 1] > 1.29))) & (P[:, 1] > .93) & (P[:, 1] < 1.56)
o2 = bpy.data.meshes.new('t'); tv, tt, tu = part(P, T, keep); o2.from_pydata(tv.tolist(), [], tt.tolist()); oo = bpy.data.objects.new('t', o2); bpy.context.collection.objects.link(oo); m = oo.modifiers.new('s', 'SUBSURF'); m.levels = 1; m.subdivision_type = 'SIMPLE'
bpy.context.view_layer.update(); q = oo.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); q.calc_loop_triangles(); TV = np.array([v.co[:] for v in q.vertices]); TT = np.array([t.vertices[:] for t in q.loop_triangles])
TV = smooth(TV, TT, 45, st(.95, .98, TV[:, 1]) * (1 - st(1.5, 1.54, TV[:, 1]))); TN = nz(smooth(normals(TV, TT), TT, 12)) # 抹掉胸肌、肚臍
SH = J['upperarm_l'][0]; WY = 1.035; log('肩膀', SH.round(3)) # WY 是腰帶高度
def armhole(V, d=0): ax = np.abs(V[:, 0]); return (SH[0] - .022 + d - .10 * np.clip(1.40 - V[:, 1], 0, .2)) - ax + 2 * np.clip(1.275 - V[:, 1], 0, .1) # 正的在身體側
def shell(off, *fields, extra=0, trim=None, name='cloth_blue', pipe=.0024, h=None):
    V = TV + TN * (off + extra)[:, None] if np.ndim(off + extra) else TV + TN * (off + extra); F = [f(TV) for f in fields]; H = np.full(len(V), .5) if h is None else h; Nn = TN; tt = TT; segs = []
    for i in range(len(F)):
        L = [H, Nn] + F; (V, *L), tt, seg = clip(V, tt, F[i], *L); H, Nn, F = L[0], L[1], L[2:]; piping(trim, V, nz(Nn), seg, pipe) if trim and i in PIPE else None
    put(name, V, tt, None, H, F[EDGE] if PIPE else None); return V, tt
y_ = lambda V: V[:, 1]; ax_ = lambda V: np.abs(V[:, 0]); front_ = lambda V: np.where(V[:, 2] > -.01, 1, -1)
EDGE = 0; PIPE = (); shell(.004, lambda V: y_(V) - .96, lambda V: 1.505 - y_(V), name='cloth_dark')
# 胸甲：中線一道稜、胸口微凸、下緣收尖
tv = TV; ridge = .008 * np.exp(-np.sqrt(ax_(tv) ** 2 + .003 ** 2) / .022) * st(1.05, 1.12, y_(tv)) * (1 - st(1.30, 1.37, y_(tv))); chest = .007 * bump(y_(tv), 1.255, .075) * bump(ax_(tv), .055, .06)
groove = -.0028 * bump(np.abs(y_(tv) - 1.135 - .32 * ax_(tv)), 0, .0035) - .0028 * bump(np.abs(y_(tv) - 1.165 - .32 * ax_(tv)), 0, .0035)
PIPE = (0, 1); PV, PT = shell(.0125, lambda V: np.where(V[:, 2] > 0, 1.375 - .28 * np.clip(.075 - ax_(V), 0, 1) - y_(V), -1), lambda V: y_(V) - 1.045 + .0 * ax_(V), lambda V: .150 - ax_(V), extra=(ridge + chest) * (tv[:, 2] > 0), trim='gold', name='steel', pipe=.0034, h=.5 + ridge * 25)
# 外套上半：前面敞開露出胸甲，腰部被腰帶束出皺褶
ang = np.arctan2(tv[:, 0], tv[:, 2]); wr = fold(ang * 26 + 2.4 * wob(tv)) * np.exp(-np.abs(y_(tv) - WY) / .055) * .0035 + .0022 * fold((y_(tv) * 60 - ax_(tv) * 55) + 2 * wob(tv, .6)) * bump(ax_(tv), .165, .035) * bump(y_(tv), 1.27, .06)
XF = lambda y: np.interp(y, [.95, 1.04, 1.12, 1.25, 1.36, 1.42, 1.5], [.074, .076, .086, .102, .100, .092, .080]) # 前襟離中線多遠
PIPE = (2, 3); EDGE = 2; CV, CT = shell(.0205, lambda V: y_(V) - WY + .02, lambda V: np.where(V[:, 1] > 1.38, np.hypot(V[:, 0], V[:, 2]) - .078, .1), lambda V: np.where(V[:, 2] > -.02, ax_(V) - XF(y_(V)), .1), lambda V: armhole(V, .004), extra=wr + .007 * np.exp(-np.clip(y_(tv) - WY - .02, 0, 1) / .025), trim='gold', h=.5 + wr * 110)
pt = tree(PV, PT)
for y0, k_, x1 in ((1.115, .42, .112), (1.140, .42, .112), (1.300, -.30, .080)): # 胸甲上的金線：打線貼到表面
    for sg in (1, -1):
        q = [pt.ray_cast(Vector((sg * x, y0 + k_ * x, 1)), Vector((0, 0, -1)))[:2] for x in np.linspace(.004, x1, 40)]; q = [(np.array(a), np.array(b)) for a, b in q if a is not None]; tube('gold', np.array([a + b * .0004 for a, b in q]), .0019 * np.minimum(1, np.linspace(6, .3, len(q))), False, np.array([b for _, b in q]), .7)
log('軀幹完成')

# ---------- 外套下擺：左右兩片，前面敞開、後面開衩 ----------
body = tree(P, T[(AW[T] < .5).all(1)]); coat = tree(CV, CT); plate = tree(PV, PT); HEM = .50
def hang(y0, y1, n, a, flare): # 從腰往下垂的半徑：貼著臀部，之後只會往外不會往內
    ys = np.linspace(y0, y1, n); R = np.zeros((n, len(a))); r0 = np.nan_to_num(np.array([np.nanmax([cyl(coat, WY + d, q) for d in (-.01, 0, .01)] + [cyl(body, WY, q) + .02]) for q in a]))
    for i, y in enumerate(ys):
        b = np.array([cyl(body, y, q) for q in a]); b = np.nan_to_num(b, nan=0) + .024; prev = r0 - .003 if i == 0 else R[i - 1] + (y0 - y1) / n * flare(ys[i]); R[i] = np.maximum(prev, np.minimum(b, .30))
    for _ in range(14): R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4; R[:, 1:-1] = (R[:, :-2] + 2 * R[:, 1:-1] + R[:, 2:]) / 4
    return ys, R
SK = []
for sg in (1, -1):
    nu, nv = 150, 90; u = np.linspace(0, 1, nu); ys0 = np.linspace(WY + .012, HEM, nv); af = np.linspace(.62, .80, nv); ab = np.linspace(math.pi - .004, math.pi - .10, nv) * 1.0
    am = np.linspace(.62, math.pi, 60); ys, R0 = hang(WY + .012, HEM, nv, am * sg, lambda y: .16 + .10 * st(.9, .6, y)); G = np.zeros((nv, nu, 3)); H = np.zeros((nv, nu)); E = np.zeros((nv, nu)); UV = np.zeros((nv, nu, 2))
    for i in range(nv):
        t = i / (nv - 1); a = af[i] + (ab[i] - af[i]) * u; k = st(0, .75, t); ph = a * 8.5 + .9 * np.sin(a * 2.3 + sg) + .5 * t * np.sin(a * 3 + 1); f = .62 * np.cos(ph) + .30 * np.cos(ph * 1.9 + 1.1 + sg * .6) + .15 * np.cos(ph * 3.3 + .5 * t)
        pl = fold(a * 24 + 2 * np.sin(a * 5)) * .0028 * math.exp(-t / .10); r = np.interp(a, am, R0[i]) + .021 * k * f + pl; y = ys[i] - .012 * math.sin(t * 3.1) * 0 + (.018 * (1 - np.sin(np.clip(u, 0, 1) * math.pi)) * t)
        G[i] = np.stack([sg * np.sin(a) * r, y, np.cos(a) * r], 1); H[i] = .5 + .42 * f * k + pl * 90; arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[i], axis=0), axis=1))]; E[i] = np.minimum(np.minimum(arc, arc[-1] - arc if t > .3 else 9), (1 - t) * (WY - HEM)); UV[i] = np.stack([arc, np.full(nu, (1 - t) * (WY - HEM))], 1)
    V, tt = grid('cloth_blue', G, G * [1, 0, 1], False, H, E, UV); SK.append((V, tt))
    b0 = int(nv * .3); path = np.vstack([G[2:, 0], G[-1, 1:-1], G[b0:, -1][::-1]]); out = nz(np.vstack([G[2:, 0], G[-1, 1:-1], G[b0:, -1][::-1]]) * [1, 0, 1]); L = np.linalg.norm(np.diff(path, axis=0), axis=1).sum(); n = int(L / .008); tube('gold', smooth_line(resample(path, n), 1, False), .0024, False, nz(resample(out, n)))
skV = np.concatenate([SK[0][0], SK[1][0]]); skT = np.concatenate([SK[0][1], SK[1][1] + len(SK[0][0])]); skirt = tree(skV, skT)

# ---------- 褲子 ----------
leg = torso & (P[:, 1] < 1.0) & (P[:, 1] > .36); LV, LT, _ = part(P, T, leg); LV = smooth(LV, LT, 14); LN = normals(LV, LT)
KN = J['calf_l'][0]; sx = np.sign(LV[:, 0]); la = np.arctan2(LV[:, 0] * sx - KN[0], LV[:, 2]); w = fold(LV[:, 1] * 100 + 1.6 * np.sin(la * 2 + sx) + 2.2 * wob(LV, .8)); am_ = .0032 * bump(LV[:, 1], KN[1] + .015, .06) + .004 * bump(LV[:, 1], .90, .05) * (LV[:, 2] > 0) + .0012
put('cloth_dark', LV + LN * (.006 + am_ * w)[:, None], LT, None, .5 + w * am_ * 85)

# ---------- 前襟：腰帶下垂的紅布 ----------
nv, nu = 80, 50; ys = np.linspace(WY - .012, .56, nv); u = np.linspace(-1, 1, nu); zf = np.array([max(cyl(body, y, a) * math.cos(a) for a in np.linspace(-.45, .45, 9) if not np.isnan(cyl(body, y, a))) if any(not np.isnan(cyl(body, y, a)) for a in np.linspace(-.45, .45, 9)) else 0 for y in ys]) + .018
zf[0] = max(zf[0], cyl(plate, WY + .02, 0) + .004); zf = np.maximum.accumulate(zf * 1.0) if False else np.maximum(zf, np.interp(ys, [.56, WY], [zf.max() - .012, zf[0]]))
for _ in range(20): zf[1:-1] = (zf[:-2] + 2 * zf[1:-1] + zf[2:]) / 4
G = np.zeros((nv, nu, 3)); H = np.zeros((nv, nu)); E = np.zeros((nv, nu)); UV = np.zeros((nv, nu, 2))
for i in range(nv):
    t = i / (nv - 1); w = .050 + .036 * t; f = np.cos(u * 4.4 + .5) * .6 + np.cos(u * 8 + 1.5) * .25; y = ys[i] + .035 * np.abs(u) * t ** 3; G[i] = np.stack([u * w, y, zf[i] + .008 * f * st(.05, .8, t) - .05 * (u * w / .1) ** 2 * .6], 1); H[i] = .5 + .35 * f * st(.05, .8, t); E[i] = np.minimum((1 - np.abs(u)) * w, (1 - t) * (WY - .56)); UV[i] = np.stack([u * w, np.full(nu, (1 - t) * (WY - .56))], 1)
grid('cloth_red', G, V3(0, 0, 1), False, H, E, UV); path = np.vstack([G[:, 0], G[-1, 1:-1], G[::-1, -1]]); tube('gold', resample(path, 170), .0022, False, V3(0, 0, 1))

# ---------- 腰帶、扣環、斜皮帶、腰包 ----------
allV = np.concatenate([CV, PV, skV]); allT = np.concatenate([CT, PT + len(CV), skT + len(CV) + len(PV)]); outer = tree(allV, allT)
def fit(a, tr, yf, ds): # 一圈的半徑：量底下最外層的衣服，再順過
    R = np.array([np.nanmax([cyl(tr, yf(q) + d, q) for d in ds] + [0]) for q in a]); R = fill(np.where(R <= .01, np.nan, R)[None])[0]
    for _ in range(3): R = np.maximum(R, np.r_[np.maximum(np.roll(R[:-1], 1), np.roll(R[:-1], -1)), R[0]] * .997)
    for _ in range(30): q = (np.roll(R[:-1], 1) + 2 * R[:-1] + np.roll(R[:-1], -1)) / 4; R = np.r_[q, q[0]]
    return R
def ring(yf, hw, off, name, na=140, tr=outer, h=.0045, a0=0, a1=math.tau):
    a = np.linspace(a0, a1, na); Rs = [fit(a, tr, yf, np.linspace(p, p + hw * .8, 4)) for p in (-hw, hw * .2)]; R = (Rs[0] + Rs[1]) / 2
    prof = [(-1, -.5), (-1, .55), (-.88, 1), (-.72, .9), (.72, .9), (.88, 1), (1, .55), (1, -.5)]; G = np.zeros((len(prof), na, 3)); ref = G.copy(); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); y = np.array([yf(q) for q in a])
    for i, (v, o_) in enumerate(prof): G[i] = d * (Rs[0] + (Rs[1] - Rs[0]) * np.clip(v * .8 + .5, 0, 1) + off + h * o_)[:, None] + np.stack([0 * a, y + v * hw, 0 * a], 1); ref[i] = d + V3(0, v * .5, 0)
    grid(name, G, ref, True, None, np.array([0, .001, .003, .006, .006, .003, .001, 0])[:, None]); return a, R + off, y, (Rs[0][0] + off, Rs[1][0] + off)
*_, zb = ring(lambda a: WY, .024, .003, 'leather'); bz = lambda y: zb[0] + (zb[1] - zb[0]) * np.clip((y - WY) / .024 * .8 + .5, 0, 1) + .0045 # 腰帶上窄下寬，扣環跟著斜
for r_, w_, h_ in ((.0032, .030, .027),): # 方形扣環＋扣針
    k = .3; q = np.linspace(0, math.tau, 72, endpoint=False); f = lambda a: np.sign(a) * np.abs(a) ** k; tube('gold', np.stack([f(np.cos(q)) * w_, WY + f(np.sin(q)) * h_, bz(WY + f(np.sin(q)) * h_) + .003 - .6 * (f(np.cos(q)) * w_) ** 2 / .1], 1), r_, True, V3(0, 0, 1)); tube('gold', [(-.03, WY, bz(WY) + .003), (0, WY, bz(WY) + .005), (.028, WY, bz(WY) + .0035)], .0026)
hip = lambda a: .945 - .062 * math.sin(a - .15); ah, RH, yh, _ = ring(hip, .0155, .004, 'leather') # 從左腰斜到右臀
at = lambda a, ra: V3(math.sin(a) * ra, 0, math.cos(a) * ra)
def on_hip(a): return float(np.interp(a % math.tau, ah, RH)), hip(a)
for a0, s_ in ((1.28, (.040, .046, .021)), (1.86, (.031, .038, .018))): # 腰包：包身、翻蓋、扣子
    r_, y0 = on_hip(a0); Z = nz(at(a0, 1)); X = np.cross(V3(0, 1, 0), Z); c = Z * (r_ + s_[2] + .003) + V3(0, y0 - s_[1] * .72, 0); rounded('leather', c, X, V3(0, 1, 0), Z, s_, .42); rounded('leather', c + V3(0, s_[1] * .42, 0) + Z * .0035, X, V3(0, 1, 0), Z, (s_[0] * 1.06, s_[1] * .64, s_[2] * 1.06), .38); rounded('gold', c + V3(0, -s_[1] * .02, 0) + Z * (s_[2] * 1.06 + .004), X, V3(0, 1, 0), Z, (.0065, .0065, .0035), .8, 6)
log('腰部完成')

# ---------- 手臂：袖子、護腕、肩甲、手套 ----------
for s, sg in (('l', 1), ('r', -1)):
    A, B_, W_ = J['upperarm_' + s][0], J['lowerarm_' + s][0], J['hand_' + s][0]; arm = tree(P, T[((AW[T] > .35) & (P[T][:, :, 0] * sg > 0)).all(1)]); d1, d2 = nz(B_ - A), nz(W_ - B_)
    bend = [B_ + (A - B_) * k for k in (1, .8, .6, .4, .2)] + [B_ * .92 + (A + W_) * .04] + [B_ + (W_ - B_) * k for k in (.2, .4, .6, .8, 1)]
    c, D, R, a = limb(arm, bend, 110, 73); v = np.linspace(0, 1, 110)[:, None]; L = np.linalg.norm(W_ - B_) + np.linalg.norm(B_ - A); e = np.linalg.norm(B_ - A) / L; q = v * L
    w = fold(q * 135 + 2.6 * np.sin(a + sg * .7)[None] + 1.8 * np.sin(q * 31 + 2 * a[None])) * .6 + .5 * np.sin(q * 58 + 3 * np.sin(a[None] - q * 9)); am_ = (.0042 * bump(v, e, .11) + .0012) * (.55 + .45 * np.cos(a[None] - q * 14 + sg)); tuck = 1 - st(e + (1 - e) * .17, e + (1 - e) * .24, v); grid('cloth_dark', c[:, None] + D * (R * (.9 + .1 * tuck) + .0085 * tuck + am_ * w * tuck)[..., None], D, True, .5 + w * am_ * 85)
    # 護腕：皮製，外側一片鋼板，兩道皮帶
    n = 60; c, D, R, a = limb(arm, [B_ + (W_ - B_) * k for k in (.16, .5, .97)], n, 81); v = np.linspace(0, 1, n); R = R * .35 + np.linspace(R[:12].mean(), R[-8:].mean(), n)[:, None] * .65; off = .011 + .010 * np.exp(-v / .10) + .005 * np.exp(-(1 - v) / .07); base_r = R + off[:, None]
    grid('leather', c[:, None] + D * base_r[..., None], D, True, None, np.minimum(v, 1 - v)[:, None] * .2)
    for i in (0, n - 1): tube('gold', (c[i] + D[i, :-1] * base_r[i, :-1, None]), .0036, True, nz(c[-1] - c[0]))
    mid = math.pi / 2 * sg; hw = .95 - .25 * v; uu = np.linspace(-1, 1, 41); i0, i1 = 5, n - 6; idx = np.arange(i0, i1); X, F = D[:, 20] if False else None, None
    dirs = lambda i, ang_: D[i][0] * math.cos(ang_) + D[i][20] * math.sin(ang_) # 角度 0 朝前、90 度朝 +X
    rr_ = lambda i, ang_: float(np.interp(ang_ % math.tau, a, base_r[i])); G = np.array([[c[i] + dirs(i, mid + k * hw[i]) * (rr_(i, mid + k * hw[i]) + .004 + .006 * math.exp(-abs(k) / .10)) for k in uu] for i in idx]); ref = np.array([[dirs(i, mid + k * hw[i]) for k in uu] for i in idx])
    grid('steel', G, ref, False, .5 + .3 * np.exp(-np.abs(uu) / .1)[None], .05); pr = np.vstack([G[:, 0], G[-1, 1:], G[::-1, -1][1:], G[0, ::-1][1:-1]]); tube('gold', resample(pr, 150, True), .0026, True, np.broadcast_to(nz(D[30, 20] * sg), (150, 3)))
    for k in (.30, .72):
        i = int(k * n); G = np.array([c[i + j][None] + D[i + j] * (base_r[i + j] + .0065 + (.0 if abs(j) < 3 else -.004))[:, None] for j in (-3, -2, 0, 2, 3)]); G = G + (D[i] * sg * 0); Dk = np.broadcast_to(D[i], G.shape); G = G + Dk * (.0055 * np.exp(-((((a - mid + math.pi) % math.tau) - math.pi) / 1.0) ** 4))[None, :, None]; grid('leather', G, Dk, True, None, np.array([0, .003, .006, .003, 0])[:, None])
    # 肩甲：圓頂＋兩片往下疊的甲片，每片下緣鑲金邊
    pole = nz(V3(sg * .76, .65, .02)); up = nz(V3(-sg * .65, .76, 0)); fz = V3(0, 0, 1); C0 = A + V3(-sg * .020, -.010, -.002); sz = V3(.086, .088, .092); nt, na = 46, 97; ph = np.linspace(0, math.tau, na); G = np.zeros((nt, na, 3)); H = np.zeros((nt, na))
    for i in range(nt):
        for j in range(na):
            tm = 1.72 - .34 * max(0, math.cos(ph[j])) + .02 * math.cos(ph[j] * 2); th = tm * i / (nt - 1); f = i / (nt - 1); d = pole * math.cos(th) + (up * math.cos(ph[j]) + fz * math.sin(ph[j])) * math.sin(th); rib = math.exp(-(math.sin(ph[j]) * math.sin(th) / .05) ** 2); G[i, j] = C0 + d * sz * (1 + .055 * math.exp(-(1 - f) / .07) + .05 * rib * st(.0, .3, f) * (math.cos(ph[j]) < 0) + .012 * bump(f, .72, .02)); H[i, j] = .5 + .35 * rib - .3 * bump(f, .69, .02)
    ref = G - C0; grid('steel', G, ref, True, H, (np.linspace(1, 0, nt) * .15)[:, None]); tube('gold', G[-1, :-1], .0040, True, nz(ref[-1, :-1]))
    for lo, hi, o_, aw_ in ((.026, .108, .0175, 1.75), (.092, .150, .0115, 1.6)):
        nn = 16; c, D, R, a = limb(arm, [A + d1 * k for k in np.linspace(lo, hi, 4)], nn, 81); RM = R.mean(1).mean() * .6 + R.mean(0)[None] * .4; k = np.linspace(-1, 1, 71); G = np.zeros((nn, 71, 3)); ref = G.copy()
        for i in range(nn):
            v = i / (nn - 1)
            for j in range(71): q = mid + k[j] * aw_; d = D[i][0] * math.cos(q) + D[i][20] * math.sin(q); G[i, j] = c[i] + d * (float(np.interp(q % math.tau, a, RM[0])) + o_ + .007 * v ** 2 + .004 * math.exp(-abs(k[j]) / .05)) - d1 * .012 * (1 - abs(k[j])) * 0 + d1 * .012 * (1 - k[j] ** 2) * v; ref[i, j] = d
        grid('steel', G, ref, False, .5 + .3 * np.exp(-np.abs(k) / .05)[None], (np.linspace(1, 0, nn) * .05)[:, None]); tube('gold', np.vstack([G[:, 0], G[-1, 1:-1], G[::-1, -1]])[::1], .0030, False, nz(np.vstack([ref[:, 0], ref[-1, 1:-1], ref[::-1, -1]])))
    hv, ht, _ = part(P, T, (((P - W_) @ d2) > -.035) & (AW > .5) & (P[:, 0] * sg > 0)); hv = smooth(hv, ht, 3); hn = normals(hv, ht); dist = (hv - W_) @ d2; q = .0025 + .0012 * fold(dist * 420 + 2 * wob(hv)) * bump(dist, .0, .025); put('glove', hv + hn * q[:, None], ht, None, .5 + (q - .0025) * 200)
log('手臂完成')

# ---------- 靴子 ----------
for s, sg in (('l', 1), ('r', -1)):
    K, F_, B2 = J['calf_' + s][0], J['foot_' + s][0], J['ball_' + s][0]; side = (P[:, 0] * sg > 0) & torso; lt = tree(P, T[(side[T] & (P[T][:, :, 1] < .56)).all(1)])
    fv, ft, _ = part(P, T, side & (P[:, 1] < .19)); fv = fv + normals(fv, ft) * .009; mm = bpy.data.meshes.new('f'); mm.from_pydata(fv.tolist(), [], ft.tolist()); fo = bpy.data.objects.new('f', mm); bpy.context.collection.objects.link(fo)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(mm); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary]); bm.to_mesh(mm); bm.free() # 封口，重新網格化才有內外
    r = fo.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .0055; bpy.context.view_layer.update(); q = fo.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); q.calc_loop_triangles(); fv = np.array([v.co[:] for v in q.vertices]); ft = np.array([t.vertices[:] for t in q.loop_triangles])
    fv = smooth(fv, ft, 40, 1 - .8 * st(.1, .17, fv[:, 1])); fn_ = normals(fv, ft); fv += fn_ * .004; fv[:, 1] = np.maximum(fv[:, 1], -.004); z0, z1 = fv[:, 2].min(), fv[:, 2].max(); cx = fv[:, 0].mean(); w = fold(fv[:, 1] * 190 + fv[:, 2] * 90 + 1.5 * wob(fv)) * .0028 * bump(fv[:, 1], .095, .035) * st(z0 + .02, z0 + .09, fv[:, 2])
    put('leather', fv + fn_ * w[:, None], ft, None, .5 + w * 100)
    q = np.linspace(0, math.tau, 121)[:-1]; ctr = V3(cx, 0, (z0 + z1) / 2); low = fv[fv[:, 1] < .035] - ctr; o_ = np.array([(low @ V3(math.sin(b), 0, math.cos(b))).max() for b in q]); dd = np.stack([np.sin(q), 0 * q, np.cos(q)], 1) # 鞋底：用支撐線求出外框
    dq = q[1]; tan = np.stack([np.cos(q), 0 * q, -np.sin(q)], 1); rim_ = ctr + dd * (o_ + .0045)[:, None] + tan * ((np.roll(o_, -1) - np.roll(o_, 1)) / (2 * dq))[:, None]; rim_ = np.vstack([rim_, rim_[:1]]); cc = ctr
    rows = []
    for y, k in ((.012, .93), (.012, 1.0), (.004, 1.012), (GROUND + .003, 1.0), (GROUND, .97), (GROUND, .05)): r_ = cc + (rim_ - cc) * k; r_[:, 1] = y; rows.append(r_)
    G = np.array(rows); arch = bump(G[..., 2], z0 + .105, .028) * (G[..., 1] < 0); G[..., 1] += arch * .010; grid('sole', G, (G - cc) + V3(0, 0, 0), True)
    n = 90; top = .475; pth = [K + (F_ - K) * k + V3(0, 0, 0) for k in np.linspace((K[1] - top) / (K[1] - F_[1]), 1.0, 6)]; c, D, R, a = limb(lt, pth, n, 81); v = np.linspace(0, 1, n)[:, None]; w = fold(v * 78 + 1.6 * np.sin(a * 1.0 + sg)[None] + 1.2 * np.sin(v * 21 + 2 * a[None])); am_ = .0045 * bump(v, .90, .09) + .0010; base_r = R + .013 + am_ * w + .006 * np.exp(-v / .05)
    grid('leather', c[:, None] + D * base_r[..., None], D, True, .5 + w * am_ * 70, v * .37); bt = lambda i, o__: c[i][None] + D[i] * (base_r[i].mean() * .5 + base_r[i] * .5 + o__)[:, None]
    m_ = 14; G = np.array([bt(max(0, int(m_ * f)), g_) + V3(0, .0, 0) for f, g_ in ((.0, .001), (.0, .009), (.25, .0125), (.8, .0125), (1.35, .010), (1.4, .001))]); dip = np.cos(a)[None, :, None] * V3(0, .012, 0); G = G + dip; grid('leather', G, D[:6], True, None, np.array([0, .001, .008, .008, .001, 0])[:, None]); tube('gold', G[1, :-1], .0028, True, V3(0, 1, 0)); tube('gold', G[4, :-1], .0022, True, V3(0, 1, 0)) # 靴口翻邊
    for k in (.40, .74):
        i = int(k * n); G = np.array([bt(i + j, o__) for j, o__ in ((-3, .001), (-3, .0055), (0, .007), (3, .0055), (3, .001))]); grid('strap', G, np.broadcast_to(D[i], G.shape), True, None, np.array([0, .001, .006, .001, 0])[:, None]); j = 12 if sg > 0 else 68; Z = D[i, j]; Y = nz(c[i - 3] - c[i + 3]); X = np.cross(Y, Z); p0 = G[2, j]; q = np.linspace(0, math.tau, 40, endpoint=False); f = lambda a: np.sign(a) * np.abs(a) ** .35; tube('gold', p0 + X * (f(np.cos(q)) * .0125)[:, None] + Y * (f(np.sin(q)) * .0125)[:, None] + Z * .003, .0020, True, Z)
log('靴子完成')

# ---------- 圍巾：繞頸三圈，背後兩條尾巴 ----------
def scarf(rx, rz, y, dip, zc, hh, th, seed, tilt=0): # 圍一圈：截面是扁的，上面有沿著走的皺褶
    na, m = 160, 40; a = np.linspace(0, math.tau, na); b = np.linspace(0, math.tau, m + 1); G = np.zeros((m + 1, na, 3)); ref = G.copy(); H = np.zeros((m + 1, na)); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); fr = .5 + .5 * np.cos(a); R = 1 / np.sqrt((np.sin(a) / rx) ** 2 + (np.cos(a) / rz) ** 2)
    cen = d * R[:, None] + np.stack([0 * a, y - dip * fr ** 1.6 + tilt * np.sin(a) + .004 * np.sin(a * 3 + seed), zc + 0 * a], 1); wd = 1 + .14 * np.sin(a * 2 + seed) + .08 * np.sin(a * 5 + seed * 2)
    for i in range(m + 1):
        p = b[i] * 5 + 1.1 * np.sin(a * 2 + seed) + .9 * np.sin(a * 3.0 + seed * 1.7); f = fold(p) * .6 + .3 * np.sin(b[i] * 3 + a * 2 + seed); q = 1 + .16 * f; sn = math.sin(b[i]); e = d * math.cos(b[i]) * th + V3(0, 1, 0) * np.sign(sn) * abs(sn) ** .8 * hh; e = e * (wd * q)[:, None]; e = e - d * (.35 * np.maximum(0, e[:, 1:2]) ) + d * (.30 * np.maximum(0, -e[:, 1:2])); G[i] = cen + e; ref[i] = d * math.cos(b[i]) + V3(0, math.sin(b[i]), 0); H[i] = .5 + .38 * f
    G2, r2, H2 = np.swapaxes(G, 0, 1), np.swapaxes(ref, 0, 1), H.T; grid('cloth_red', G2, r2, True, H2, None, np.zeros((na, m + 1, 2)) + 9)
scarf(.120, .106, 1.456, .036, .008, .034, .025, 1.0, .004); scarf(.103, .094, 1.494, .030, .012, .032, .024, 2.6, -.006); scarf(.084, .082, 1.524, .022, .014, .026, .021, 4.4, .004)
back = lambda y, x: -float(np.nan_to_num(max([cyl(outer, y, math.pi + math.asin(max(-1, min(1, -x / .16)))) for _ in (0,)] + [0]), nan=.13))
for x0, x1, L, w0, seed, o_ in ((.035, .085, .46, .036, 0.4, .014), (-.02, .012, .56, .040, 2.0, .020)):
    nv, nu = 90, 30; u = np.linspace(-1, 1, nu); G = np.zeros((nv, nu, 3)); H = np.zeros((nv, nu)); E = H.copy(); UV = np.zeros((nv, nu, 2)); zs = np.array([min(back(1.47 - L * i / (nv - 1), x0 + (x1 - x0) * i / (nv - 1)), -.09) for i in range(nv)]); zs = np.minimum(zs, np.interp(np.arange(nv), [0, nv - 1], [-.112, zs[int(nv * .3):].min() + .035]))
    for _ in range(30): zs[1:-1] = (zs[:-2] + 2 * zs[1:-1] + zs[2:]) / 4
    for i in range(nv):
        t = i / (nv - 1); w = w0 * (.62 + .5 * st(0, .5, t)); f = np.cos(u * 5.5 + seed + 2 * t) * .6 + np.cos(u * 10 + 3 * t + seed) * .3; cx = x0 + (x1 - x0) * t + .010 * math.sin(t * 6 + seed) * t; G[i] = np.stack([cx + u * w, 1.485 - L * t - .010 * u * t, zs[i] - o_ + .034 * math.exp(-t / .05) - .016 * t * t - .010 * math.sin(t * 7 + seed) * t + .0065 * f * (.5 + .6 * (1 - t))], 1); H[i] = .5 + .4 * f; E[i] = 1; UV[i] = np.stack([np.full(nu, 9), np.full(nu, (1 - t) * L)], 1)
    grid('cloth_red', G, V3(0, 0, -1), False, H, E, UV); tube('cloth_red', np.vstack([G[:, 0], G[-1, 1:-1], G[::-1, -1]]), .0016)
log('圍巾完成', sum(len(q['T']) for m in meshes.values() for q in m), '三角形')

# ---------- 遮蔽：往外半球打線，越近的遮越多 ----------
AV, AT, b = [], [], 0
for m in meshes.values():
    for q in m: AV.append(q['V']); AT.append(q['T'] + b); b += len(q['V'])
AV = np.concatenate(AV); AT = np.concatenate(AT)
if not FAST:
    occ = tree(AV, AT); K = 9; dr = [(math.cos(i * 2.39996) * math.sqrt(1 - z * z), math.sin(i * 2.39996) * math.sqrt(1 - z * z), z) for i in range(K) for z in [1 - (i + .5) / K * .92]]; sw = sum(d[2] for d in dr); ray = occ.ray_cast
    for m in meshes.values():
        for q in m:
            N = nz(q['N']); X = nz(np.cross(N, np.where(np.abs(N[:, 1:2]) < .9, V3(0, 1, 0), V3(1, 0, 0)))); Y = np.cross(N, X); O = q['V'] + N * .0012; ao = np.zeros(len(O)); ov = [Vector(p) for p in O]
            for d in dr:
                D = X * d[0] + Y * d[1] + N * d[2]
                for i, p in enumerate(ov):
                    h = ray(p, D[i], .09)[3]
                    if h is not None: ao[i] += d[2] * (1 - h / .09)
            q['C'][:, 0] = smooth(1 - ao[:, None] / sw, q['T'], 3)[:, 0]
    log('遮蔽完成')

# ---------- 輸出 GLB ----------
buf = bytearray(); views, acc, gm, nodes = [], [], [], []
def push(a, typ, comp, mm=False):
    views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes)); buf.extend(a.tobytes()); buf.extend(b'\0' * (-len(buf) % 4)); acc.append(dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=typ, **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if mm else {}))); return len(acc) - 1
f4 = lambda a: np.asarray(a, np.float32)
for n, m in meshes.items():
    b, I = 0, []
    for q in m: I.append(q['T'] + b); b += len(q['V'])
    cat = lambda k: f4(np.concatenate([q[k] for q in m])); at_ = dict(POSITION=push(cat('V'), 'VEC3', 5126, True), NORMAL=push(cat('N'), 'VEC3', 5126), COLOR_0=push(cat('C'), 'VEC4', 5126), TEXCOORD_0=push(cat('U'), 'VEC2', 5126)); gm.append(dict(name=n, primitives=[dict(attributes=at_, indices=push(np.concatenate(I).astype(np.uint32).ravel(), 'SCALAR', 5125))])); nodes.append(dict(name=n, mesh=len(gm) - 1))
js = json.dumps(dict(asset=dict(version='2.0', generator='tower hero_outfit'), scene=0, scenes=[dict(nodes=list(range(len(nodes))), extras=dict(ground=GROUND, belt=WY, head=dict(scale=1.22, pivot=[0, 1.50, .012], drop=.012)))], nodes=nodes, meshes=gm, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))])).encode(); js += b' ' * (-len(js) % 4)
with open(OUT, 'wb') as f: f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(buf), len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf)
log('完成', OUT, f'{os.path.getsize(OUT) / 1e6:.1f} MB', {k: sum(len(q['T']) for q in m) for k, m in meshes.items()})
