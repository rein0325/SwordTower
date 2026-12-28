"""主角的長相與體型設定：hero_soft.py（頭）和 hero_outfit.py（身體、衣服）共用，兩邊才對得起來"""
import os
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

# ---------- 長相：改這裡。gender 0 女 1 男；age 0.5≈25 歲；t 是臉型微調（LR: 左右一起） ----------
HERO = dict(gender=1.0, age=.47, muscle=.6, weight=.4, height=.6, proportions=1.0, race=dict(asian=.7, caucasian=.3, african=0), skin='young_asian_male',
    t={'head-oval': .5, 'head-fat-decr': .55, 'head-age-decr': .6, 'forehead-scale-vert-decr': .2, 'LR:eye-scale-incr': .9, 'LR:eye-height2-incr': .3, 'LR:eye-corner2-up': .35,
       'nose-scale-horiz-decr': .7, 'nose-volume-decr': .6, 'nose-point-width-decr': .6, 'nose-greek-incr': .25, 'nose-point-up': .15, 'chin-triangle': .55,
       'chin-width-decr': .15, 'chin-prominent-incr': .35, 'mouth-upperlip-volume-decr': .5, 'mouth-lowerlip-volume-decr': .35, 'mouth-scale-vert-decr': .35, 'LR:cheek-bones-incr': .3, 'LR:cheek-volume-decr': .15, 'mouth-scale-horiz-decr': .15, 'LR:eye-bag-decr': .7, 'mouth-angles-up': .25, 'mouth-cupidsbow-incr': .15, 'neck-scale-horiz-decr': .1})

def create(log=print):
    """產生 MPFB 人體並套上臉型微調"""
    base = HumanService.create_human(macro_detail_dict=dict(cupsize=.5, firmness=.5, **{k: v for k, v in HERO.items() if k not in ('t', 'skin')}))
    for n, w in HERO['t'].items():
        for q in ([n.replace('LR:', 'l-'), n.replace('LR:', 'r-')] if n.startswith('LR:') else [n]):
            p = TargetService.target_full_path(q)
            if p: TargetService.load_target(base, p, weight=w, name=q)
            else: log('缺少參數', q)
    return base
