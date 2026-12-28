"""Capas VHS inventadas: fundo de HDRI (Poly Haven, CC0), atores Rocketbox (MIT) renderizados em atores.py e letreiro em fontes OFL.
capas.py <labs/locadora-1994/src/filmes.js> <atores> <saida> [ids]   → frente (440×800) e lombada (112×800) de cada filme."""
import sys, json, subprocess, os, zlib
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
from multiprocessing import Pool
from fundo import vista
JS, AT, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True); W, H, LB = 440, 800, 112; S = 2
F = lambda n, s: ImageFont.truetype(f'fonts/{n}.ttf', int(s * S))
FILMES = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"import('file://{os.path.abspath(JS)}').then(m=>console.log(JSON.stringify([...m.FILMES,m.LANCAMENTO])))"]))
SELO = dict(acao=('#c4161c', 'BRASA VÍDEO'), terror=('#1c1c1c', 'CREPÚSCULO'), comedia=('#e8a200', 'TRAPALHA FILMES'), romance=('#8c2f5c', 'LUA NOVA'), ficcao=('#1c4fa0', 'ORBITAL'), infantil=('#1b8a4b', 'PETECA VÍDEO'))
# fundo: (hdri, giro, inclinação, abertura, exposição); cor: (sombra, luz, força); atores: (nome, x, base, altura, espelha); letra: (fonte, tamanho, cor, contorno, y, estilo)
C = dict(
 rodovia=(('red_hill_straight', 170, -4, 62, .1), ('#2a0f05', '#ffb45c', .75), [('caminhoneiro', .5, .70, .66, 0)], ('Anton-Regular', 74, '#ffd23c', '#8a1207', .73, 'inclina')),
 cerrado=(('goegap', 90, 6, 70, -.2), ('#1c1405', '#ff9a3c', .85), [('soldado', .5, .78, .80, 0)], ('BlackOpsOne-Regular', 66, '#f4e6c0', '#2a1a08', .77, 'reto')),
 dirceu=(('potsdamer_platz', 60, 6, 70, -.9), ('#050a18', '#6fa8ff', .8), [('dirceu', .46, .74, .72, 0)], ('BebasNeue-Regular', 62, '#ffffff', None, .73, 'linhas')),
 cimento=(('empty_warehouse_01', 60, 4, 70, -.5), ('#0c0d12', '#ffcf8a', .6), [('pedreiro', .5, .76, .78, 0)], ('Anton-Regular', 92, '#ff4a1c', '#1a0500', .74, 'inclina')),
 refem=(('modern_buildings_night', 180, 12, 74, -.4), ('#03102a', '#9fd0ff', .5), [('executivo', .5, .76, .72, 1)], ('BebasNeue-Regular', 84, '#ff3b2e', None, .74, 'linhas')),
 polvora=(('quarry_01', 200, 2, 64, .2), ('#2b1204', '#ffc06a', .9), [('forasteiro', .5, .80, .74, 0)], ('Rye-Regular', 56, '#5a1206', '#f6dcae', .06, 'reto')),
 duasrodas=(('the_sky_is_on_fire', 0, 6, 70, .1), ('#200a24', '#ff8a5c', .55), [('forasteiro', .72, .72, .54, 1), ('mecanica', .36, .78, .70, 0)], ('Lobster-Regular', 62, '#fff2d0', '#a01640', .76, 'inclina')),
 voo611=(('mud_road_puresky', 0, 20, 70, -.2), ('#0a1c34', '#bfe0ff', .6), [('piloto', .5, .84, .72, 0)], ('Righteous-Regular', 58, '#ffe14a', '#12243c', .06, 'reto')),
 enfermeira=(('hospital_room', 90, 0, 80, -1.0), ('#020a06', '#8fd0a0', .85), [('enfermeira', .5, .74, .78, 0)], ('SpecialElite-Regular', 50, '#e8f2e4', None, .74, 'sangue')),
 porao=(('old_hall', 90, -4, 74, -1.0), ('#0a0410', '#b98cff', .7), [('vovo', .5, .76, .74, 0)], ('Creepster-Regular', 74, '#9cff4a', '#0a1c04', .75, 'reto')),
 acude=(('lake_pier', 90, 4, 64, -1.1), ('#010a10', '#6fc4c0', .9), [('grito', .5, 1.13, .52, 0)], ('Limelight-Regular', 60, '#d8fff4', None, .07, 'reto')),
 cirurgiao=(('vintage_measuring_lab', 90, 0, 80, -1.2), ('#0a0202', '#c4e0c0', .7), [('cirurgiao', .5, .78, .86, 0)], ('MetalMania-Regular', 74, '#e01010', '#120000', .75, 'sangue')),
 boneca=(('combination_room', 180, 0, 74, -1.1), ('#0c0308', '#ffb0c0', .65), [('menina', .5, .74, .78, 0)], ('Pacifico-Regular', 54, '#ff9ab8', '#2a0010', .72, 'reto')),
 missa=(('abandoned_church', 180, 6, 58, -1.3), ('#050505', '#d8d0c0', 1), [('padre', .30, 1.0, .50, 0)], ('AbrilFatface-Regular', 58, '#e8dcc0', None, .05, 'reto')),
 motosserra=(('misty_pines', 90, 2, 64, -1.0), ('#0a0000', '#ff5038', .85), [('grito', .5, .78, .76, 1)], ('MetalMania-Regular', 70, '#ff2010', '#000000', .75, 'sangue')),
 inquilino=(('hotel_room', 180, 0, 74, -1.4), ('#04060c', '#ffd890', .7), [('tradutora', .5, .76, .76, 0)], ('SpecialElite-Regular', 56, '#ffe8a8', None, .77, 'reto')),
 sogro=(('anniversary_lounge', 180, 0, 74, .2), ('#2a1a08', '#fff0c8', .35), [('sogro', .68, .72, .62, 0), ('noivo', .32, .78, .56, 0)], ('TitanOne-Regular', 60, '#ffe11c', '#c01414', .76, 'gordo')),
 sindica=(('st_fagans_interior', 180, 0, 74, .3), ('#102a2a', '#ffffff', .3), [('bagunceiro', .32, .76, .58, 0), ('sindica', .68, .76, .60, 0)], ('TitanOne-Regular', 62, '#ffffff', '#e0287c', .75, 'gordo')),
 defunto=(('nada', '#f6c81e', 0, 0, 0), ('#000000', '#ffffff', 0), [('padre2', .70, .80, .56, 0), ('noivo', .30, .80, .56, 1)], ('Bungee-Regular', 52, '#1a1a1a', '#ffffff', .06, 'gordo')),
 sitio=(('garden_nook', 0, 2, 70, .3), ('#12240a', '#fff6d0', .3), [('esposa', .28, .80, .50, 0), ('marido', .72, .80, .54, 0), ('menino2', .5, .84, .42, 0)], ('TitanOne-Regular', 54, '#ffef5a', '#1a7a2a', .06, 'gordo')),
 garcons=(('nada', '#e23a2a', 0, 0, 0), ('#000000', '#ffffff', 0), [('chef', .5, .80, .72, 0)], ('AlfaSlabOne-Regular', 56, '#fff4d8', '#5a0c06', .06, 'gordo')),
 marido=(('nada', '#7fd0e8', 0, 0, 0), ('#000000', '#ffffff', 0), [('marido', .64, .80, .64, 0), ('esposa', .30, .80, .52, 0)], ('Bungee-Regular', 56, '#ffffff', '#d01858', .06, 'gordo')),
 bode=(('farm_field', 0, 6, 66, .3), ('#2a1c08', '#ffe6a0', .6), [('padre2', .5, .80, .66, 0)], ('Ultra-Regular', 42, '#7a1c08', '#fff0c8', .06, 'reto')),
 troca=(('nada', '#2f9a5c', 0, 0, 0), ('#000000', '#ffffff', 0), [('sogro', .30, .80, .58, 1), ('officeboy', .70, .80, .56, 0)], ('TitanOne-Regular', 68, '#ffffff', '#0c3a20', .06, 'gordo')),
 helena=(('venice_sunset', 90, 6, 60, 0), ('#2a1010', '#ffd0a0', .55), [('helena', .66, .60, .52, 0), ('carteiro', .32, .72, .56, 0)], ('Pacifico-Regular', 50, '#fff4e4', None, .72, 'reto')),
 choveu=(('umhlanga_sunrise', 270, 4, 60, 0), ('#14243a', '#ffc8b4', .5), [('rapaz', .32, .74, .56, 0), ('moca', .68, .74, .56, 0)], ('Lobster-Regular', 62, '#ffffff', None, .75, 'reto')),
 danca=(('ballroom', 0, 4, 74, .1), ('#38100c', '#ffd890', .5), [('negro', .30, .76, .58, 0), ('dancarina', .68, .78, .62, 0)], ('Lobster-Regular', 66, '#ffe49a', '#7a1230', .76, 'inclina')),
 estacao=(('railway_bridges', 0, 2, 58, -.2), ('#0a0a0a', '#f0f0f0', 1), [('carteiro', .30, .76, .56, 0), ('farol', .68, .78, .56, 1)], ('AbrilFatface-Regular', 56, '#ffffff', None, .06, 'reto')),
 farol=(('simons_town_rocks', 90, 6, 60, -.5), ('#08182a', '#ffd8b0', .6), [('farol', .52, .66, .62, 0)], ('AbrilFatface-Regular', 58, '#ffffff', None, .70, 'reto')),
 tango=(('theater_01', 0, 2, 74, .1), ('#2a0608', '#ffcf90', .5), [('viuva', .32, .76, .58, 0), ('viuvo', .68, .76, .60, 0)], ('Limelight-Regular', 58, '#ffdc8a', '#5a0a14', .74, 'reto')),
 violino=(('music_hall_01', 0, 2, 70, .1), ('#241008', '#ffe0a8', .5), [('clara', .5, .74, .62, 0)], ('AbrilFatface-Regular', 54, '#fff4d8', None, .73, 'reto')),
 santarem=(('small_harbor_01', 0, 5, 60, 0), ('#1a1c2c', '#ffd4a0', .7), [('esposa', .40, .74, .60, 0)], ('AbrilFatface-Regular', 58, '#ffffff', None, .74, 'reto')),
 orion=(('subway_entrance', 180, 0, 84, -1.0), ('#01060e', '#58c8ff', .95), [('astronauta', .5, .74, .66, 0)], ('Audiowide-Regular', 46, '#d8f4ff', None, .74, 'linhas')),
 cromo=(('boiler_room', 90, 2, 78, -.8), ('#060812', '#ff6a3c', .7), [('cromo', .5, .76, .80, 0)], ('BlackOpsOne-Regular', 68, '#e8f0f8', '#c01c10', .75, 'metal')),
 semsol=(('shanghai_bund', 180, 8, 64, -.4), ('#0a0420', '#ff5aa0', .7), [('detetive', .46, .72, .62, 0)], ('Monoton-Regular', 50, '#ff8ad0', None, .70, 'neon')),
 itape=(('modern_buildings_night', 0, 14, 70, 0), ('#04240a', '#a8ff50', .85), [('menino2', .30, .80, .46, 0), ('padre2', .70, .80, .56, 0)], ('Bungee-Regular', 48, '#d4ff3a', '#0c3a08', .06, 'gordo')),
 memoria=(('mosaic_tunnel', 0, 0, 80, -.4), ('#0c0820', '#6af0e0', .8), [('memoria', .5, .76, .82, 0)], ('Audiowide-Regular', 52, '#ffffff', None, .75, 'corta')),
 ferrugem=(('peppermint_powerplant', 90, 4, 76, -.2), ('#241004', '#ffa050', .85), [('catador', .5, .78, .68, 0)], ('Righteous-Regular', 72, '#ffe0a0', '#8a2c08', .75, 'inclina')),
 relogio=(('old_hall', 270, 4, 74, 0), ('#20180a', '#ffe8a0', .75), [('avo', .64, .74, .60, 0), ('menino', .32, .80, .48, 0)], ('Righteous-Regular', 52, '#fff0b0', '#5a3408', .76, 'reto')),
 virus=(('vintage_measuring_lab', 270, 0, 78, -.6), ('#040c04', '#c8ff50', .8), [('cientista', .5, .74, .72, 0)], ('VT323-Regular', 92, '#d8ff60', None, .73, 'reto')),
 goleiro=(('stadium_01', 0, 6, 70, .2), ('#0a200c', '#ffffff', .25), [('menino', .5, .80, .66, 0)], ('TitanOne-Regular', 58, '#ffffff', '#1450b8', .76, 'gordo')),
 ilha=(('simons_town_rocks', 0, 6, 66, .2), ('#083048', '#fff0c0', .4), [('garota', .28, .80, .48, 0), ('menino', .72, .80, .50, 1)], ('Righteous-Regular', 56, '#ffe860', '#0c4a78', .06, 'gordo')),
 circo=(('circus_arena', 90, 4, 74, .1), ('#200428', '#ff90d0', .4), [('garota', .5, .80, .60, 0)], ('Ultra-Regular', 46, '#ffe040', '#7a1090', .06, 'gordo')),
 dragao=(('ninomaru_teien', 180, 2, 68, .2), ('#0c280c', '#e0ffb0', .4), [('menino2', .5, .80, .62, 0)], ('TitanOne-Regular', 60, '#ff7a1c', '#fff4c0', .06, 'gordo')),
 quinze=(('leadenhall_market', 90, 2, 72, .1), ('#14103a', '#ffd890', .4), [('menino', .32, .80, .54, 0), ('garota', .68, .80, .54, 1)], ('AlfaSlabOne-Regular', 46, '#ffe050', '#20206a', .06, 'gordo')),
 natal=(('christmas_photo_studio_01', 0, 0, 70, .2), ('#2a0a06', '#ffdc98', .45), [('avo', .66, .78, .58, 0), ('garota', .32, .82, .48, 0)], ('Lobster-Regular', 70, '#ffffff', '#b01414', .06, 'gordo')),
 bicicleta=(('sunflowers', 90, 18, 70, .4), ('#0c3a6a', '#ffffff', .3), [('menino', .5, .84, .60, 1)], ('Righteous-Regular', 56, '#ffffff', '#d8480c', .06, 'gordo')),
 mapa=(('medieval_cafe', 180, 4, 68, .2), ('#2a1c08', '#ffeab0', .6), [('avo', .36, .78, .60, 1), ('garota', .70, .82, .48, 0)], ('Righteous-Regular', 68, '#fff0c0', '#6a3a0c', .06, 'gordo')),
 viaduto=(('hansaplatz', 90, 8, 70, -.6), ('#080410', '#ff8a30', .75), [('dirceu', .30, .66, .56, 1), ('dancarina', .70, .68, .56, 0), ('swat', .5, .80, .52, 0)], ('Anton-Regular', 78, '#ffffff', '#c01410', .74, 'inclina')))
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
def tinge(a, cor):
    s, l, k = rgb(cor[0]), rgb(cor[1]), cor[2]; y = a @ np.array([.3, .59, .11]); y = np.clip((y - .5) * 1.12 + .5, 0, 1)[..., None]
    return a * (1 - k) + np.where(y < .5, s + (l * .55 + s * .45 - s) * y * 2, (l * .55 + s * .45) * (2 - 2 * y) + (l * .55 + .45) * (2 * y - 1)) * k
def quebra(t, fonte, larg):
    p = t.split(); melhor = None
    for n in range(1, 5):
        def corta(i, k):
            if k == 1: yield [' '.join(p[i:])]; return
            for j in range(i + 1, len(p) - k + 2):
                for r in corta(j, k - 1): yield [' '.join(p[i:j])] + r
        if n > len(p): break
        L = min(corta(0, n), key=lambda L: max(fonte.getlength(x) for x in L)); m = max(fonte.getlength(x) for x in L)
        if m <= larg: return L
        if not melhor or m < melhor[0]: melhor = (m, L)
    return melhor[1]
def letreiro(img, t, L, w, h):
    nome, tam, cor, borda, y, est = L; t = t.upper() if nome not in ('Lobster-Regular', 'Pacifico-Regular', 'AbrilFatface-Regular', 'Limelight-Regular') else t; larg = w * .88
    while True:
        f = F(nome, tam); linhas = quebra(t, f, larg)
        if max(f.getlength(x) for x in linhas) <= larg and len(linhas) * f.size * .98 < h * .235: break
        tam *= .96
    lh = f.size * (.98 if nome != 'Pacifico-Regular' else 1.25); M = Image.new('L', (w, h)); B = Image.new('L', (w, h)); dm, db = ImageDraw.Draw(M), ImageDraw.Draw(B); y0 = y * h + (0 if y < .5 else (h * .215 - lh * len(linhas)) / 2); y0 = min(y0, h * (.945 if est != 'inclina' else .93) - lh * len(linhas))
    for i, x in enumerate(linhas):
        xy = (w / 2, y0 + lh * (i + .5)); dm.text(xy, x, 255, font=f, anchor='mm'); db.text(xy, x, 255, font=f, anchor='mm', stroke_width=int(S * (7 if est == 'gordo' else 4)))
    if est == 'inclina':
        T = (1, .10, -.10 * (y0 + lh * len(linhas) / 2), -.09 if len(linhas) < 4 else 0, 1, .045 * w if len(linhas) < 4 else 0); M, B = (q.transform((w, h), Image.AFFINE, T, Image.BICUBIC) for q in (M, B))
    if est == 'sangue':
        a = np.array(M); r = np.random.default_rng(zlib.crc32(t.encode())); ys = int(y0 + lh * len(linhas))
        for _ in range(26):
            x = r.integers(20, w - 20); col = np.where(a[:, x] > 200)[0]
            if len(col): cv2.line(a, (int(x), int(col[-1]) - 4), (int(x), int(col[-1] + r.integers(8, 46) * S / 2)), 255, int(r.integers(2, 4) * S / 1.5), cv2.LINE_AA)
        M = Image.fromarray(a)
    if est == 'linhas':
        a = np.array(M).astype(float); a[(np.arange(h) // (S * 3)) % 3 == 2] *= .25; M = Image.fromarray(a.astype('u1'))
    if est == 'corta':
        a = np.array(M); m = int(y0 + lh * len(linhas) * .5); a[m:] = np.roll(a[m:], 9 * S, 1); a[m - S:m + S] = 0; M = Image.fromarray(a)
    sombra = B.filter(ImageFilter.GaussianBlur(9 * S)); img.paste((0, 0, 0), (0, int(5 * S)), sombra.point(lambda v: int(v * .72)))
    if est == 'neon': img = ImageChops.screen(img, Image.merge('RGB', [M.filter(ImageFilter.GaussianBlur(10 * S)).point(lambda v, c=c: min(255, int(v * c * 1.6))) for c in rgb(cor)]))
    if borda:
        img.paste(tuple(int(v * 255) for v in rgb(borda)), (0, int(2 * S) if est == 'gordo' else 0), B)
        if est == 'gordo': img.paste(tuple(int(v * 255) for v in rgb(borda)), (0, int(5 * S)), B)
    if est == 'metal': g = np.linspace(0, 1, h); g = np.interp((np.arange(h) - y0) % lh / lh, [0, .45, .5, 1], [1, .62, .30, .95]); img.paste(Image.fromarray((np.clip(rgb(cor) * g[:, None, None] * np.ones((h, w, 3)), 0, 1) * 255).astype('u1')), (0, 0), M)
    else: img.paste(tuple(int(v * 255) for v in rgb(cor)), (0, 0), M)
    return img
def capa(fm):
    k = fm['id']; bg, cor, elenco, L = C[k]; w, h = W * S, H * S; rng = np.random.default_rng(zlib.crc32(k.encode()))
    if bg[0] == 'nada':
        c = rgb(bg[1]); yy, xx = np.mgrid[0:h, 0:w]; raio = (np.floor((np.arctan2(yy - h * .55, xx - w / 2) / (2 * np.pi) + .5) * 36) % 2); a = c * (1 + .10 * raio[..., None]) * (1.08 - .35 * np.hypot((xx - w / 2) / w, (yy - h * .5) / h)[..., None])
    else: a = tinge(np.clip(vista(bg[0], w, h, *bg[1:]), 0, 1), cor)
    img = Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1'))
    for n, x, base, alt, esp in elenco:
        f = f'{AT}/{n}.png'
        if not os.path.exists(f): continue
        p = Image.open(f).convert('RGBA'); p = p.transpose(Image.FLIP_LEFT_RIGHT) if esp else p; ah = int(alt * h); aw = int(ah * p.width / p.height); p = p.resize((aw, ah), Image.LANCZOS); q = np.array(p).astype(float) / 255
        c = q[..., :3]; m = c * (1 - cor[2] * .55) + tinge(c, (cor[0], cor[1], 1)) * cor[2] * .55; al = q[..., 3] * np.clip((1 - np.arange(ah) / ah) / .16, 0, 1)[:, None] if bg[0] != 'nada' else q[..., 3]
        P = Image.fromarray((np.clip(m * 1.12, 0, 1) * 255).astype('u1')); A = Image.fromarray((al * 255).astype('u1')); pos = (int(x * w - aw / 2), int(base * h - ah))
        if bg[0] == 'nada': img.paste((255, 255, 255), pos, A.filter(ImageFilter.MaxFilter(15)))
        else: img.paste((0, 0, 0), pos, A.filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * .5)))
        img.paste(P, pos, A)
    a = np.array(img).astype(float) / 255; y = np.arange(h) / h; topo = L[4] < .5
    a *= np.clip(1 - np.clip((y - (.60 if not topo else .80)) / .30, 0, 1) * .82, 0, 1)[:, None, None]; a *= np.clip(.42 + y / (.10 if not topo else .26), 0, 1)[:, None, None] if bg[0] != 'nada' else 1
    img = Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')); img = letreiro(img, fm['titulo'], L, w, h); d = ImageDraw.Draw(img); claro = (246, 240, 226)
    f = F('BarlowCondensed-Medium', 19)
    for i, x in enumerate(quebra(fm['frase'], f, w * .84)): d.text((w / 2, ((.045 if not topo else .335 if False else .845) * h) + i * 21 * S), x, claro, font=f, anchor='mm', stroke_width=S, stroke_fill=(0, 0, 0))
    cs, sl = SELO[fm['g']]; y0 = int(h * .955); d.rectangle((0, y0 - 6 * S, w, h), fill=tuple(int(v * 255) for v in rgb(cs))); d.text((12 * S, (y0 + h) / 2 - 3 * S), sl, (255, 255, 255), font=F('BarlowCondensed-Bold', 21), anchor='lm')
    d.text((w - 12 * S, (y0 + h) / 2 - 3 * S), 'VHS  ' + ('DUBLADO' if fm['som'] == 'D' else 'LEGENDADO'), (255, 255, 255), font=F('BarlowCondensed-Bold', 18), anchor='rm')
    a = np.array(img).astype(float); a += rng.normal(0, 5, a.shape[:2])[..., None]; img = Image.fromarray(np.clip(a, 0, 255).astype('u1')).resize((W, H), Image.LANCZOS); img.save(f'{OUT}/{k}.png')
    # lombada: faixa da cor do selo, título em pé e um rosto recortado da frente
    lw, lh = LB * S, H * S; base = (rgb(L[3] or cor[0]) * .8 + rgb(cor[0]) * .2) * 255; lb = Image.new('RGB', (lh, lw), tuple(int(v) for v in base)); dl = ImageDraw.Draw(lb); t = 62
    while F(L[0], t).getlength(fm['titulo']) > lh * .70: t *= .95
    lum = base @ np.array([.3, .59, .11]); dl.text((lh * .115, lw / 2), fm['titulo'], tuple(int(v * 255) for v in rgb(L[2])) if abs((rgb(L[2]) * 255) @ np.array([.3, .59, .11]) - lum) > 70 else ((255, 255, 255) if lum < 128 else (20, 20, 20)), font=F(L[0], t), anchor='lm')
    dl.rectangle((0, 0, lh * .085, lw), fill=tuple(int(v * 255) for v in rgb(cs))); dl.text((lh * .0425, lw / 2), 'VHS', (255, 255, 255), font=F('BarlowCondensed-Bold', 30), anchor='mm'); dl.rectangle((lh * .90, 0, lh, lw), fill=tuple(int(v * 255) for v in rgb(cs))); dl.text((lh * .95, lw / 2), GEN[fm['g']], (255, 255, 255), font=F('BarlowCondensed-Bold', 20), anchor='mm')
    lb.rotate(-90, expand=True, resample=Image.BICUBIC).resize((LB, H), Image.LANCZOS).save(f'{OUT}/{k}-lombada.png'); return k
GEN = dict(acao='AÇÃO', terror='TERROR', comedia='COMÉDIA', romance='ROMANCE', ficcao='FICÇÃO', infantil='INFANTIL')
if __name__ == '__main__':
    q = [x for x in FILMES if not sys.argv[4:] or x['id'] in sys.argv[4:]]; assert {x['id'] for x in FILMES} == set(C), {x['id'] for x in FILMES} ^ set(C)
    with Pool(2) as p: print(len(p.map(capa, q, 1)))
