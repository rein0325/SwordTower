"""主角的臉・柔光細緻版（MPFB 人體＋細分法線＋髮片），輸出 public/models/hero_soft.glb。
用法：bash scripts/character/blender/run.sh hero_soft.py [-- --style=anime]（加上去是動漫比例版，輸出 hero_anime.glb）
座標和 hero_face.py 相同：Y 朝上、面向 +Z、左手 +X。給 tools/soft-material.js 的資料：
COLOR_0：皮膚 r 凹縫 g 大範圍遮蔽 b 嘴唇 a 頭皮；頭髮 r 離頭皮的高度 g 隨機 b 沿髮絲位置；線條 a 是透明度
_SM：皮膚是抹平的法線（柔光用），頭髮是髮絲方向
"""
import bpy, bmesh, sys, os, json, struct, math, random, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.locationservice import LocationService

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hero_spec import HERO, create # 長相改這裡面的 HERO

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ANIME = '--style=anime' in argv # 動漫比例版：大眼、小鼻小嘴、尖下巴、實體髮束
OUT = os.path.join(ROOT, 'public', 'models', 'hero_anime.glb' if ANIME else 'hero_soft.glb')
DATA = LocationService.get_user_data()
t0 = time.time(); log = lambda *a: print(f'>[{time.time() - t0:5.1f}s]', *a, flush=True)

GX, GY, JAW, MOUTH, NOSE, LIPH = (1.47, 1.86, .02, .72, .86, .2) if ANIME else (1.22, 1.22, .05, .9, .9, .2) # 眼睛放大、下顎收窄、嘴巴和鼻翼縮小

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
base = create(log)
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
# 眼睛放大：眼睛周圍的皮膚一起往外撐，眼球同比例
for sg in (1, -1):
    dx, dy = P[:, 0] - sg * EC[0], P[:, 1] - EY; r = np.clip((np.hypot(dx * .8, dy) - .011) / .034, 0, 1) if ANIME else 0; k = ((1 - r * r * (3 - 2 * r)) * np.clip(P[:, 0] * sg / .015, 0, 1) if ANIME else np.exp(-(dx ** 2 + dy ** 2) / .023 ** 2)) * (P[:, 2] > EZ - .02); P[:, 0] += dx * k * (GX - 1); P[:, 1] += dy * k * (GY - 1)
st = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
P[:, 0] *= 1 - JAW * st(EY - .03, EY - .09, P[:, 1]) * (1 - st(EY - .125, EY - .17, P[:, 1])) * st(EZ - .11, EZ - .06, P[:, 2])
LV = P[lipv > 0]; my = (LV[:, 1].max() + LV[:, 1].min()) / 2; k = np.exp(-(P[:, 0] ** 2 + (P[:, 1] - my) ** 2) / .03 ** 2) * (P[:, 2] > EZ - .015)
P[:, 0] *= 1 - (1 - MOUTH) * k; P[:, 1] = my + (P[:, 1] - my) * (1 - LIPH * k) # 嘴唇壓薄
P[:, 0] *= 1 - (1 - NOSE) * np.exp(-(P[:, 0] / .02) ** 2 - ((P[:, 1] - EY + .042) / .016) ** 2) * (P[:, 2] > EZ)
if ANIME: # 抹平嘴唇和鼻子的寫實起伏、鼻子收低、下半臉縮短、下巴收尖、肩膀收窄
    e0 = np.r_[T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]]; e1 = np.r_[T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]]; cn = np.bincount(e0, minlength=len(P))[:, None] + 1
    def melt(w, n, ax=slice(None)):
        q = P.copy()
        for _ in range(n): q = (q + np.stack([np.bincount(e0, q[e1, k], len(P)) for k in range(3)], 1)) / cn
        P[:, ax] += ((q - P) * w[:, None])[:, ax]
    fr = st(EZ - .03, EZ - .005, P[:, 2]); g2 = lambda x, y, a, b: np.exp(-((np.abs(P[:, 0]) - x) / a) ** 4 - ((P[:, 1] - EY - y) / b) ** 4) * fr
    melt(g2(0, -.072, .036, .02), 60, [2]); melt(g2(0, -.04, .024, .02) * .85, 26)
    P[:, 2] -= .0075 * np.exp(-(P[:, 0] / .016) ** 2 - ((P[:, 1] - EY + .036) / .021) ** 2) * fr
    P[:, 1] += .018 * (1 - st(EY - .115, EY - .058, P[:, 1])) + .011 * (1 - st(EY - .05, EY - .015, P[:, 1])) # 後一項縮短中臉
    w = st(EY - .125, EY - .1, P[:, 1]) * (1 - st(EY - .098, EY - .05, P[:, 1])) * st(EZ - .05, EZ, P[:, 2]); P[:, 0] *= 1 + .05 * w
    P[:, 0] *= 1 - .075 * st(EY - .02, EY - .06, P[:, 1]) * st(EZ - .12, EZ - .05, P[:, 2])
    P[:, 0] *= 1 - .17 * (1 - st(EY - .165, EY - .105, P[:, 1]))
    P[:, 1] -= .014 * (1 - st(EY - .2, EY - .125, P[:, 1])) # 肩膀留在原位，只有臉變短
    # 臉的輪廓：直接指定每個高度（離眼睛多遠）的半寬，臉頰要有肉、下巴要圓，不可以變倒三角
    FACE = ((.06, .067), (.03, .0695), (0, .0705), (-.02, .0705), (-.035, .069), (-.048, .0650), (-.06, .0585), (-.071, .0500), (-.080, .0415), (-.088, .0325), (-.095, .0240))
    fy = np.array([a for a, _ in FACE])[::-1]; fw = np.array([b for _, b in FACE])[::-1]; now = []
    for a in fy: k = (np.abs(P[:, 1] - EY - a) < .0025) & (P[:, 2] > EZ - .07); now.append(np.abs(P[k, 0]).max() if k.any() else 1)
    now = np.array(now); log('臉半寬（原本→目標，毫米）', [(round(a * 1e3), round(n * 1e3), round(w * 1e3)) for a, n, w in zip(fy, now, fw)])
    s0 = float(np.interp(0, fy, fw / now)); ky = np.r_[-.12, fy[fy < -.02], -.018, .018, fy[fy > .02], .1]; kv = np.r_[1, (fw / now)[fy < -.02], s0, s0, (fw / now)[fy > .02], 1]
    EC[0] *= s0; GX *= s0 # 眼球跟著臉一起收
    g = np.interp(P[:, 1] - EY, ky, kv); P[:, 0] *= 1 + (g - 1) * st(EZ - .125, EZ - .065, P[:, 2])
    melt(np.exp(-(P[:, 0] / .0145) ** 4 - ((P[:, 1] - EY + .006) / .028) ** 4) * st(EZ - .03, EZ - .005, P[:, 2]) * .9, 90) # 鼻樑兩側的陰影線淡化
    rim = np.minimum(np.hypot((P[:, 0] - EC[0]) * .8, P[:, 1] - EY), np.hypot((P[:, 0] + EC[0]) * .8, P[:, 1] - EY)); lipw = 1 - np.exp(-(P[:, 0] / .03) ** 4 - ((P[:, 1] - my - .012) / .0045) ** 4)
    P[:, 0] *= 1 - .2 * np.exp(-((P[:, 1] - EY + .128) / .04) ** 2) * (1 - st(EZ - .07, EZ - .035, P[:, 2]))
    melt(st(EY - .13, EY - .11, P[:, 1]) * st(.0135, .02, rim) * lipw * st(EZ - .12, EZ - .06, P[:, 2]), 40)
if ANIME: # 臉頰：抹掉顴骨的稜，下面鼓起來一點
    ck = st(.022, .034, np.abs(P[:, 0])) * st(EY - .088, EY - .066, P[:, 1]) * (1 - st(EY - .022, EY - .004, P[:, 1])) * st(EZ - .092, EZ - .07, P[:, 2]) * st(.017, .026, rim); melt(ck, 160)
    melt(st(.0105, .0155, rim) * st(.019, .027, np.abs(P[:, 0])) * st(EY - .06, EY - .035, P[:, 1]) * (1 - st(EY + .004, EY + .02, P[:, 1])) * st(EZ - .092, EZ - .07, P[:, 2]), 110) # 眼袋和太陽穴
    k = .0025 * np.exp(-((np.abs(P[:, 0]) - .05) / .022) ** 2 - ((P[:, 1] - EY + .046) / .02) ** 2) * st(EZ - .1, EZ - .06, P[:, 2]); P += np.stack([np.sign(P[:, 0]) * .75, 0 * k, 0 * k + .66], 1) * k[:, None]
if ANIME: # 下顎線：從下巴尖沿著 z 往後到耳下的一條稜；線以下往脖子收進去，線上微微鼓起
    jz = np.array([-.105, -.092, -.075, -.05, -.02, .02]) + EZ; jy = np.array([-.030, -.046, -.064, -.080, -.0905, -.0955]) + EY
    jaw_s = lambda p: np.interp(p[:, 2], jz, jy) - p[:, 1] # 正的在線以下
    zone = lambda p: st(EZ - .118, EZ - .098, p[:, 2])
    s_ = jaw_s(P); zn = zone(P); P[:, 0] *= 1 - .20 * st(-.001, .013, s_) * (1 - st(.045, .085, s_)) * zn; P[:, 1] += .004 * st(0, .010, s_) * (1 - st(.012, .035, s_)) * zn
    P[:, 0] += np.sign(P[:, 0]) * .0016 * np.exp(-((s_ + .004) / .006) ** 2) * zn * st(.01, .03, np.abs(P[:, 0]))
if ANIME: # 嘴巴整塊重做：從周圍的皮膚往內補出平滑曲面，把寫實的嘴唇和口腔都貼上去，再加淺淺的唇形
    LV = P[lipv > 0]; QY = float((LV[:, 1].max() + LV[:, 1].min()) / 2); QW = .0175
    tmp = BVHTree.FromPolygons([Vector(p) for p in P], T.tolist())
    rad_ = lambda x, y: np.hypot(x / .033, (y - QY) / np.where(y > QY, .0135, .019))
    hs = .0011; GXs = np.arange(-40, 41) * hs; GYs = np.arange(-25, 20) * hs + QY; nx, ny = len(GXs), len(GYs); gx, gy = np.meshgrid(GXs, GYs); gx, gy = gx.ravel(), gy.ravel()
    gz = np.array([(tmp.ray_cast(Vector((x, y, 1)), Vector((0, 0, -1)))[0] or Vector((0, 0, 0))).z for x, y in zip(gx, gy)]); un = np.nonzero(rad_(gx, gy) < 1)[0]; pos_ = np.full(len(gx), -1); pos_[un] = np.arange(len(un))
    st_ = {}; al = (hs / .007) ** 2 # 薄板加一點張力：和周圍接得平順，又不會鼓起來
    for (a, b), v in {(0, 0): 20, (1, 0): -8, (-1, 0): -8, (0, 1): -8, (0, -1): -8, (1, 1): 2, (1, -1): 2, (-1, 1): 2, (-1, -1): 2, (2, 0): 1, (-2, 0): 1, (0, 2): 1, (0, -2): 1}.items(): st_[b * nx + a] = v + (4 * al if (a, b) == (0, 0) else -al if abs(a) + abs(b) == 1 else 0)
    A_ = np.zeros((len(un), len(un))); b_ = np.zeros(len(un))
    for o_, v in st_.items(): j = un + o_; k = pos_[j]; f_ = k >= 0; A_[np.nonzero(f_)[0], k[f_]] += v; b_[~f_] -= v * gz[j[~f_]]
    gz[un] = np.linalg.solve(A_, b_); Zg = gz.reshape(ny, nx); Zy, Zx = np.gradient(Zg, hs)
    def bil(G, x, y): u = np.clip((x - GXs[0]) / hs, 0, nx - 1.001); v = np.clip((y - GYs[0]) / hs, 0, ny - 1.001); i, j = u.astype(int), v.astype(int); a, b = u - i, v - j; return (G[j, i] * (1 - a) + G[j, i + 1] * a) * (1 - b) + (G[j + 1, i] * (1 - a) + G[j + 1, i + 1] * a) * b
    log('嘴巴補面', len(un), '格')
    seam_y = lambda x: QY + 5.5 * x * x - .0003 * np.exp(-(x / .0045) ** 2) # 嘴角微微上揚
    def lips_(x, y): # 唇形：上唇薄、下唇略厚、中間一道淺溝、下唇下面微凹
        d = y - seam_y(x); e = np.clip(1 - (x / (QW * 1.02)) ** 2, 0, 1); g = lambda c, w: np.exp(-((d - c) / w) ** 2)
        return e * (.0007 * g(.0026, .0022) + .0012 * g(-.0030, .0026) - .0005 * g(0, .0011) - .0005 * g(-.0095, .0035))
    surf = lambda x, y, k=1: bil(Zg, x, y) + lips_(x, y) * k
    HEAL = (1 - st(.92, 1.08, rad_(P[:, 0], P[:, 1]))) * (P[:, 2] > EZ - .1)
    inner = np.zeros(len(P)) # 口腔內壁貼在外皮後面一點，只用來擋住嘴縫
    for i in np.nonzero(HEAL > 0)[0]: h = tmp.ray_cast(Vector((P[i, 0], P[i, 1], 1)), Vector((0, 0, -1)))[0]; inner[i] = h is not None and h.z - P[i, 2] > .002
    P[:, 2] += (surf(P[:, 0], P[:, 1]) - .0012 * inner - P[:, 2]) * HEAL
    def surf_n(k, h=.0004): x, y = P[:, 0], P[:, 1]; n = np.stack([-bil(Zx, x, y) - k * (lips_(x + h, y) - lips_(x - h, y)) / (2 * h), -bil(Zy, x, y) - k * (lips_(x, y + h) - lips_(x, y - h)) / (2 * h), np.ones(len(P))], 1); return n / np.linalg.norm(n, axis=1, keepdims=True)
log('皮膚頂點', len(P), '三角形', len(T), '唇', int(lipv.sum()))
skin = BVHTree.FromPolygons([Vector(p) for p in P], T.tolist())
F = Vector((0, 0, -1))
def front(x, y):
    """從正面往臉上打一條線，回傳表面深度 z"""
    h = skin.ray_cast(Vector((x, y, 1)), F)[0]
    return h.z if h else -9
def ball(x, y):
    q = ER ** 2 - ((abs(x) - EC[0]) / GX) ** 2 - ((y - EY) / GY) ** 2
    return EZ + math.sqrt(q) if q > 0 else -9

# ---------- 找出眼睛的開口、嘴縫 ----------
xs, up, lo = [], [], []
for x in np.linspace(EC[0] - .024, EC[0] + .024, 97):
    ys = [y for y in np.arange(EY - .024, EY + .024, .0002) if ball(x, y) > front(x, y)]
    if len(ys) > 3: xs.append(x); up.append(max(ys)); lo.append(min(ys))
xs = np.array(xs); X0, X1 = xs[0], xs[-1]; EW = X1 - X0
fu, fl = np.poly1d(np.polyfit(xs - EC[0], up, 5)), np.poly1d(np.polyfit(xs - EC[0], lo, 5))
U = lambda x: float(fu(min(max(x, X0), X1) - EC[0])); D = lambda x: float(fl(min(max(x, X0), X1) - EC[0]))
YU = max(up); log('眼寬', round(EW, 4), '眼高', round(YU - min(lo), 4))
LV = P[lipv > 0]; MY, MW = float(LV[:, 1].mean()), float(np.abs(LV[:, 0]).max())
seam = [(x, min(np.arange(LV[:, 1].min() + .003, LV[:, 1].max() - .003, .0002), key=lambda y: front(x, y) + 2 * abs(y - MY))) for x in np.linspace(0, MW * .9, 15)]
fm = np.poly1d(np.polyfit([a for a, _ in seam], [b for _, b in seam], 3)); log('嘴高', round(MY - EY, 4), '嘴半寬', round(MW, 4))

meshes = {}
def put(name, pos, nor, idx, col=None, uv=None, sm=None):
    q = meshes.setdefault(name, dict(pos=[], nor=[], idx=[], col=[], uv=[], sm=[])); b = sum(len(a) for a in q['pos'])
    q['pos'].append(np.asarray(pos, np.float32)); q['nor'].append(np.asarray(nor, np.float32)); q['idx'].append(np.asarray(idx, np.int64).ravel() + b)
    q['col'].append(np.asarray(col if col is not None else np.tile([1, 1, 0, 0], (len(pos), 1)), np.float32)); q['uv'].append(np.asarray(uv if uv is not None else np.zeros((len(pos), 2)), np.float32)); q['sm'].append(np.asarray(sm if sm is not None else nor, np.float32))

nz = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12); rnd = random.Random(12); rr = rnd.uniform; rad = math.radians
# 重算變形後的法線，再抹平一份給柔光用（光在皮膚底下散開的效果）
fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
def gather(v, i): return np.stack([np.bincount(i, v[:, k], len(P)) for k in range(v.shape[1])], 1)
N = nz(sum(gather(fn, T[:, k]) for k in range(3)))
def blur(v, n):
    e0 = np.r_[T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]]; e1 = np.r_[T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]]; c = np.bincount(e0, minlength=len(P))[:, None] + 1
    for _ in range(n): v = (v + gather(v[e1], e0)) / c
    return v
SM = nz(blur(N, 90 if ANIME else 40)); N = nz(blur(N, 2))
if ANIME:
    h_ = HEAL[:, None]; N = nz(N * (1 - h_) + surf_n(1) * h_); SM = nz(SM * (1 - h_) + surf_n(.35) * h_); MY, MW = QY, QW; fm = seam_y; lipv = lipv * 0 # 唇色由材質依位置畫
    w_ = (np.exp(-(jaw_s(P) / .016) ** 2) * zone(P) * .8)[:, None]; SM = nz(SM * (1 - w_) + nz(blur(N, 6)) * w_) # 下顎附近少抹一點，稜線才看得見

# ---------- 柔邊的線：眼線、雙眼皮、唇縫。越靠邊越透明，每點貼回臉的表面 ----------
def stroke(name, pts, wu, wd, al, off=.0008 if ANIME else .0004, n=40, depth=front):
    pts = np.array(pts, float); s = np.linspace(0, 1, len(pts)); q = np.linspace(0, 1, n); X, Y = np.interp(q, s, pts[:, 0]), np.interp(q, s, pts[:, 1]); K = 7
    for sg in (1, -1):
        V, I, CC = [], [], []
        for i in range(n):
            a, b = max(0, i - 1), min(n - 1, i + 1); tx, ty = X[b] - X[a], Y[b] - Y[a]; l = math.hypot(tx, ty) or 1; nx, ny = -ty / l, tx / l
            if ny < 0: nx, ny = -nx, -ny
            for k in range(K):
                f = k / (K - 1) * 2 - 1; w = f * (wu if f > 0 else wd)(q[i]); x, y = X[i] + nx * w, Y[i] + ny * w; V.append((sg * x, y, depth(x, y) + off)); CC.append((1, 1, 1, al(q[i]) * (1 - f * f) ** .8))
                if i and k: c = i * K + k; I += [(c - K - 1, c - K, c), (c - K - 1, c, c - 1)]
        V = np.array(V); I = np.array(I); f = np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]])[:, 2]; I[f < 0] = I[f < 0][:, ::-1]
        put(name, V, np.tile([0, 0, 1], (len(V), 1)), I, CC)
tap = lambda a, b: (lambda s: min(1, s / a if a else 1, (1 - s) / b if b else 1) if 0 < s < 1 else 0)
lid = lambda x, y: front(x, max(y, U(x) + .0009)) if X0 <= x <= X1 else front(x, y)
lid2 = lambda x, y: front(x, min(y, D(x) - .0009)) if X0 <= x <= X1 else front(x, y)
AK = 1 if ANIME else 0
upper = [(x, U(x)) for x in np.linspace(X0 + .0006, X1, 40)] + [(X1 + EW * a, U(X1) + EW * b) for a, b in (((.04, -.015), (.08, -.02), (.12, -.01)) if ANIME else ((.04, .01), (.08, .03)))]
for _ in range(1 + AK): stroke('soft', upper, lambda s: .0009 + .0004 * AK + (.0012 + .0024 * AK) * s, lambda s: .0011 + .0009 * AK, lambda s: .95 * tap(.12, .12)(s) ** .6, depth=lid, n=60)
stroke('soft', [(x, D(x)) for x in np.linspace(X0 + EW * .25, X1, 30)], lambda s: .0007, lambda s: .0009, lambda s: .5 * tap(.6, .1)(s), depth=lid2)
stroke('soft', [(x, U(x) + (.0052 if ANIME else .0034) + .0011 * (x - X0) / EW) for x in np.linspace(X0 + EW * .06, X1 + EW * .08, 30)], lambda s: .0007, lambda s: .0004, lambda s: .6 * tap(.25, .3)(s))
if ANIME: # 嘴線：中間和嘴角略重；下唇底下一抹淡影
    half = [(x, float(fm(x))) for x in np.linspace(0, MW * .95, 34)]
    for _ in range(2): stroke('soft', half, lambda s: .00042 + .0002 * s ** 6, lambda s: .0005 + .0002 * s ** 6, lambda s: (.8 - .25 * math.sin(s * math.pi)) * min(1, (1 - s) / .1))
    stroke('soft', [(x, MY - .0088 + 6 * x * x) for x in np.linspace(0, .0075, 16)], lambda s: .0016, lambda s: .0014, lambda s: .16 * (1 - s) ** .7)
else:
    half = [(x, float(fm(x))) for x in np.linspace(0, MW * .9, 30)]
    stroke('soft', half, lambda s: .0008 * (1 - .4 * s), lambda s: .0015 * (1 - .4 * s), lambda s: .9 - .3 * s, off=.0008)
stroke('wet', [(x, D(x) + .0003) for x in np.linspace(X0 + EW * .05, X1 - EW * .03, 30)], lambda s: .0005, lambda s: .0006, lambda s: .75 * tap(.15, .2)(s), depth=lid2, off=.0002)

# ---------- 一根一根的細毛：眉毛、睫毛 ----------
def hairline(name, pts, w, al=1):
    pts = np.array(pts); n = len(pts); t = nz(np.gradient(pts, axis=0)); x = nz(np.cross(t, np.array([0, 0, 1.]))); V, I, CC = [], [], []
    for i in range(n):
        k = w * (1 - (i / (n - 1)) ** 1.6 * .9); V += [pts[i] - x[i] * k, pts[i] + x[i] * k]; CC += [(1, 1, 1, al)] * 2
        if i: c = i * 2; I += [(c - 2, c - 1, c + 1), (c - 2, c + 1, c)]
    for sg in (1, -1): put(name, np.array(V) * [sg, 1, 1], np.tile([0, 0, 1], (len(V), 1)), I, CC)
bx = lambda s: X0 - EW * .1 + EW * 1.38 * s; by = lambda s: YU + .0072 + (.0066 if ANIME else .0082) * s - .0075 * max(0, s - .66) ** 2 / .1156
bw = lambda s: (.0031 if ANIME else .0033) * min(1, .55 + s * 3) * (1 - .82 * max(0, s - .3) / .7)
stroke('soft', [(bx(s), by(s)) for s in np.linspace(0, 1, 30)], lambda s: bw(s) * 1.1, lambda s: bw(s) * 1.1, lambda s: .55 * tap(.18, .15)(s), off=.0003)
for i in range(430):
    s = rnd.random() ** .9 * .93; h = rr(-1, 1); y0 = by(s) + h * bw(s); up = max(0, .75 - s * 1.5) * (1 if h < .4 else .4) - h * .28; ln = rr(.0045, .0075) * (1 - .35 * s); sl = (by(min(1, s + .05)) - by(s)) / (bx(.05) - bx(0))
    q = []
    for k in np.linspace(0, 1, 5): x = bx(s) + ln * k * (1 - up * .3); y = y0 + ln * k * (sl + up * (1 - .5 * k)); q.append((x, y, front(x, y) + .0003 + .0006 * math.sin(k * 2.4)))
    hairline('brow', q, .00016, .8)
for i in range(0 if ANIME else 58):
    if ANIME: # 幾束合在一起的睫毛，集中在眼尾
        s = .8 + .2 * i / 3; x = X0 + EW * s; b = np.array([x, U(x) + .0008, lid(x, U(x)) + .0006]); d = nz(np.array([(s - .3) * 1.5, .15, .8])); q = [b]
        for k in range(5): d = nz(d + np.array([.05, .22, -.05])); q.append(q[-1] + d * (.001 + .0045 * s) / 5)
        hairline('lash', q, .0007); continue
    s = (i + rr(-.3, .3)) / 57; s = min(1, max(0.02, s)); x = X0 + EW * s; b = np.array([x, U(x), lid(x, U(x)) + .0003]); ln = (.0028 + .0024 * s ** .8) * rr(.75, 1.1); d = nz(np.array([(s - .42) * 1.25 + rr(-.12, .12), .12, 1.0])); q = [b]
    for k in range(5): d = nz(d + np.array([.03 * s, .27, -.05])); q.append(q[-1] + d * ln / 5)
    hairline('lash', q, .00015)
for i in range(0 if ANIME else 26):
    s = .3 + .68 * (i + rr(-.3, .3)) / 25; x = X0 + EW * s; b = np.array([x, D(x), lid2(x, D(x)) + .0002]); ln = .0024 * rr(.7, 1.15); d = nz(np.array([(s - .4) * .8, -.35, 1.0])); q = [b]
    for k in range(4): d = nz(d + np.array([.03, -.1, 0])); q.append(q[-1] + d * ln / 4)
    hairline('lash', q, .0001, .6)

# ---------- 眼球＋角膜（r＝離上眼皮多近，做眼皮的影子） ----------
for name, bulge in (('eyes', 0), ('cornea', .0016)):
    for sg in (1, -1):
        V, UV, CC, I = [], [], [], []; n, k = 56, 40
        for j in range(k + 1):
            for i in range(n):
                a, b = j / k * 1.6, i / n * math.tau; q = np.array((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a))); z = bulge * max(0, 1 - (math.sin(a) / .5) ** 2) + (.0001 if bulge else 0)
                p = np.array([EC[0], EY, EZ]) + q * ER * np.array([GX, GY, 1]) + [0, 0, z]; x = p[0]; p[0] *= 1; V.append((sg * p[0], p[1], p[2])); UV.append((q[0] * sg, q[1]))
                near = min(U(x) - p[1], (p[1] - D(x)) * 1.6 + .001); near = min(near, (x - X0) * .7 + .0006, (X1 - x) * .7 + .0006); CC.append((min(1, max(0, near / .0052)), 1, 1, 1))
                if j < k: c = j * n; e = (i + 1) % n; I += [(c + i, c + n + i, c + n + e), (c + i, c + n + e, c + e)]
        V = np.array(V); I = np.array(I).reshape(-1, 3); I = I if sg > 0 else I[:, ::-1]; nn = np.zeros_like(V); f = np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]])
        for q in range(3): np.add.at(nn, I[:, q], f)
        if name == 'eyes': nn = V - [sg * EC[0], EY, EZ]
        put(name, V, nz(nn), I, CC, UV)
log('五官完成')

# ---------- 頭髮：每束＝幾片帶髮絲貼圖的窄帶子 ----------
TOP = float(P[:, 1].max()); C = np.array([0, EY + (TOP - EY) * .36, EZ - .072])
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

def lift_of(p):
    d = p - C; r = np.linalg.norm(d); az = math.degrees(math.atan2(d[0], d[2])); el = math.degrees(math.asin(d[1] / r)); return r - np.linalg.norm(on(az % 360, el, 0) - C), d / r
def card(Q, X, O, w, strip, seed):
    n = len(Q) - 1; V, NN, CC, UV, TT, I = [], [], [], [], [], []
    for i in range(n + 1):
        s = i / n; t = nz(Q[min(n, i + 1)] - Q[max(0, i - 1)]); k = w * (.4 + .35 * min(1, s * 4) + .45 * math.sin(math.pi * min(1, s * 1.15)) - .35 * s * s); h, dr = lift_of(Q[i])
        for j in (-1, 0, 1):
            p = Q[i] + X[i] * k * j - O[i] * k * .22 * abs(j); hh, dd = lift_of(p)
            if hh < .003 and p[1] > EY - .1: p = p + dd * (.003 - hh)
            V.append(p); NN.append(nz(O[i] * .55 + dr * .6 + X[i] * j * .45)); CC.append((min(1, max(0, h / .034)), seed, s, 1)); UV.append(((strip + .5 + j * .47) / 4, s)); TT.append(t)
        if i:
            for j in (0, 1): c = i * 3 + j; I += [(c - 3, c - 2, c + 1), (c - 3, c + 1, c)]
    put('hair', V, NN, I, CC, UV, TT)
def tuft(Q, X, O, w, th): # 實體髮束：扁的、尾端收尖，表面有淺溝；法線比實際形狀圓，束與束才分得開
    n, M, sd = len(Q) - 1, 12, rnd.random(); V, NN, CC, UV, TT, I = [], [], [], [], [], []
    for i in range(n + 1):
        s = i / n; t = nz(Q[min(n, i + 1)] - Q[max(0, i - 1)]); k = max(.01, (.35 + 1.5 * s if s < .4 else 1) * (1 if s < .4 else 1 - ((s - .4) / .6) ** 1.9)); h, _ = lift_of(Q[i])
        for j in range(M + 1):
            a = j / M * math.tau; ca, sa = math.cos(a), math.sin(a); gr = .93 if j % 2 else 1.02
            V.append(Q[i] + X[i] * ca * w * k * gr + O[i] * sa * th * k * gr); NN.append(nz(X[i] * ca * .85 + O[i] * sa)); CC.append((min(1, max(0, (h + sa * th) / .03)), sd, s, .5 + .5 * sa)); UV.append((j / M, s)); TT.append(t)
            if i and j: c = i * (M + 1) + j; I += [(c - M - 2, c - M - 1, c), (c - M - 2, c, c - 1)]
    put('hair', V, NN, I, CC, UV, TT)
def lock(pts, w, th, tw=0, cards=6):
    pts = np.array(pts); n = 16; Q, XX, OO = [], [], []
    for i in range(n + 1):
        t = i / n * (len(pts) - 1); k = min(len(pts) - 2, int(t)); u = t - k; a, b, c, d = (pts[min(len(pts) - 1, max(0, k + q))] for q in (-1, 0, 1, 2)); Q.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    for i in range(n + 1):
        t = nz(Q[min(n, i + 1)] - Q[max(0, i - 1)]); O = Q[i] - (C + np.array([0, -.03, 0])); O = nz(O - t * O.dot(t)); X = np.cross(O, t); a = tw * i / n; XX.append(X * math.cos(a) + O * math.sin(a)); OO.append(O * math.cos(a) - X * math.sin(a))
    if ANIME: tuft(Q, XX, OO, w * rr(.82, 1.08), th * rr(.7, .95)); return
    for c in range(cards):
        a, r = rr(-1, 1), rr(-1, 1); e, cut = rr(-.35, .35), rnd.randint(0, 3); q = []
        for i in range(n + 1): s = i / n; sp = 1 - .62 * s ** 2; q.append(Q[i] + XX[i] * w * (a * .75 * sp + e * s * s) + OO[i] * th * (r * sp + .25 * math.sin(s * 3 + c)))
        q = np.array(q)[:n + 1 - cut]; card(q, XX, OO, w * rr(.42, .72), rnd.randint(0, 3), rnd.random())
def flow(az, e0, e1, tips, w, th, lift, bend=0):
    pts = [on(az + bend * t * t, e0 + (e1 - e0) * t, lift * (.3 + .7 * math.sin(math.pi * min(1, t * .8 + .1)))) for t in (0, .33, .66, 1)]
    q = pts[-1]
    for t in tips: q = q + np.array(t); pts.append(q)
    lock(pts, w, th, rr(-.5, .5))
def out(az, r, dy, tw=0, hook=.0):
    a = rad(az + tw); f = np.array([math.sin(a), 0, math.cos(a)]); return [f * r * .45 + [0, dy * .55, 0], f * r * (.55 + hook) + [0, dy * .45, 0]]
if ANIME: # 大束、往外刺；後腦三層、頭頂一圈翹起、瀏海往眉心收尖
    for i in range(30): az = 55 + i / 29 * 250; flow(az, 80, -34 if 108 < az < 252 else 0, out(az, .003, -.024), .019, .007, .006)
    for i in range(14): az = -62 + i * 9.5; flow(az, 82, 46, out(az, .003, -.006), .016, .006, .006)
    for n, e0, e1, r, dy, w, l in ((15, 80, -30, .016, -.04, .021, .014), (14, 84, -6, .028, -.04, .022, .024), (12, 87, 22, .024, -.036, .023, .027)):
        for i in range(n): az = 86 + (i + rr(-.25, .25)) / (n - 1) * 188; flow(az, e0, e1 + rr(-7, 7), out(az, r * rr(.8, 1.35), dy * rr(.6, 1.2), rr(-25, 25), rr(0, .5)), w * rr(.85, 1.15), .0085, l + rr(-.002, .002), rr(-12, 12))
    for sg in (1, -1):
        for az, e1, dy, w, ox in ((54, 22, -.06, .013, 0), (65, 14, -.07, .016, .004), (78, 10, -.056, .018, .012), (92, 14, -.044, .018, .02)): flow(sg * az, 78, e1, [(sg * (.004 + ox * .5), dy * .5, .003), (sg * (ox - .004), dy * .5, .002)], w, .008, .019)
    for az, e1, dx, dy, w in ((-50, 34, -.008, -.066, .017), (-36, 39, .004, -.078, .02), (-21, 42, .008, -.072, .02), (-6, 44, .010, -.088, .021), (10, 44, -.004, -.07, .019), (24, 41, -.010, -.08, .02), (38, 37, -.002, -.07, .019),
                              (50, 32, .008, -.062, .016), (-29, 42, -.014, -.056, .011), (2, 46, -.014, -.062, .01), (31, 43, .012, -.06, .011), (-13, 45, -.006, -.05, .010), (17, 45, .010, -.054, .010)):
        p = on(az, e1, .024); tip = p + np.array([dx, dy, 0]); need = max(front(tip[0], tip[1]), front(p[0] + dx * .4, p[1] + dy * .5)) + .010
        flow(az, 87, e1, [(dx * .3, dy * .5, max(.008, need + .005 - p[2])), (dx * .7, dy * .5, -.001)], w, .009, .027)
    # 外層像屋瓦：根部藏在底層裡，只有尖端往外翹。el 起點、數量、起訖角度、往外、上下
    for el, n, a0, a1, r, dy, w in ((76, 7, 0, 360, .020, .004, .0165), (62, 12, -8, 352, .022, -.004, .0175), (46, 12, 62, 298, .028, -.012, .019), (26, 11, 74, 286, .028, -.018, .019), (6, 9, 100, 260, .022, -.022, .018)):
        for i in range(n):
            az = a0 + (a1 - a0) * (i + rr(-.25, .25) + .5) / n; fr_ = abs((az + 180) % 360 - 180) < 62; tw = rr(-16, 16); k = rr(.75, 1.3) * (.6 if fr_ else 1); q = [on(az, el + 9, .009), on(az + tw * .2, el - 3, .024), on(az + tw * .6, el - 15, .033)]
            z = rad(az + tw * 1.6); q.append(q[-1] + np.array([math.sin(z) * r, dy - .012, math.cos(z) * r]) * k); lock(q, w * rr(.85, 1.15), .0085, rr(-.4, .4))
else:
    for i in range(34): az = 58 + i / 33 * 244; flow(az, 80, -36 if 108 < az < 252 else -2, out(az, .003, -.028), .0185, .005, .0085) # 底層
    for i in range(14): az = -62 + i * 9.5; flow(az, 82, 47, out(az, .004, -.006), .014, .006, .005)
    for n, e0, e1, r, dy, w, l in ((16, 62, -34, .012, -.036, .0165, .011), (15, 76, -10, .019, -.05, .0185, .018), (13, 85, 16, .024, -.052, .02, .025)): # 後腦與側邊三層
        for i in range(n): az = 88 + (i + rr(-.3, .3)) / (n - 1) * 184; flow(az, e0, e1 + rr(-6, 6), out(az, r * rr(.7, 1.35), dy * rr(.75, 1.25), rr(-28, 28), rr(-.2, .7)), w * rr(.8, 1.15), .0078, l, rr(-12, 12))
    for sg in (1, -1): # 鬢角：貼著臉側往下收
        for az, e1, dy, w in ((52, 24, -.066, .014), (61, 18, -.078, .016), (71, 12, -.084, .017), (83, 6, -.072, .018)): flow(sg * az, 78, e1, [(sg * .004, dy * .5, .003), (sg * -.005, dy * .5, .003)], w, .0065, .017)
    # 瀏海：從左側分線，大束往右掃，中間留幾束細的；每束中段往外鼓、尾端往內收
    for az, e1, dx, dy, w in ((-52, 33, -.014, -.066, .0155), (-40, 37, -.018, -.07, .017), (-27, 40, -.018, -.076, .018), (-14, 42, -.02, -.084, .0175), (-2, 44, -.018, -.07, .0165), (8, 44, -.006, -.088, .0135),
                              (19, 43, .013, -.07, .0165), (31, 39, .017, -.076, .017), (45, 34, .013, -.07, .0155), (-33, 41, -.03, -.046, .009), (-8, 45, .002, -.05, .008), (25, 42, .026, -.044, .009)):
        p = on(az, e1, .024); tip = p + np.array([dx, dy, 0]); need = max(front(tip[0], tip[1]), front(p[0] + dx * .4, p[1] + dy * .5)) + .009
        flow(az, 87, e1, [(dx * .35, dy * .48, max(.007, need + .004 - p[2])), (dx * .65, dy * .52, 0)], w, .0075, .024)
        a = need + .004 - p[2]
    for i in range(11): az = i * 32.7 + rr(-9, 9); flow(az, 87, rr(44, 56), out(az, rr(.012, .022), rr(-.026, -.01), rr(-20, 20), .3), .0165, .0075, .029) # 頭頂蓬鬆的短束
for i in range(0 if ANIME else 70): # 零散的細髮
    az = rr(0, 360); b = abs((az + 180) % 360 - 180); e1 = 40 if b < 55 else (0 if b < 105 else -22); q = [on(az, 84 + (e1 - 84) * t, .018 + .012 * math.sin(t * 3)) for t in (0, .33, .66, 1)]; q.append(q[-1] + np.array([math.sin(rad(az)) * .012 + rr(-.008, .008), rr(-.04, -.015), math.cos(rad(az)) * .01])); lock(q, .003, .003, 0, 1)
log('頭髮三角形', sum(len(i) for i in meshes['hair']['idx']))

# ---------- 遮蔽、頭皮 ----------
HV = np.concatenate(meshes['hair']['pos']); HI = np.concatenate([np.asarray(i).reshape(-1, 3) for i in meshes['hair']['idx']])
occ = BVHTree.FromPolygons([Vector(v) for v in np.concatenate([P, HV])], np.concatenate([T, HI + len(P)]).tolist())
dirs = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - z * z), math.sin(i * 2.39996) * math.sqrt(1 - z * z), z)) for i in range(28) for z in [(i + .5) / 28]]
col = np.ones((len(P), 4)); D3 = P - C; AZ = np.abs(np.degrees(np.arctan2(D3[:, 0], D3[:, 2]))); EL = np.degrees(np.arcsin(D3[:, 1] / np.linalg.norm(D3, axis=1)))
line = np.interp(AZ, [0, 25, 45, 58, 70, 80, 92, 112, 130, 180], [58, 57, 52, 42, 20, 10, 20, 4, -28, -34]); col[:, 3] = st(-2, 4, EL - line)
for i in range(len(P)):
    if col[i, 3] > .99: continue
    n = Vector(N[i]).normalized(); q = Vector((0, 0, 1)).rotation_difference(n); p = Vector(P[i]) + n * .0005; a = b = w = 0
    for d in dirs:
        r = q @ d; h = occ.ray_cast(p, r, .05)[3]; w += d.z
        if h is not None: a += d.z * (1 - h / .05); b += d.z * (h < .005)
    col[i, 0] = 1 - b / w; col[i, 1] = 1 - .8 * a / w
if ANIME: col[:, :2] = np.maximum(col[:, :2], HEAL[:, None] * .97)
if ANIME: s_ = jaw_s(P); col[:, 1] *= 1 - .34 * st(0, .006, s_) * (1 - st(.015, .06, s_)) * zone(P) # 下顎底下的影子
col[:, 2] = blur(lipv[:, None].astype(float), 4)[:, 0]; col[:, :2] = blur(col[:, :2], 5)
put('skin', P, N, T, col, sm=SM); log('遮蔽完成')
# 立領內襯：把脖子以下的皮膚往外推成一件
top_ = lambda p: EY - .15 - .018 * max(0, min(1, (p[2] - (EZ - .09)) / .06)); keep = np.array([p[1] < top_(p) + .012 for p in P]); Tk = T[keep[T].all(1)]
rim = np.array([top_(p) - p[1] for p in P]); SP = P + N * (.0075 + .003 * np.exp(-((rim - .004) / .005) ** 2))[:, None]
use = np.unique(Tk); mp = np.full(len(P), -1); mp[use] = np.arange(len(use)); sc = col[use].copy(); sc[:, 0] = 1; sc[:, 2] = np.clip(.5 + rim[use] / .06, 0, 1) # 0.5 = 領口邊緣
put('shirt', SP[use], N[use], mp[Tk], sc);


# ---------- 輸出 GLB ----------
buf = b''; views, acc, gm, nodes = [], [], [], []
def push(a, typ, comp, mm=False):
    global buf
    views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes)); buf += a.tobytes(); buf += b'\0' * (-len(buf) % 4)
    acc.append(dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=typ, **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if mm else {}))); return len(acc) - 1
for n, q in meshes.items():
    p, no, c, uv, i = (np.concatenate(q[k]) for k in ('pos', 'nor', 'col', 'uv', 'idx')); sm_ = np.concatenate(q['sm'])
    at = dict(POSITION=push(p, 'VEC3', 5126, True), NORMAL=push(no, 'VEC3', 5126), COLOR_0=push(c, 'VEC4', 5126)); at.update(dict(TEXCOORD_0=push(uv, 'VEC2', 5126)) if n in ('eyes', 'cornea', 'hair') else {}); at.update(dict(_SM=push(sm_, 'VEC3', 5126)) if n in ('skin', 'hair') else {})
    gm.append(dict(name=n, primitives=[dict(attributes=at, indices=push(i.astype(np.uint32), 'SCALAR', 5125))])); nodes.append(dict(name=n, mesh=len(gm) - 1))
ex = dict(eye=[float(EC[0]), EY, EZ], top=TOP, brow=[float(bx(.5)), float(by(.5))], mouth=[float(MW), float(MY)], eyeW=[float(X0), float(X1)])
js = json.dumps(dict(asset=dict(version='2.0', generator='tower hero_soft'), scene=0, scenes=[dict(nodes=list(range(len(nodes))), extras=ex)], nodes=nodes, meshes=gm, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))])).encode()
js += b' ' * (-len(js) % 4); os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'wb') as f: f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(buf), len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf)
log('完成', OUT, f'{os.path.getsize(OUT) / 1e6:.1f} MB')
