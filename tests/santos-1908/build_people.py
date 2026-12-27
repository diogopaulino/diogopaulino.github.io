"""Monta as pessoas de Santos 1908: corpo, roupa, atlas de textura e poses.

  python3 -I tests/santos-1908/build_people.py <mpfb/data> <humanforge/assets/human> <makehuman/data/eyes/low-poly> <pasta temporária> [nomes…]

A saída bruta segue para pack.mjs, que simplifica (LOD) e compacta em
labs/santos-1908/assets/people/. Fontes e licenças no README desta pasta.
"""
import json, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from PIL import Image, ImageFilter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

import cloth
from mh import MakeHuman
from cast import CAST

# 23 ossos: o rig cmu_mb sem os ossos auxiliares de quadril e dedos.
BONES = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck', 'Neck1', 'Head',
         'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
         'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']
PARENT = [-1, 0, 1, 2, 3, 4, 5, 3, 7, 8, 9, 3, 11, 12, 13, 0, 15, 16, 17, 0, 19, 20, 21]
MERGE = {'LHipJoint': 'Hips', 'RHipJoint': 'Hips', 'LThumb': 'LeftHand', 'RThumb': 'RightHand',
         'LeftFingerBase': 'LeftHand', 'LeftHandFinger1': 'LeftHand', 'RightFingerBase': 'RightHand', 'RightHandFinger1': 'RightHand'}
ATLAS = 1024
FACE = (1300, 360, 740, 1420)


class Builder:
    def __init__(self, mpfb, forge):
        self.M = M = MakeHuman(mpfb, forge)
        n = len(M.v)
        self.W = np.zeros((n, len(BONES)))
        self.rig, w = M.rig('cmu_mb')
        for b, rows in w.items():
            i = BONES.index(MERGE.get(b, b))
            for v, x in rows:
                self.W[v, i] += x
        s = self.W.sum(1, keepdims=True)
        self.W = np.where(s > 0, self.W / np.maximum(s, 1e-9), np.eye(len(BONES))[0])
        self.body_idx = np.array(sorted({v for f in M.faces for v, _ in f}))
        self.fingers()
        self.face_map()

    # ---------------------------------------------------------------- mãos
    def fingers(self):
        rig, w = self.M.rig('mixamo')
        self.frig = {k.split(':')[-1]: v for k, v in rig.items()}
        self.fw = {k.split(':')[-1]: v for k, v in w.items() if 'Hand' in k and k[-1].isdigit()}

    def curl(self, P, amount):
        """Fecha os dedos em arco: cada falange gira em torno do eixo da mão."""
        P = P.copy()
        for side in ('Left', 'Right'):
            j = lambda b, e='head': self.M.joint(P, self.frig[f'{side}{b}'][e])
            wrist = j('Hand')
            a, b = j('HandIndex1') - wrist, j('HandPinky1') - wrist
            nrm = np.cross(a, b)
            nrm /= np.linalg.norm(nrm)
            if (j('HandThumb3', 'tail') - wrist) @ nrm < 0:
                nrm = -nrm
            for f, k in (('Index', .8), ('Middle', 1), ('Ring', 1.1), ('Pinky', 1.2), ('Thumb', .35)):
                for s in (3, 2, 1):
                    name = f'{side}Hand{f}{s}'
                    chain = [f'{side}Hand{f}{q}' for q in range(s, 5) if f'{side}Hand{f}{q}' in self.fw]
                    o = self.M.joint(P, self.frig[name]['head'])
                    d = self.M.joint(P, self.frig[name]['tail']) - o
                    ax = np.cross(d, nrm)
                    ax /= np.linalg.norm(ax)
                    R = rot(ax, amount * k * (1.15 if s > 1 else .8))
                    ww = np.zeros(len(P))
                    for c in chain:
                        for v, x in self.fw[c]:
                            ww[v] += x
                    ww = np.clip(ww, 0, 1)[:, None]
                    P = P * (1 - ww) + ((P - o) @ R.T + o) * ww
        return P

    # ---------------------------------------------------------------- rosto na textura
    def face_map(self):
        """Texel do rosto → triângulo e pesos, para pintar sobrancelha e barba em 3D."""
        S = 2048
        vt = self.M.vt
        tris = []
        for f in self.M.faces:
            ids = f if len(f) == 3 else f
            for i in range(1, len(ids) - 1):
                tris.append([ids[0], ids[i], ids[i + 1]])
        x0, y0, w, h = FACE
        self.ftex, self.fver, self.fbar = [], [], []
        for t in tris:
            u = np.array([[vt[c[1]][0] * S, (1 - vt[c[1]][1]) * S] for c in t])
            if u[:, 0].min() < x0 or u[:, 1].min() < y0 or u[:, 1].max() > y0 + h:
                continue
            lo, hi = np.floor(u.min(0)).astype(int), np.ceil(u.max(0)).astype(int)
            gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
            p = np.stack([gx.ravel() + .5, gy.ravel() + .5], 1)
            m = np.array([u[1] - u[0], u[2] - u[0]]).T
            if abs(np.linalg.det(m)) < 1e-9:
                continue
            q = (p - u[0]) @ np.linalg.inv(m).T
            b = np.stack([1 - q.sum(1), q[:, 0], q[:, 1]], 1)
            ok = (b > -.02).all(1)
            self.ftex.append(np.stack([gx.ravel()[ok], gy.ravel()[ok]], 1))
            self.fbar.append(b[ok])
            self.fver.append(np.tile([c[0] for c in t], (ok.sum(), 1)))
        self.ftex, self.fbar, self.fver = map(np.concatenate, (self.ftex, self.fbar, self.fver))
        keep = (self.ftex < S).all(1)
        self.ftex, self.fbar, self.fver = self.ftex[keep], self.fbar[keep], self.fver[keep]

    def skin_image(self, P, c):
        img = np.asarray(self.M.image(f"skins/{c['skin']}_2k.webp", 'RGB')).astype(float) / 255
        out = img * np.array(c.get('tone', (1, 1, 1)))
        # máscara do couro cabeludo: a pele africana traz o cabelo pintado
        ref = np.asarray(self.M.image('skins/young_african_male_2k.webp', 'L')).astype(float) / 255
        scalp = np.clip((.2 - ref) / .08, 0, 1)
        scalp[:, :1290] = 0
        scalp[:, 1680:] = 0
        yy, xx = np.mgrid[0:2048, 0:2048]
        hc = np.array(c['haircolor'])
        lum = img.mean(2, keepdims=True)
        k = scalp[..., None] * c.get('scalp', .92)
        out = out * (1 - k) + (hc * (.55 + 1.1 * lum / max(.05, lum[scalp > .5].mean()) * .5)) * k
        # sobrancelha: amostra a malha da peça e cola no texel mais próximo
        pos = (P[self.fver] * self.fbar[..., None]).sum(1)
        brow = self.M.proxy(c.get('brow', 'eyebrow001'), P)
        btex = np.asarray(self.M.image(brow['tex'])).astype(float) / 255
        r = np.random.default_rng(3).dirichlet([1, 1, 1], 700)
        t = brow['idx']
        bp = np.einsum('kj,tjc->tkc', r, brow['pos'][t]).reshape(-1, 3)
        bu = np.einsum('kj,tjc->tkc', r, brow['uv'][t]).reshape(-1, 2)
        bi = np.clip((bu * btex.shape[0]).astype(int), 0, btex.shape[0] - 1)
        ba = btex[bi[:, 1], bi[:, 0], 3]
        d, i = cKDTree(bp).query(pos, k=6, distance_upper_bound=.006)
        a = np.where(np.isfinite(d), np.r_[ba, 0][np.minimum(i, len(ba))], 0).mean(1) * c.get('browk', .85)
        self.blend(out, a, hc * .8)
        # barba e bigode por posição 3D em volta da boca
        m = self.mouth(P)
        rel = pos - m
        g = np.random.default_rng(5).random(len(pos))
        cheek = np.clip((.012 - rel[:, 1]) / .03, 0, 1) * np.clip((rel[:, 2] + .085) / .03, 0, 1)
        low = np.clip((.10 + rel[:, 1]) / .02, 0, 1)
        if c.get('stubble'):
            self.blend(out, cheek * low * c['stubble'] * (.6 + .4 * g) * self.off_lips(P, pos), hc * .8 + .1 * np.array([.5, .55, .6]))
        if c.get('beard'):
            self.blend(out, cheek * low * .95 * self.off_lips(P, pos), hc)
        if c.get('moustache'):
            w = c['moustache']
            y = rel[:, 1] - .013 + .28 * np.abs(rel[:, 0])
            a = np.clip((.0075 - np.abs(y)) / .003, 0, 1) * np.clip((w - np.abs(rel[:, 0])) / .006, 0, 1) * (rel[:, 2] > -.045)
            self.blend(out, a * .95, hc)
        if c.get('dirt'):
            n = cloth.noise(2048, 6, 5, 77)
            k = np.clip((n - .5) * 3, 0, 1)[..., None] * c['dirt']
            out = out * (1 - k) + out * np.array([.55, .48, .42]) * k
        if c.get('gloves'):
            hand = (yy > 1650) & (xx > 700) & (xx < 1560)
            out[hand] = np.array([.86, .84, .78]) * (.75 + .3 * lum[hand] / lum[hand].mean())
        return cloth.to_img(out)

    def mouth(self, P):
        i = self.fver[np.argmin(np.abs(self.ftex - np.array([1300 + 565, 360 + 700])).sum(1))][0]
        return P[i]

    def off_lips(self, P, pos):
        t = self.ftex - np.array([1300 + 568, 360 + 700])
        return np.clip((np.hypot(t[:, 0] / 36, t[:, 1] / 52) - 1) * 6, 0, 1)

    def blend(self, out, a, color):
        x, y = self.ftex[:, 0], self.ftex[:, 1]
        out[y, x] = out[y, x] * (1 - a[:, None]) + np.array(color) * a[:, None]

    def shell(self, P, N, sel, lift, color):
        """Casca de pelo (bigode, barba) sobre os triângulos do rosto escolhidos."""
        tris = []
        for f in self.M.faces:
            v = [c[0] for c in f]
            if all(q in sel for q in v):
                tris += [[v[0], v[i], v[i + 1]] for i in range(1, len(v) - 1)]
        if not tris:
            return None
        tris = np.array(tris)
        ids, inv = np.unique(tris, return_inverse=True)
        k = np.array([sel[i] for i in ids])
        return ids, inv.reshape(-1, 3), P[ids] + N[ids] * (lift * k)[:, None]

    # ---------------------------------------------------------------- montagem
    def build(self, c):
        M = self.M
        P = M.shape(**c['body'], detail=c.get('detail'))
        P = self.curl(P, c.get('curl', .38))
        parts, hidden = [], set()
        body_w = self.W
        nrmB = normals(P, np.array([[f[0][0], f[i][0], f[i + 1][0]] for f in M.faces for i in range(1, len(f) - 1)]))
        hip = M.joint(P, dict(strategy='CUBE', cube_name='joint-l-upper-leg'))[1]
        knee = M.joint(P, dict(strategy='CUBE', cube_name='joint-l-knee'))[1]
        ankle = M.joint(P, dict(strategy='CUBE', cube_name='joint-l-ankle'))[1]
        arm = lambda W, b: W[:, [BONES.index('Left' + b), BONES.index('Right' + b)]].sum(1)
        for g in c['wear']:
            p = M.proxy(g['id'], P)
            W = (body_w[p['refs']] * p['refw'][..., None]).sum(1)
            comp = components(p)
            zone = np.array([g.get('zone', 1)] * len(p['pos']))
            keep = np.ones(len(p['idx']), bool)
            if 'split' in g:
                lab = np.zeros(len(p['pos']), int)
                for k in np.unique(comp):
                    q = p['pos'][comp == k, 1]
                    lab[comp == k] = 0 if q.min() < knee else 1
                zone = np.where(lab == 0, 2, 1)
                if g['split'] == 'lower':
                    keep &= (lab[p['idx']] == 0).all(1)
                if g['split'] == 'upper':
                    keep &= (lab[p['idx']] == 1).all(1)
            else:
                lab = np.ones(len(p['pos']), int)
            gone = set(p['delete'])
            if g.get('hem'):
                y = ankle + (knee - ankle) * g['hem']
                keep &= ~((p['pos'][p['idx'], 1] < y).all(1) & (lab[p['idx']] == 0).all(1)) if 'split' in g else ~(p['pos'][p['idx'], 1] < y).all(1)
                gone = {v for v in gone if P[v, 1] > y + .02}
            if g.get('sleeve'):
                # manga arregaçada: corta depois do cotovelo e devolve a pele
                el = [M.joint(P, dict(strategy='CUBE', cube_name=f'joint-{s}-elbow')) for s in 'lr']
                ha = [M.joint(P, dict(strategy='CUBE', cube_name=f'joint-{s}-hand')) for s in 'lr']

                def along(q):
                    s = (q[..., 0] < 0).astype(int)
                    e, h = np.array(el)[s], np.array(ha)[s]
                    d = h - e
                    return ((q - e) * d).sum(-1) / (d * d).sum(-1)
                far = (along(p['pos']) > g['sleeve']) & (W[:, [BONES.index(b) for b in ('LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand')]].sum(1) > .3)
                keep &= ~far[p['idx']].any(1)
                gone = {v for v in gone if not (along(P[v]) > g['sleeve'] - .12 and self.W[v, [9, 10, 13, 14]].sum() > .3)}
            if g.get('split') == 'lower':
                wy = p['pos'][lab == 0][:, 1].max()
                gone = {v for v in gone if P[v, 1] < wy - .03}
            if g.get('split') == 'upper':
                wy = p['pos'][lab == 1][:, 1].min()
                gone = {v for v in gone if P[v, 1] > wy + .02}
            hidden |= gone
            img = M.image(p['tex']) if p['tex'] else None
            nor = M.image(p['nor'], 'RGB') if p['nor'] else None
            for z in (1, 0):
                s = keep & (lab[p['idx']] == z).all(1)
                if not s.any():
                    continue
                paint = g.get('lower' if z == 0 else 'paint') or g.get('paint')
                tint = zone[p['idx'][s][0, 0]] if 'split' in g else g.get('zone', 1)
                pic = paint(img) if paint else img
                puff = g.get('puff', 0)
                pos = p['pos'] + (normals_uv(p) * puff if puff else 0)
                parts.append(dict(pos=pos, uv=p['uv'], idx=p['idx'][s], W=W, img=pic, nor=nor, zone=tint, rough=g.get('rough', .92), dens=g.get('dens', 1.), key=p['id']))
        # peças procedurais
        if 'skirt' in c:
            s = c['skirt']
            H = P[self.body_idx, 1].max()
            pos, uv, tri, w, belt = cloth.skirt(P, self.body_idx, hip + s.get('waist', .13) * H, s.get('hem', .055) * H, s.get('flare', .2), s.get('pleat', .05))
            W = np.zeros((len(pos), len(BONES)))
            W[:, 0], W[:, 15], W[:, 19] = w.T
            img, h = s['cloth']
            parts.append(dict(pos=pos, uv=uv, idx=tri, W=W, img=img, nor=height_normal(h, 1.5), zone=2, rough=.95, dens=.7, key='skirt'))
            top = hip + s.get('waist', .13) * H
            for p in parts:
                if p['zone'] == 1:
                    p['pos'] = cloth.tuck(p['pos'], top, *belt, p['W'][:, [9, 10, 13, 14]].sum(1))
                    low = (p['pos'][:, 1] < top - .03) & (p['W'][:, [9, 10, 13, 14]].sum(1) < .05)
                    p['idx'] = p['idx'][~low[p['idx']].any(1)]
            hidden |= {v for v in self.body_idx if ankle + .02 < P[v, 1] < top - .03 and self.W[v, [9, 10, 13, 14, 8, 12]].sum() < .3}
        hd = cloth.Head(P, self.body_idx[self.W[self.body_idx, 6] > .9], .013 if c.get('hair') else .004)
        if c.get('hat'):
            for pos, uv, tri, mat in cloth.hat(c['hat'], hd):
                img, h = c['hatcloth'].get(mat) or c['hatcloth']['cloth']
                W = np.zeros((len(pos), len(BONES)))
                W[:, 6] = 1
                parts.append(dict(pos=pos, uv=uv / np.maximum(uv.max(0), 1e-6), idx=tri, W=W, img=img, nor=height_normal(h, 1.2), zone=3 if mat != 'band' else 0, rough=.4 if mat == 'peak' else .9, dens=1.1, key='hat' + mat))
        hidden |= set(c.get('hide', []))
        if c.get('hair'):
            p = M.proxy(c['hair'], P)
            W = (body_w[p['refs']] * p['refw'][..., None]).sum(1)
            keep = np.ones(len(p['idx']), bool)
            pos = p['pos'].copy()
            if c.get('hat'):
                # o chapéu achata o cabelo: nada passa da copa
                lim = hd.y + (.02 if c['hat'] in ('ladyhat', 'girlhat') else .004)
                keep = (pos[p['idx'], 1] < lim + .035).any(1)
                up = pos[:, 1] > lim
                pos[up, 1] = lim + (pos[up, 1] - lim) * .3
                q = np.hypot((pos[:, 0]) / hd.rx, (pos[:, 2] - hd.cz) / hd.rz)
                f = np.where((pos[:, 1] > lim - .02) & (q > .97), .97 / np.maximum(q, 1e-6), 1)
                pos[:, 0] *= f
                pos[:, 2] = hd.cz + (pos[:, 2] - hd.cz) * f
            a = np.asarray(M.image(p['tex'])).astype(float) / 255
            hc = np.array(c['haircolor'])
            col = hc * (.35 + .95 * a[..., :3].mean(2, keepdims=True) ** 1.3)
            parts.append(dict(pos=pos, uv=p['uv'], idx=p['idx'][keep], W=W, img=cloth.to_img(col, np.clip(a[..., 3] * 1.35, 0, 1)), nor=None, zone=0, rough=.55, dens=1., key='hair', hair=True))
        b = M.body(P, hidden)
        parts.insert(0, dict(pos=b['pos'], uv=b['uv'], idx=b['idx'], W=self.W[b['refs'][:, 0]], img=self.skin_image(P, c), nor=None, zone=0, rough=.58, dens=1.15, key='body', mh=b['refs'][:, 0]))
        parts.append(self.eyes(P))
        for f in self.fur(P, nrmB, c):
            parts.append(f)
        J = np.array([M.joint(P, self.rig[b]['head']) for b in BONES])
        return self.merge(c, parts, J, P)

    def eyes(self, P):
        _, verts, uv, tri = self.eye
        pos = verts(P)
        W = np.zeros((len(pos), len(BONES)))
        W[:, 6] = 1
        return dict(pos=pos, uv=uv, idx=tri, W=W, img=self.M.image('eyes/brown.webp'), nor=None, zone=0, rough=.12, dens=2.2, key='eyes')

    def load_eyes(self, folder):
        refs, scale, mode = [], [None] * 3, ''
        for l in (folder / 'low-poly.mhclo').read_text().splitlines():
            p = l.split()
            if not p or p[0].startswith('#'):
                continue
            if p[0] == 'verts':
                mode = 'v'
            elif p[0] in ('x_scale', 'y_scale', 'z_scale'):
                scale['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3]) * .1)
            elif mode and p[0].isdigit():
                refs.append([float(x) for x in p] if len(p) >= 9 else [float(p[0])] * 3 + [1, 0, 0, 0, 0, 0])
        refs = np.array(refs)
        vt, key, vi, uv, tri = [], {}, [], [], []
        for l in (folder / 'low-poly.obj').read_text().splitlines():
            p = l.split()
            if p and p[0] == 'vt':
                vt.append([float(p[1]), 1 - float(p[2])])
            if p and p[0] == 'f':
                ids = []
                for q in p[1:]:
                    a, b = [int(x) - 1 for x in q.split('/')[:2]]
                    if (a, b) not in key:
                        key[a, b] = len(vi)
                        vi.append(a)
                        uv.append(vt[b])
                    ids.append(key[a, b])
                tri += [[ids[0], ids[i], ids[i + 1]] for i in range(1, len(ids) - 1)]
        vi = np.array(vi)

        def verts(P):
            s = np.array([abs(P[a, k] - P[b, k]) / q for k, (a, b, q) in enumerate(scale)])
            r = refs[:, :3].astype(int)
            return ((P[r] * refs[:, 3:6, None]).sum(1) + refs[:, 6:9] * .1 * s)[vi]
        self.eye = refs, verts, np.array(uv), np.array(tri)

    def fur(self, P, N, c):
        out = []
        m = self.mouth(P)
        rel = P[self.body_idx] - m
        head = self.W[self.body_idx, 6] > .8
        col = np.array(c['haircolor'])
        r = np.random.default_rng(11)
        tex = np.zeros((128, 128, 3)) + col * (.55 + .9 * np.asarray(Image.fromarray(r.random((8, 128)).astype(np.float32)).resize((128, 128), Image.BICUBIC)))[..., None]
        # recuo dos lábios: os vértices da boca ficam de fora
        if c.get('moustache'):
            w = c['moustache'] * 1.05
            y = rel[:, 1] - .013 + .28 * np.abs(rel[:, 0])
            k = np.clip((.011 - np.abs(y)) / .006, 0, 1) * np.clip((w - np.abs(rel[:, 0])) / .01, 0, 1) * (rel[:, 2] > -.035) * head
            sel = {int(v): float(q) for v, q in zip(self.body_idx, k) if q > .02}
            s = self.shell(P, N, sel, .0065, col)
            if s:
                ids, tri, pos = s
                out.append(self.furpart(P, ids, tri, pos, tex))
        if c.get('beard'):
            k = np.clip((.002 - rel[:, 1]) / .02, 0, 1) * np.clip((rel[:, 2] + .08) / .03, 0, 1) * np.clip((.095 + rel[:, 1]) / .02, 0, 1) * head
            lips = np.hypot(rel[:, 0] / .03, rel[:, 1] / .014) < 1
            k[lips] = 0
            sel = {int(v): float(q) for v, q in zip(self.body_idx, k) if q > .02}
            s = self.shell(P, N, sel, c['beard'], col)
            if s:
                ids, tri, pos = s
                pos[:, 1] -= c['beard'] * .6
                out.append(self.furpart(P, ids, tri, pos, tex))
        return out

    def furpart(self, P, ids, tri, pos, tex):
        uv = np.stack([pos[:, 0] * 9 + .5, (pos[:, 1] - pos[:, 1].min()) * 8], 1) % 1.0001
        return dict(pos=pos, uv=uv, idx=tri, W=self.W[ids], img=cloth.to_img(tex), nor=None, zone=0, rough=.8, dens=.6, key='fur')

    # ---------------------------------------------------------------- atlas
    def merge(self, c, parts, J, P):
        charts = []
        for pi, p in enumerate(parts):
            p['img'] = p['img'].convert('RGBA')
            iw, ih = p['img'].size
            used = np.unique(p['idx'])
            remap = -np.ones(len(p['pos']), int)
            remap[used] = np.arange(len(used))
            for k in ('pos', 'uv', 'W'):
                p[k] = p[k][used]
            p['idx'] = remap[p['idx']]
            n = len(used)
            e = np.concatenate([p['idx'][:, [0, 1]], p['idx'][:, [1, 2]]])
            nc, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
            t = p['idx']
            ar3 = np.linalg.norm(np.cross(p['pos'][t[:, 1]] - p['pos'][t[:, 0]], p['pos'][t[:, 2]] - p['pos'][t[:, 0]]), axis=1) / 2
            px = p['uv'] * [iw, ih]
            d1, d2 = px[t[:, 1]] - px[t[:, 0]], px[t[:, 2]] - px[t[:, 0]]
            ar2 = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / 2
            boxes = []
            for k in range(nc):
                q = px[lab == k]
                boxes.append([*np.floor(q.min(0)), *np.ceil(q.max(0))])
            boxes = np.array(boxes)
            # ilhas sobrepostas ou vizinhas viram uma só
            grp = np.arange(nc)
            if nc > 1:
                pad = 3
                for i in range(nc):
                    a = boxes[i]
                    hit = (boxes[:, 0] < a[2] + pad) & (boxes[:, 2] > a[0] - pad) & (boxes[:, 1] < a[3] + pad) & (boxes[:, 3] > a[1] - pad)
                    small = (boxes[:, 2] - boxes[:, 0]) * (boxes[:, 3] - boxes[:, 1]) < 9000
                    for j in np.nonzero(hit & (small | (np.arange(nc) == i)) if (a[2] - a[0]) * (a[3] - a[1]) < 9000 else hit & contained(boxes, a))[0]:
                        gi, gj = grp[i], grp[j]
                        if gi != gj:
                            grp[grp == gj] = gi
            for g in np.unique(grp):
                m = np.isin(lab, np.nonzero(grp == g)[0])
                bx = boxes[grp == g]
                b = [bx[:, 0].min(), bx[:, 1].min(), bx[:, 2].max(), bx[:, 3].max()]
                tm = m[t[:, 0]]
                a3, a2 = ar3[tm].sum(), max(ar2[tm].sum(), 1)
                dens = p['dens'] * (1.9 if p['key'] == 'body' and b[0] > 1250 * iw / 2048 and b[3] - b[1] > 400 * iw / 2048 else 1)
                charts.append(dict(part=pi, verts=np.nonzero(m)[0], box=b, scale=np.sqrt(a3 / a2) * dens))
        lo, hi, best = 20., 3000., None
        for _ in range(22):
            mid = (lo + hi) / 2
            r = pack(charts, mid, ATLAS)
            if r:
                best, lo = (mid, r), mid
            else:
                hi = mid
        dens, place = best
        col = np.zeros((ATLAS, ATLAS, 4), np.float32)
        nor = np.zeros((ATLAS, ATLAS, 3), np.float32) + [.5, .5, 1]
        cov = np.zeros((ATLAS, ATLAS), bool)
        for ch, (x, y, w, h, s) in zip(charts, place):
            p = parts[ch['part']]
            b = ch['box']
            src = tuple(b)
            pad = 2 / s
            box = (b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad)
            im = crop(p['img'], box, (w, h))
            col[y:y + h, x:x + w] = np.asarray(im, np.float32) / 255
            if p['nor'] is not None:
                ns = p['nor'].size[0] / p['img'].size[0]
                nn = crop(p['nor'], tuple(q * ns for q in box), (w, h))
                nor[y:y + h, x:x + w] = np.asarray(nn, np.float32)[..., :3] / 255
            cov[y:y + h, x:x + w] = True
            v = ch['verts']
            iw, ih = p['img'].size
            u = p['uv'][v] * [iw, ih]
            p.setdefault('uv2', np.zeros_like(p['uv']))[v] = (np.array([x, y]) + (u - [box[0], box[1]]) * s) / ATLAS
        # preenche o vazio com a cor vizinha para o mipmap não sangrar preto
        fill = Image.fromarray((np.dstack([col[..., :3] * (col[..., 3:] > .4), (col[..., 3] > .4).astype(np.float32)]) * 255).astype(np.uint8), 'RGBA')
        acc = np.zeros((ATLAS, ATLAS, 3), np.float32)
        got = np.zeros((ATLAS, ATLAS), bool)
        base = np.asarray(fill).astype(np.float32) / 255
        for r in (0, 2, 5, 12, 40):
            q = base if r == 0 else np.asarray(fill.filter(ImageFilter.BoxBlur(r))).astype(np.float32) / 255
            ok = (q[..., 3] > (.99 if r == 0 else .004)) & ~got
            acc[ok] = q[ok, :3] / q[ok, 3:]
            got |= ok
        acc[~got] = col[cov][:, :3].mean(0)
        pos = np.concatenate([p['pos'] for p in parts])
        uv = np.concatenate([p['uv2'] for p in parts])
        W = np.concatenate([p['W'] for p in parts])
        zone = np.concatenate([np.full(len(p['pos']), p['zone']) for p in parts])
        rough = np.concatenate([np.full(len(p['pos']), p['rough']) for p in parts])
        off = np.cumsum([0] + [len(p['pos']) for p in parts])
        idx = np.concatenate([p['idx'] + o for p, o in zip(parts, off)])
        part = np.concatenate([np.full(len(p['pos']), i) for i, p in enumerate(parts)])
        nrm = np.zeros_like(pos)
        for i, p in enumerate(parts):
            nn = weld_normals(p['pos'], p['idx'])
            if p.get('hair'):
                hc = J[6] + [0, .09, .02]
                d = p['pos'] - hc
                nn = nn * .35 + d / np.linalg.norm(d, axis=1, keepdims=True) * .8
                nn /= np.linalg.norm(nn, axis=1, keepdims=True)
            nrm[off[i]:off[i + 1]] = nn
        k = c['stature'] / P[self.body_idx, 1].max()
        pos, J = pos * k, J * k
        ao = occlusion(pos, nrm, idx)
        return dict(name=c['name'], pos=pos, nrm=nrm, uv=uv, W=W, zone=zone, rough=rough, idx=idx, ao=ao, part=part, keys=[p['key'] for p in parts], J=J,
                    color=np.dstack([acc, col[..., 3]]), normal=nor, dens=dens, height=pos[:, 1].max())


def contained(boxes, a):
    return (boxes[:, 0] >= a[0] - 2) & (boxes[:, 1] >= a[1] - 2) & (boxes[:, 2] <= a[2] + 2) & (boxes[:, 3] <= a[3] + 2)


def crop(img, box, size):
    x0, y0, x1, y1 = box
    m = 8
    a = np.pad(np.asarray(img), ((m, m), (m, m), (0, 0)), mode='edge')
    big = Image.fromarray(a, img.mode)
    x0, y0, x1, y1 = np.clip([x0 + m, y0 + m, x1 + m, y1 + m], 0, big.size[0])
    f = max((x1 - x0) / size[0], (y1 - y0) / size[1])
    return big.resize(size, Image.LANCZOS if f > 1.2 else Image.BICUBIC, box=(x0, y0, max(x1, x0 + 1), max(y1, y0 + 1)))


def pack(charts, dens, size):
    """Empacota os retângulos por linha do horizonte (skyline)."""
    rects = []
    for i, c in enumerate(charts):
        s = min(c['scale'] * dens, 1.)
        b = c['box']
        rects.append((i, max(3, int(np.ceil((b[2] - b[0]) * s)) + 4), max(3, int(np.ceil((b[3] - b[1]) * s)) + 4), s))
    if sum(r[1] * r[2] for r in rects) > size * size:
        return None
    sky = np.zeros(size, int)
    out = [None] * len(charts)
    for i, w, h, s in sorted(rects, key=lambda r: (-r[2], -r[1])):
        if w > size or h > size:
            return None
        win = np.lib.stride_tricks.sliding_window_view(sky, w)
        top = win.max(1)
        x = int(np.argmin(top))
        y = int(top[x])
        if y + h > size:
            return None
        sky[x:x + w] = y + h
        out[i] = (x, y, w, h, s)
    return out


def rot(ax, a):
    x, y, z = ax
    c, s = np.cos(a), np.sin(a)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def normals(P, tri):
    n = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
    out = np.zeros_like(P)
    for k in range(3):
        np.add.at(out, tri[:, k], n)
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def weld_normals(pos, tri):
    _, inv = np.unique(np.round(pos * 2e4).astype(int), axis=0, return_inverse=True)
    inv = inv.ravel()
    Q = np.zeros((inv.max() + 1, 3))
    Q[inv] = pos
    return normals(Q, inv[tri])[inv]


def normals_uv(p):
    return weld_normals(p['pos'], p['idx'])


def components(p):
    _, inv = np.unique(np.round(p['pos'] * 1e5).astype(int), axis=0, return_inverse=True)
    inv = inv.ravel()
    t = inv[p['idx']]
    n = inv.max() + 1
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]])
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1][inv]


def height_normal(h, k):
    gx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
    gy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    n = np.dstack([-gx * k, gy * k, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8), 'RGB')


def occlusion(pos, nrm, tri, rays=72):
    """Oclusão ambiente por vértice: fração do céu visível, com o chão refletindo pouco."""
    import trimesh
    mesh = trimesh.Trimesh(pos, tri, process=False)
    g = np.random.default_rng(1)
    u, v = (np.arange(rays) + .5) / rays, (np.arange(rays) * .618034) % 1
    r, th = np.sqrt(u), 2 * np.pi * v
    loc = np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(1 - u)], 1)
    best = None
    for sgn in (1, -1):
        n = nrm * sgn
        a = np.where(np.abs(n[:, :1]) > .9, [[0, 1., 0]], [[1., 0, 0]])
        t = np.cross(n, a)
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
        b = np.cross(n, t)
        D = (t[:, None] * loc[None, :, :1] + b[:, None] * loc[None, :, 1:2] + n[:, None] * loc[None, :, 2:])
        O = np.repeat(pos + n * .004, rays, 0)
        hit = mesh.ray.intersects_any(O, D.reshape(-1, 3)).reshape(-1, rays)
        q = 1 - hit.mean(1)
        if best is None:
            best = q
        else:
            best = np.where(best < .12, np.maximum(best, q * .8), best)
    _, inv = np.unique(np.round(pos * 2e4).astype(int), axis=0, return_inverse=True)
    inv = inv.ravel()
    s = np.zeros(inv.max() + 1)
    np.add.at(s, inv, best)
    return np.clip((s / np.bincount(inv))[inv], 0, 1)


def main():
    mpfb, forge, eyes, out = map(Path, sys.argv[1:5])
    only = sys.argv[5:] or None
    out.mkdir(parents=True, exist_ok=True)
    B = Builder(mpfb, forge)
    B.load_eyes(eyes)
    (out / 'order.txt').write_text(json.dumps([c['name'] for c in CAST]))
    for c in CAST:
        if only and c['name'] not in only:
            continue
        t0 = time.time()
        r = B.build(c)
        n = len(r['pos'])
        o = np.argsort(-r['W'], 1)[:, :4]
        w = np.take_along_axis(r['W'], o, 1)
        w /= w.sum(1, keepdims=True)
        lo, hi = r['pos'].min(0), r['pos'].max(0)
        raw = dict(pos=r['pos'].astype('<f4'), nrm=r['nrm'].astype('<f4'), uv=r['uv'].astype('<f4'), joints=o.astype('u1'), weights=w.astype('<f4'),
                   ao=r['ao'].astype('<f4'), zone=r['zone'].astype('u1'), rough=r['rough'].astype('<f4'), part=r['part'].astype('u1'), idx=r['idx'].astype('<u4'))
        with open(out / f"{r['name']}.raw", 'wb') as f:
            for k, a in raw.items():
                f.write(a.tobytes())
        Image.fromarray((np.clip(r['color'], 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(out / f"{r['name']}.png")
        Image.fromarray((np.clip(r['normal'], 0, 1) * 255 + .5).astype(np.uint8), 'RGB').save(out / f"{r['name']}_n.png")
        meta = dict(name=r['name'], verts=n, tris=len(r['idx']), height=float(r['height']), keys=r['keys'], joints=r['J'].round(5).tolist(), min=lo.tolist(), max=hi.tolist())
        (out / f"{r['name']}.json").write_text(json.dumps(meta))
        print(f"{r['name']:12s} {n} v {len(r['idx'])} t  alt {r['height']:.2f} m  dens {r['dens']:.0f} px/m  {time.time() - t0:.1f} s", flush=True)


if __name__ == '__main__':
    main()
