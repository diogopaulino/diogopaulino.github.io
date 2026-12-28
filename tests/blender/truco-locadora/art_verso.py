from PIL import Image, ImageDraw
def verso(path, w=512, h=730):
    """Verso do baralho: treliça vermelha clássica, desenho próprio."""
    im = Image.new('RGB', (w * 2, h * 2), '#f6f0e2'); d = ImageDraw.Draw(im); m = 44; d.rounded_rectangle((m, m, w * 2 - m, h * 2 - m), 30, fill='#a81c22'); c = Image.new('L', im.size, 0); q = ImageDraw.Draw(c); s = 46
    for k in range(-60, 90): q.line((k * s, 0, k * s + h * 2, h * 2), fill=255, width=7); q.line((k * s, 0, k * s - h * 2, h * 2), fill=255, width=7)
    for i in range(90):
        for j in range(90): x, y = i * s + (j % 2) * s / 2, j * s / 2 + s / 4; q.ellipse((x - 6, y - 6, x + 6, y + 6), fill=255)
    a = Image.new('L', im.size, 0); ImageDraw.Draw(a).rounded_rectangle((m + 26, m + 26, w * 2 - m - 26, h * 2 - m - 26), 16, fill=255)
    from PIL import ImageChops
    im.paste('#f3dfc4', mask=ImageChops.multiply(c, a)); d.rounded_rectangle((m + 22, m + 22, w * 2 - m - 22, h * 2 - m - 22), 18, outline='#f6f0e2', width=8)
    x, y = w, h; d.ellipse((x - 150, y - 150, x + 150, y + 150), fill='#a81c22', outline='#f6f0e2', width=12)
    for k in range(8):
        import math; t = k * math.pi / 4; d.ellipse((x + 72 * math.cos(t) - 44, y + 72 * math.sin(t) - 44, x + 72 * math.cos(t) + 44, y + 72 * math.sin(t) + 44), fill='#f3dfc4')
    d.ellipse((x - 40, y - 40, x + 40, y + 40), fill='#a81c22', outline='#f6f0e2', width=8); im.resize((w, h), Image.LANCZOS).save(path)
