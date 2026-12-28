"""Letreiros, cartazes e tela da TV da locadora."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
O = 'art/'; F = lambda n, s: ImageFont.truetype(f'fonts/{n}.ttf', s)
def salva(im, n): im.save(O + n + '.png')
def placa(n, t, cor, f='Righteous-Regular'):
    im = Image.new('RGB', (1024, 256), cor); d = ImageDraw.Draw(im); d.rounded_rectangle((16, 16, 1008, 240), 26, outline=(255, 246, 224), width=8); s = 150
    while F(f, s).getlength(t) > 900: s -= 4
    d.text((512, 124), t, (255, 246, 224), font=F(f, s), anchor='mm'); salva(im, n)
for k, t, c in (('acao', 'AÇÃO', '#b81820'), ('terror', 'TERROR', '#2b1238'), ('comedia', 'COMÉDIA', '#d98a00'), ('romance', 'ROMANCE', '#a8306c'), ('ficcao', 'FICÇÃO', '#1b4b9c'), ('infantil', 'INFANTIL', '#178048')): placa('placa-' + k, t, c)
def alfa(n, w, h, desenha, brilho=0):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); desenha(ImageDraw.Draw(im)); im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if brilho: g = im.filter(ImageFilter.GaussianBlur(brilho)); g.alpha_composite(im); im = g
    salva(im, n)
alfa('vitrine', 2048, 420, lambda d: (d.text((1024, 170), 'LOCADORA', '#ffd21f', font=F('Bungee-Regular', 300), anchor='mm', stroke_width=14, stroke_fill='#c01420'), d.text((1024, 370), 'VÍDEO  ·  GAME  ·  PIPOCA', '#ffffff', font=F('BarlowCondensed-Bold', 84), anchor='mm')))
alfa('neon-aberto', 1024, 384, lambda d: (d.text((512, 192), 'Aberto', '#ff5a78', font=F('Pacifico-Regular', 230), anchor='mm', stroke_width=3, stroke_fill='#ff2048')))
im = Image.new('RGB', (900, 640), '#fff6de'); d = ImageDraw.Draw(im); d.rectangle((0, 0, 900, 150), fill='#c4161c'); d.text((450, 76), 'SEJA LEGAL', '#fff6de', font=F('Bungee-Regular', 92), anchor='mm'); d.text((450, 290), 'REBOBINE', '#1c1712', font=F('TitanOne-Regular', 150), anchor='mm'); d.text((450, 420), 'a fita antes de devolver', '#1c1712', font=F('BarlowCondensed-Medium', 70), anchor='mm'); d.text((450, 550), 'Fita sem rebobinar: R$ 1,00', '#c4161c', font=F('BarlowCondensed-Bold', 76), anchor='mm'); salva(im, 'rebobine')
im = Image.new('RGB', (700, 960), '#12306c'); d = ImageDraw.Draw(im); d.text((350, 90), 'PREÇOS', '#ffd21f', font=F('Bungee-Regular', 120), anchor='mm')
for i, (a, b) in enumerate((('Catálogo', '2,00'), ('Lançamento', '3,00'), ('Atraso, por dia', '2,00'), ('Rebobinar', '1,00'), ('Pipoca', '0,50'))): d.text((40, 250 + i * 130), a, '#ffffff', font=F('BarlowCondensed-Bold', 78), anchor='lm'); d.text((660, 250 + i * 130), b, '#ffd21f', font=F('BarlowCondensed-Bold', 92), anchor='rm')
salva(im, 'precos')
# TV: chuvisco leve sobre um quadro do filme da casa
y, x = np.mgrid[0:360, 0:480]; r = np.random.default_rng(3); a = np.stack([40 + 90 * np.exp(-((x - 330) ** 2 + (y - 120) ** 2) / 9000), 50 + 60 * np.exp(-((x - 330) ** 2 + (y - 120) ** 2) / 14000), 90 + 60 * y / 360], -1); a[240:] *= .35; a += r.normal(0, 9, a.shape); a *= np.where(y % 3 == 0, .72, 1)[..., None]
im = Image.fromarray(np.clip(a, 0, 255).astype('u1')); d = ImageDraw.Draw(im); d.text((24, 22), 'PLAY ▶', '#e8ffe8', font=F('VT323-Regular', 48)); d.text((456, 310), '20:41', '#e8ffe8', font=F('VT323-Regular', 48), anchor='ra'); d.polygon([(60, 360), (60, 210), (110, 210), (110, 150), (170, 150), (170, 260), (230, 260), (230, 180), (260, 180), (260, 360)], fill=(8, 8, 18)); salva(im, 'tv-loja')
