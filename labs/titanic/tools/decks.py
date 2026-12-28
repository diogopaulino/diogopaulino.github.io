"""Planta do navio, convés por convés, para o mapa do app: contorno tirado do casco (hull.py) e compartimentos lidos dos planos
publicados em 1911 e 1912. s = metros da proa, x = bombordo positivo. approx = medida estimada, sem cota nos planos.
uso: python decks.py   (grava ../assets/decks.json)"""
import json, os
import numpy as np
import hull as H

HERE = os.path.dirname(os.path.abspath(__file__))
W = 99                                                                     # "até o costado"
# (id, nome, altura do piso sobre a quilha, início, fim)
DECKS = [('boat', 'Convés dos Botes', H.DECK['boat'], 57.0, 205.0), ('A', 'Convés A', H.DECK['A'], 57.0, 211.0), ('B', 'Convés B', H.DECK['B'], .5, 268.6), ('C', 'Convés C', H.DECK['C'], 0, 269), ('D', 'Convés D', H.DECK['D'], 0, 269),
         ('E', 'Convés E', H.DECK['E'], 0, 269), ('F', 'Convés F', H.DECK['F'], 0, 269), ('G', 'Convés G', H.DECK['G'], 0, 269), ('orlop', 'Orlop', 6.6, 0, 269), ('hold', 'Porão', H.DECK['tank'], 0, 269)]
E = True
# convés: [(nome, classe, s0, s1, x0, x1, cômodo 3D, estimado)]
R = {
    'boat': [('Ponte de comando', 'crew', 57.6, 64.6, -9, 9, 'bridge', 0), ('Camarote do capitão', 'crew', 64.6, 70, -6.1, 0, 0, E), ('Alojamento dos oficiais', 'crew', 64.6, 86, 0, 6.1, 0, 0), ('Alojamento dos oficiais', 'crew', 70, 93.6, -6.1, 0, 0, E),
             ('Sala Marconi', 'crew', 86, 91.4, 0, 6.1, 'marconi', E), ('Elevadores da 1ª classe', '1', 91.4, 93.6, -2.7, 2.7, 0, E), ('Grande Escadaria', '1', 93.6, 105.8, -8.5, 8.5, 'staircase', 0), ('Ginásio', '1', 107, 121, -7.1, -1.2, 'gym', 0),
             ('Teto do Salão da 1ª classe', '1', 121.6, 141.4, -8.3, 8.3, 0, 0), ('Casa dos maquinistas', 'crew', 142.6, 153.6, -5.2, 5.2, 0, 0), ('Escadaria de ré da 1ª classe', '1', 159.6, 168, -5.2, 5.2, 0, 0),
             ('Gaiuta das máquinas', 'machine', 169.6, 174.8, -3.6, 3.6, 0, 0), ('Entrada da 2ª classe', '2', 186, 188.4, -5.4, 5.4, 0, E), ('Teto do Salão de Fumar', '1', 188.4, 198.6, -7.4, 7.4, 0, 0)],
    'A': [('Camarotes da 1ª classe', '1', 64, 90, -10, 10, 0, 0), ('Elevadores da 1ª classe', '1', 90.1, 94.6, -6.2, 6.2, 'elevator', 0), ('Grande Escadaria', '1', 94.7, 104.7, -8.5, 8.5, 'staircase', 0), ('Salão de Leitura e Escrita', '1', 106, 121, 0, 9.4, 'writing', E),
          ('Camarotes da 1ª classe', '1', 106, 121, -9.4, -2.6, 0, E), ('Salão da 1ª classe', '1', 121.6, 141.4, -9.4, 9.4, 'lounge', 0), ('Corredor de ré', '1', 142.4, 159, 2.4, 5.4, 0, E), ('Chaminé e despensas', 'crew', 142.4, 159, -5.4, 2.4, 0, E),
          ('Escadaria de ré da 1ª classe', '1', 159.6, 168, -6, 6, 0, 0), ('Salão de Fumar', '1', 186, 199.5, -9.6, 9.6, 'smoking', 0), ('Café Varanda e Jardim de Palmeiras', '1', 200, 209, -9.4, 0, 0, E), ('Café Varanda e Jardim de Palmeiras', '1', 200, 209, 0, 9.4, 0, E)],
    'B': [('Castelo de proa', 'crew', 3, 39, -W, W, 0, 0), ('Camarotes da 1ª classe', '1', 58, 90, -W, W, 0, 0), ('Elevadores da 1ª classe', '1', 90.1, 94.6, -4.2, 4.2, 'elevator', 0), ('Grande Escadaria', '1', 94.7, 104.7, -8.5, 8.5, 0, 0),
          ('Suíte B-52', '1', 106, 120, 3, W, 'suite', E), ('Suíte B-51', '1', 106, 120, -W, -3, 0, E), ('Suítes e camarotes da 1ª classe', '1', 120, 158, -W, W, 0, 0), ('Recepção do restaurante e escadaria de ré', '1', 159.6, 170, -W, W, 0, 0),
          ('Restaurante à la carte', '1', 171, 189, -5.4, W, 'restaurant', E), ('Café Parisien', '1', 171, 189, -W, -5.8, 'cafe', E), ('Cozinha do restaurante', 'crew', 189, 196, -8, 8, 0, E), ('Salão de Fumar da 2ª classe', '2', 201, 212, -9, 9, 0, E), ('Tombadilho da 3ª classe', '3', 237, 266, -W, W, 0, 0)],
    'C': [('Refeitórios da tripulação', 'crew', 14, 39.6, -W, W, 0, E), ('Convés do poço de vante', '3', 39.8, 54.3, -W, W, 0, 0), ('Camarotes da 1ª classe', '1', 57, 90, -W, W, 0, 0), ('Elevadores da 1ª classe', '1', 90.1, 94.6, -4.2, 4.2, 'elevator', 0), ('Grande Escadaria', '1', 94.7, 104.7, -7, 7, 0, 0),
          ('Escritório do comissário', '1', 105, 111, -8, 0, 0, E), ('Camarotes da 1ª classe', '1', 111, 176, -W, W, 0, 0), ('Barbearia e hospital', '1', 176, 184, 0, W, 0, E), ('Biblioteca da 2ª classe', '2', 195, 212, -9, 9, 0, E), ('Convés do poço de ré', '3', 220.5, 236.7, -W, W, 0, 0),
          ('Salão geral da 3ª classe', '3', 237.5, 251, -W, 0, 0, 0), ('Salão de Fumar da 3ª classe', '3', 237.5, 251, 0, W, 0, 0), ('Máquina do leme', 'machine', 254, 264, -W, W, 0, 0)],
    'D': [('Alojamento dos foguistas', 'crew', 12, 40, -W, W, 0, 0), ('Área aberta da 3ª classe', '3', 41, 56, -W, W, 0, 0), ('Camarotes da 1ª classe', '1', 57.5, 88, -W, W, 0, 0), ('Elevadores da 1ª classe', '1', 90.1, 94.6, -4.2, 4.2, 'elevator', 0), ('Sala de Recepção e escadaria', '1', 94.7, 108, -W, W, 'reception', 0),
          ('Salão de Jantar da 1ª classe', '1', 108.5, 143, -W, W, 'dining', 0), ('Cozinha e copa', 'crew', 143.5, 182, -W, W, 0, 0), ('Salão de Jantar da 2ª classe', '2', 183, 204.5, -W, W, 0, 0), ('Camarotes da 2ª classe', '2', 205, 232, -W, W, 0, 0), ('Camarotes da 3ª classe', '3', 233, 252, -W, W, 0, 0)],
    'E': [('Alojamento dos marinheiros', 'crew', 12, 43, -W, W, 0, 0), ('Camarotes da 3ª classe', '3', 44, 57, -W, W, 0, 0), ('Scotland Road', 'crew', 58, 190, 6.2, 8.8, 0, 0), ('Alojamento da tripulação', 'crew', 58, 190, 9, W, 0, 0), ('Camarotes da 1ª classe', '1', 75, 142, -W, -5.4, 0, 0),
          ('Elevadores da 1ª classe', '1', 90.1, 94.6, -4.2, 4.2, 'elevator', 0), ('Caixas das caldeiras', 'machine', 70, 88, -4.8, 5.8, 0, E), ('Caixas das caldeiras', 'machine', 106, 156, -4.8, 5.8, 0, E), ('Praça de máquinas (vão)', 'machine', 160, 180, -5, 5.8, 0, E), ('Camarotes da 2ª classe', '2', 183, 214, -W, 5.8, 0, 0), ('Camarotes da 3ª classe', '3', 215, 250, -W, W, 0, 0)],
    'F': [('Foguistas', 'crew', 12, 28, -W, W, 0, 0), ('Camarotes da 3ª classe', '3', 28.5, 57, -W, W, 'third', 0), ('Quadra de squash (galeria)', '1', 58.5, 69, -W, 0, 0, E), ('Lavanderia e rouparia', 'crew', 58.5, 74, 1, W, 0, E), ('Piscina', '1', 76, 90, -W, -4.5, 'pool', E),
          ('Banho Turco', '1', 92.5, 108, -W, -4, 'turkish', E), ('Caixas das caldeiras', 'machine', 76, 106, -3.6, 5, 0, E), ('Salão de Jantar da 3ª classe', '3', 109.5, 143, -W, W, 0, 0), ('Cozinha da 3ª classe', 'crew', 146, 156, -W, W, 0, E), ('Camarotes dos maquinistas', 'crew', 160, 182, 7, W, 0, E),
          ('Praça de máquinas (vão)', 'machine', 158, 194, -6.5, 6.5, 0, 0), ('Camarotes da 2ª classe', '2', 195, 213, -W, W, 0, 0), ('Camarotes da 3ª classe', '3', 214, 246, -W, W, 0, 0)],
    'G': [('Foguistas', 'crew', 13, 28, -W, W, 0, 0), ('Camarotes da 3ª classe', '3', 28.5, 43, -W, W, 0, 0), ('Correio: triagem', 'crew', 44, 57, -W, W, 0, 0), ('Quadra de squash', '1', 58.5, 69, -W, 0, 0, E), ('Carvoeiras e caldeiras (vão)', 'machine', 70, 157, -W, W, 0, 0), ('Praça de máquinas (vão)', 'machine', 158, 196, -W, W, 0, 0),
          ('Despensas e frigoríficos', 'crew', 197, 214, -W, W, 0, E), ('Camarotes da 2ª e da 3ª classe', '3', 215, 238, -W, W, 0, 0)],
    'orlop': [('Porão 1', 'cargo', 14, 28, -W, W, 0, 0), ('Porão 2', 'cargo', 28.5, 43, -W, W, 0, 0), ('Sala do correio', 'crew', 44, 57, -W, 0, 0, E), ('Bagagem da 1ª classe', 'cargo', 44, 57, 0, W, 0, E), ('Caldeiras (vão)', 'machine', 58, 157, -W, W, 0, 0), ('Praça de máquinas (vão)', 'machine', 158, 196, -W, W, 0, 0), ('Câmaras frias', 'cargo', 197, 232, -W, W, 0, 0)],
    'hold': [('Pique de vante', 'tank', 6, 13, -W, W, 0, E), ('Porão 1', 'cargo', 13.5, 28, -W, W, 0, E), ('Porão 2', 'cargo', 28.5, 43, -W, W, 0, E), ('Porão 3', 'cargo', 43.5, 57.5, -W, W, 0, E), ('Sala de Caldeiras 6', 'machine', 58, 74.5, -W, W, 'boiler', E), ('Sala de Caldeiras 5', 'machine', 75, 92, -W, W, 0, E),
             ('Sala de Caldeiras 4', 'machine', 92.5, 109.5, -W, W, 0, E), ('Sala de Caldeiras 3', 'machine', 110, 127, -W, W, 0, E), ('Sala de Caldeiras 2', 'machine', 127.5, 144.5, -W, W, 0, E), ('Sala de Caldeiras 1', 'machine', 145, 157, -W, W, 0, E), ('Máquinas alternativas', 'machine', 157.5, 178, -W, W, 0, E),
             ('Turbina Parsons', 'machine', 178.5, 196, -W, W, 0, E), ('Dínamos', 'machine', 196.5, 215, -W, W, 0, E), ('Túneis dos eixos', 'machine', 215.5, 246, -W, W, 0, E)],
}


def outline(h, a, b, flat):
    """Contorno do convés, um ponto a cada ~3 m; nos conveses de cima a proa é a frente reta da superestrutura."""
    hh = H.DECK['A'] if flat else h; g = lambda s: H.half(s, hh + H.sheer(s) * (not flat) * .8)
    s = [v for v in np.arange(0, 269.1, .25) if a <= v <= b and g(v) > .05]; lo, hi = s[0], s[-1]
    n = np.unique(np.concatenate([[lo, hi], np.linspace(lo, hi, 90), lo + np.array([.5, 1.2, 2.2, 3.6]), hi - np.array([.5, 1.2, 2.2, 3.6])])); q = [(round(float(v), 2), round(g(v), 2)) for v in n]
    return q


def main():
    out = []
    for id_, name, h, a, b in DECKS:
        q = outline(h, a, b, id_ in ('boat', 'A')); S_, X_ = np.array(q).T; rooms = []
        for n, c, s0, s1, x0, x1, room, ap in R[id_]:
            s0, s1 = max(s0, S_[0] + .3), min(s1, S_[-1] - .3); w = lambda s: float(np.interp(s, S_, X_)) - .45; ss = [s0, *[v for v in S_ if s0 < v < s1], s1] if max(abs(x0), abs(x1)) > min(w(s0), w(s1)) else [s0, s1]
            lo = [[round(float(s), 1), round(max(x0, -w(s)), 1)] for s in ss]; hi = [[round(float(s), 1), round(min(x1, w(s)), 1)] for s in ss]; P = lo + hi[::-1]
            d = dict(name=n, cls=c, poly=P)
            if room:
                d['room'] = room
            if ap:
                d['approx'] = True
            rooms.append(d)
        out.append(dict(id=id_, name=name, h=h, outline=[[s, -x] for s, x in q] + [[s, x] for s, x in q[::-1]], rooms=rooms))
    p = HERE + '/../assets/decks.json'
    json.dump(dict(length=H.L, beam=round(H.HB * 2, 2), classes={'1': '1ª classe', '2': '2ª classe', '3': '3ª classe', 'crew': 'Tripulação e serviço', 'machine': 'Máquinas', 'cargo': 'Carga', 'tank': 'Tanques'}, decks=out), open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(os.path.getsize(p), {d['id']: (len(d['outline']), len(d['rooms'])) for d in out})


if __name__ == '__main__':
    main()
