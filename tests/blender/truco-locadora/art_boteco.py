"""Impressos do boteco. Marcas e textos inventados."""
import math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
R = random.Random(7)
F = lambda n, s: ImageFont.truetype(f'fonts/{n}.ttf', s)
def ct(d, x, y, t, f, c, **k): d.text((x, y), t, font=f, fill=c, anchor='mm', **k)
def aged(im, k=.10, cor=(120, 90, 40)):
    a = np.asarray(im.convert('RGB')).astype('f'); h, w = a.shape[:2]
    n = np.asarray(Image.fromarray((np.random.default_rng(3).random((h // 24 + 2, w // 24 + 2)) * 255).astype('uint8')).resize((w, h), Image.BICUBIC)).astype('f')[..., None] / 255
    g = np.random.default_rng(4).normal(0, 3, (h, w, 1)); a = a * (1 - k * n) + np.array(cor) * k * n + g
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
def cachaca(i, nome, sub, a, b, c, fonte):
    im = Image.new('RGB', (512, 640), a); d = ImageDraw.Draw(im); d.rectangle((18, 18, 494, 622), outline=b, width=6); d.rectangle((32, 32, 480, 608), outline=b, width=2)
    ct(d, 256, 84, 'CACHAÇA', F('BarlowCondensed-Bold', 54), b)
    d.ellipse((126, 130, 386, 390), fill=c, outline=b, width=5)
    if i % 3 == 0:   # cana
        for k in range(7): x = 180 + k * 26; d.line((x, 380, x + 14, 170), fill=b, width=9); d.arc((x - 40, 150, x + 20, 230), 270, 20, fill=b, width=5); d.arc((x + 10, 150, x + 70, 230), 160, 270, fill=b, width=5)
    elif i % 3 == 1: # serra e rio
        d.polygon([(130, 300), (190, 210), (236, 268), (290, 180), (382, 300)], fill=b); [d.arc((130, 296 + j * 18, 382, 330 + j * 18), 200, 340, fill=a, width=5) for j in range(4)]
    else:            # galo
        d.ellipse((196, 210, 316, 330), fill=b); d.ellipse((288, 170, 340, 222), fill=b); d.polygon([(336, 190), (366, 200), (336, 208)], fill=a); d.polygon([(204, 250), (150, 170), (176, 260), (140, 250), (196, 300)], fill=b); d.line((246, 330, 240, 376), fill=b, width=8); d.line((270, 330, 276, 376), fill=b, width=8)
    f = F(fonte, 86); w = d.textlength(nome, font=f)
    if w > 430: f = F(fonte, int(86 * 430 / w))
    ct(d, 256, 452, nome, f, b); ct(d, 256, 520, sub, F('BarlowCondensed-Medium', 34), b); ct(d, 256, 572, '700 ml · 40% vol.', F('BarlowCondensed-Medium', 28), b)
    aged(im).save(f'art/cachaca{i}.png')
for i, a in enumerate((('Beira-Rio', 'ENVELHECIDA EM CARVALHO', '#efe2bf', '#5b2a12', '#d9b36a', 'Lobster-Regular'), ('Serra Alta', 'PURA DE ALAMBIQUE', '#17472f', '#f1e3b0', '#2f7a4e', 'AlfaSlabOne-Regular'), ('Galo Velho', 'TRADIÇÃO DE FAMÍLIA', '#a62019', '#f6e7bd', '#d95a2b', 'Rye-Regular'),
    ('Moenda', 'PRATA · DESCANSADA', '#f4f1e6', '#1e3a6b', '#bcd0e6', 'Ultra-Regular'), ('Vó Quitéria', 'COM CARQUEJA', '#e9c53c', '#4a1a10', '#f6e08a', 'Pacifico-Regular'), ('Porteira', 'RESERVA DO SÍTIO', '#2b1a12', '#e6b45a', '#6d3a1e', 'Limelight-Regular'))): cachaca(i, *a)
# cerveja
im = Image.new('RGB', (1024, 420), '#c8171d'); d = ImageDraw.Draw(im); d.rectangle((0, 0, 1024, 26), fill='#e9c46a'); d.rectangle((0, 394, 1024, 420), fill='#e9c46a')
for ox in (256, 768):
    d.ellipse((ox - 215, 50, ox + 215, 370), fill='#f7efd8', outline='#e9c46a', width=10); ct(d, ox, 130, 'CERVEJA', F('BarlowCondensed-Bold', 46), '#7b0d12'); ct(d, ox, 212, 'Caiçara', F('Lobster-Regular', 108), '#c8171d'); ct(d, ox, 300, 'PILSEN · 600 ml', F('BarlowCondensed-Bold', 38), '#7b0d12')
aged(im, .05).save('art/cerveja.png')
# cartaz da cerveja
im = Image.new('RGB', (900, 1300), '#f2c230'); d = ImageDraw.Draw(im)
for k in range(36):
    a = k * math.pi / 18; d.polygon([(450, 620), (450 + 1200 * math.cos(a), 620 + 1200 * math.sin(a)), (450 + 1200 * math.cos(a + .087), 620 + 1200 * math.sin(a + .087))], fill='#f7d765')
ct(d, 450, 170, 'Caiçara', F('Lobster-Regular', 230), '#b3121a', stroke_width=10, stroke_fill='#fff6df'); ct(d, 450, 330, 'A DO FIM DA TARDE', F('Anton-Regular', 66), '#7b0d12')
d.rounded_rectangle((360, 560, 540, 1180), 50, fill='#4a1f0a'); d.rounded_rectangle((410, 400, 490, 600), 22, fill='#4a1f0a'); d.rectangle((406, 390, 494, 424), fill='#d9b04a'); d.rounded_rectangle((372, 760, 528, 980), 14, fill='#f7efd8'); ct(d, 450, 870, 'Caiçara', F('Lobster-Regular', 46), '#c8171d'); d.rounded_rectangle((376, 580, 396, 1150), 10, fill='#8a4a20')
ct(d, 450, 1236, 'BEBA COM MODERAÇÃO', F('BarlowCondensed-Bold', 40), '#7b0d12'); aged(im, .12).save('art/cartaz.png')
# fiado
im = Image.new('RGB', (1000, 520), '#f3ead2'); d = ImageDraw.Draw(im); d.rectangle((22, 22, 978, 498), outline='#a3211b', width=12)
ct(d, 500, 180, 'FIADO SÓ', F('AlfaSlabOne-Regular', 150), '#a3211b'); ct(d, 500, 350, 'amanhã', F('Lobster-Regular', 190), '#1d4f8f'); aged(im, .2).save('art/fiado.png')
# lousa
im = Image.new('RGB', (900, 1200), '#23302a'); d = ImageDraw.Draw(im); g = F('PermanentMarker-Regular', 58); ct(d, 450, 110, 'HOJE TEM', F('PermanentMarker-Regular', 104), '#f5edd2')
for i, (a, b) in enumerate((('Torresmo', '18'), ('Bolinho de bacalhau', '24'), ('Pastel de feira', '9'), ('Caldinho de feijão', '12'), ('Linguiça acebolada', '26'), ('Ovo colorido', '4'), ('Rabo de galo', '10'), ('Cerveja 600', '14'))):
    y = 250 + i * 108; d.text((70, y), a, font=g, fill=('#f5edd2', '#f2d16b')[i % 2], anchor='lm'); d.text((830, y), b, font=g, fill='#f5edd2', anchor='rm')
a = np.asarray(im.filter(ImageFilter.GaussianBlur(1))).astype('f'); a += np.random.default_rng(1).normal(0, 9, a.shape[:2])[..., None]; Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save('art/lousa.png')
# TV com jogo
im = Image.new('RGB', (800, 600), '#2f8a3a'); d = ImageDraw.Draw(im)
for k in range(9): d.polygon([(k * 130 - 260, 600), (k * 130 - 130, 600), (k * 95 + 60, 150), (k * 95 - 35, 150)], fill=('#2f8f3c', '#37a146')[k % 2])
d.rectangle((0, 0, 800, 150), fill='#3b4256')
for _ in range(2600): x, y = R.randrange(800), R.randrange(145); d.ellipse((x, y, x + 6, y + 6), fill=R.choice(('#d8c9b0', '#b23a30', '#e6e6e6', '#3f63a8', '#cda24a', '#5a4636')))
d.line((0, 152, 800, 152), fill='white', width=5); d.line((330, 600, 420, 152), fill='white', width=5); d.arc((250, 290, 520, 430), 0, 360, fill='white', width=5)
for _ in range(15):
    x, y = R.randrange(40, 760), R.randrange(210, 560); c = R.choice(('#f2f2f2', '#c92a2a')); s = .5 + y / 600; d.rounded_rectangle((x, y, x + 16 * s, y + 26 * s), 5, fill=c); d.rectangle((x + 2, y + 26 * s, x + 14 * s, y + 40 * s), fill='#20242e'); d.ellipse((x + 3 * s, y - 13 * s, x + 14 * s, y), fill='#8a5a3a')
d.rectangle((40, 36, 330, 86), fill='#10131c'); d.text((56, 44), 'SAN 1 x 1 VIS  72:10', font=F('BarlowCondensed-Bold', 34), fill='#ffe14a'); im.filter(ImageFilter.GaussianBlur(2.2)).save('art/tv.png')
# neon
im = Image.new('RGB', (1000, 360), 'black'); d = ImageDraw.Draw(im); ct(d, 500, 170, 'Bar Boa Vista', F('Lobster-Regular', 170), '#ff3a2a'); im.save('art/neon.png')
