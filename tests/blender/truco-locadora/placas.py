"""Render final: placa da sala, rostos por expressão e mãos com 2, 1 e 0 cartas. placas.py <wide|tall> <amostras> <saida>"""
import sys, os, json
import boteco as B
from cena import *; import gente as G
nome, sp, out = sys.argv[1], int(sys.argv[2]), os.path.abspath(sys.argv[3]) + '/' + sys.argv[1] + '/'; os.makedirs(out, exist_ok=True)
falta = lambda f: not os.path.exists(out + f)
L, P = B.monta(nome, sp, 1.0); S = bpy.context.scene; w, h = L['size']; info = {}
def caixa(c, rx, ry, dy=0):
    x, y = project(c); u = project(Vector(c) + S.camera.matrix_world.to_quaternion() @ Vector((1, 0, 0)))[0] - x
    r = [x - rx * u, y - ry * u + dy * u, x + rx * u, y + ry * u + dy * u]; r = [max(0, r[0]), max(0, r[1]), min(w, r[2]), min(h, r[3])]; return [int(v) // 2 * 2 for v in r]
for k, p in P.items():
    c = G.at(p, 'Head') + Vector((0, 0, .055)) + p['f'] * .07; info[k] = dict(rosto=caixa(c, .098, .125), mao=caixa(p['pega'] + Vector((0, 0, .03)), .115, .10))
if falta('info.json'): json.dump(info, open(out + 'info.json', 'w'))
print(info, flush=True)
if falta('placa.png'): render(out + 'placa.png'); print('placa', flush=True)
if nome == 'wide' and falta('copo-2.png'):
    # a placa larga saiu com o vidro antigo: só os copos são refeitos, e pack.py os encaixa
    info['copos'] = []
    for i, c in enumerate(L['copos']):
        (x, y) = project((c[0], c[1], .05)); q = 95 if i != 1 else 70; r = [int(x - q) // 2 * 2, int(y - q * 1.25) // 2 * 2, int(x + q) // 2 * 2, int(y + q * 1.25) // 2 * 2]; info['copos'].append(r); render(out + f'copo-{i}.png', r)
    json.dump(info, open(out + 'info.json', 'w'))
S.cycles.samples = max(48, sp // 2)
for k, p in P.items():
    for e, qs in B.EXP(None).items():
        for i, q in enumerate(qs):
            f = f'{k}-{e}-{i}.png'
            if falta(f): B.veste(p, q); render(out + f, info[k]['rosto'])
    B.veste(p, {}); print(k, flush=True)
    for n in (2, 1, 0):
        f = f'{k}-mao-{n}.png'
        if falta(f): B.leque(p, n); render(out + f, info[k]['mao'])
    B.leque(p, 3)
# sonda: a sala vista do centro da mesa, sem o pendente, que no navegador é luz com sombra
if nome == 'wide':
    for o in list(bpy.data.objects):
        if o.name.startswith(('pendente', 'bulbo')): o.hide_render = True
    c = S.camera; c.data.type = 'PANO'; c.data.panorama_type = 'EQUIRECTANGULAR'; c.data.dof.use_dof = False; c.location = (0, -.1, .1); c.rotation_euler = (math.pi / 2, 0, 0)
    S.render.resolution_x, S.render.resolution_y = 256, 128; S.render.image_settings.file_format = 'HDR'; S.view_settings.view_transform = 'Raw'; S.view_settings.look = 'None'; S.cycles.samples = 256; render(out + 'sonda.hdr')
print('fim', flush=True)
