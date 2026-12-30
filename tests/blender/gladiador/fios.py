"""Atlas original de cartões de cabelo, compartilhado pelo Blender e pelo lab."""
from math import pi, sin
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw


def atlas_fios(tamanho=1024):
    rng = Random(11)
    escala = 2
    tamanho_amostra = tamanho * escala
    largura = tamanho_amostra // 4
    tom = Image.new('L', (tamanho_amostra, tamanho_amostra), 132)
    cobertura = Image.new('L', tom.size)
    cor = ImageDraw.Draw(tom)
    alfa = ImageDraw.Draw(cobertura)
    for faixa, n in enumerate((208, 168, 135, 103)):
        margem = faixa * largura
        for _ in range(n):
            raiz = min(0.978, max(0.022, rng.gauss(0.5, 0.19 + 0.023 * faixa)))
            inicio = min(0.14, abs(rng.gauss(0, 0.042)))
            fim = rng.uniform(0.50, 0.98)
            onda = rng.uniform(0.003, 0.038)
            fase = rng.uniform(0, 2 * pi)
            curva = rng.uniform(1.7, 5.3)
            calibre = rng.uniform(1.2, 2.5) * escala
            pigmento = rng.randrange(152, 246)
            opacidade = rng.randrange(203, 256)
            ultimo = None
            for k in range(40):
                t = k / 39
                x = raiz + t * (onda * sin(fase + curva * t) - 0.19 * (raiz - 0.5))
                x = margem + round(largura * min(0.986, max(0.014, x)))
                atual = (x, round(tamanho_amostra * (inicio + (fim - inicio) * t)))
                if ultimo is not None:
                    ponta = 1 - 0.72 * max(0, (t - 0.60) / 0.40)
                    espessura = max(1, round(calibre * (0.85 + 0.15 * sin(pi * t)) * ponta))
                    alfa.line((ultimo, atual), fill=round(opacidade * (0.57 + 0.43 * ponta)), width=espessura)
                    cor.line((ultimo, atual), fill=round(pigmento * (0.79 + 0.21 * t)), width=espessura + 1)
                ultimo = atual
    rgb = tom.resize((tamanho, tamanho), Image.Resampling.LANCZOS).convert('RGB')
    rgb.putalpha(cobertura.resize((tamanho, tamanho), Image.Resampling.LANCZOS))
    return rgb


if __name__ == '__main__':
    destino = Path(__file__).resolve().parents[3] / 'labs' / 'gladiador' / 'assets' / 'fios.webp'
    atlas_fios().save(destino, 'WEBP', quality=89, method=6, exact=True)
    atlas_fios(512).save(destino.with_stem('fios_512'), 'WEBP', quality=88, method=6, exact=True)
