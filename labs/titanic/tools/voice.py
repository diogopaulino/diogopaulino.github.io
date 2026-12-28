"""Grava a narração em português do Brasil.

    node --experimental-default-type=module tools/voice.mjs > falas.json
    python3 tools/voice.py falas.json assets/voice <pasta das vozes>

Vozes: Piper pt_BR faber (narrador) e cadu (relatos), treinadas em gravações CC0 (OHF-Voice). Baixe os pacotes
vits-piper-pt_BR-<voz>-medium em https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models.
Precisa de sherpa-onnx, numpy, scipy e ffmpeg. Só grava o que mudou e apaga o que ninguém mais fala.
"""
import json, os, re, subprocess, sys, tempfile

UN = 'zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split()
DZ = '_ _ vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.split()
CT = '_ cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos'.split()
FEM = 'pessoas pessoa libras milhas toneladas caldeiras fornalhas vítimas testemunhas horas crianças mulheres cabines malas cartas velas lâmpadas fileiras salas hélices refeições colheres garrafas portas viagens semanas léguas'.split()


def words(n, fem=False):
    """Número por extenso, até 999.999, concordando com o substantivo."""
    if n >= 1000:
        k, r = divmod(n, 1000)
        head = 'mil' if k == 1 else words(k, fem) + ' mil'
        return head if not r else head + (' e ' if r < 100 or r % 100 == 0 else ' ') + words(r, fem)
    if n == 100: return 'cem'
    if n > 100:
        c, r = divmod(n, 100)
        h = CT[c].replace('os', 'as') if fem and c > 1 else CT[c]
        return h if not r else h + ' e ' + words(r, fem)
    if n >= 20:
        d, r = divmod(n, 10)
        return DZ[d] if not r else DZ[d] + ' e ' + words(r, fem)
    return {1: 'uma', 2: 'duas'}.get(n, UN[n]) if fem else UN[n]


def hour(h, m):
    h, m = int(h), int(m or 0)
    if h == 0: return 'meia-noite' + (' e ' + words(m) if m else '')
    if h == 12: return 'meio-dia' + (' e ' + words(m) if m else '')
    return words(h, True) + (' e ' + words(m) if m else ' hora' if h == 1 else ' horas')


# Nomes estrangeiros escritos como um brasileiro os fala. Frases vêm antes das palavras soltas.
SAY = {
    'White Star Line': 'Uáit Istár Láin', 'White Star': 'Uáit Istár', 'White Swan': 'Uáit Suón', 'New York': 'Niú Iórc', 'Nova York': 'Nova Iórque', 'Cape Race': 'Quêip Rêis',
    'Scotland Road': 'Iscótland Rôud', 'Park Lane': 'Párc Lêin', 'Plymouth Harbour': 'Plímuf Rárbor', 'Old England': 'Ôuld Íngland', 'The Roast Beef': 'De Rôust Bíf',
    'Hard a-starboard': 'Rárd a istárbord', 'Café Parisien': 'Café Parisián', 'Mackay-Bennett': 'Maquêi Bénet', 'Duff-Gordon': 'Dâf Górdon', 'Lord Mersey': 'Lórd Mérsi',
    'Titanic': 'Titânic', 'Southampton': 'Sautémpton', 'Cherbourg': 'Cherburgo', 'Queenstown': 'Cuínstaun', 'Halifax': 'Rálifacs', 'Carpathia': 'Carpátia', 'Californian': 'Califórnian',
    'Olympic': 'Olímpic', 'Ismay': 'Ísmêi', 'Andrews': 'Êndrius', 'Thomas': 'Tômas', 'Smith': 'Ismíf', 'Boxhall': 'Bócsrol', 'Lightoller': 'Láitoler', 'Murdoch': 'Márdoc', 'Fleet': 'Flít',
    'Frederick': 'Frédric', 'Bride': 'Bráid', 'Phillips': 'Fílips', 'Jack': 'Djéc', 'Harold': 'Rárold', 'Beesley': 'Bísli', 'Lawrence': 'Lórens', 'Guggenheim': 'Gúguenraim', 'Benjamin': 'Bêndjamin',
    'John': 'Djón', 'Jacob': 'Djêicob', 'Astor': 'Ástor', 'Liverpool': 'Líverpul', 'Lounge': 'Láunge', 'Fumoir': 'Fumuár', 'Ritz': 'Ríts', 'Steinway': 'Istáinuei', 'Ballard': 'Bálard', 'Robert': 'Róbert',
    'Hichens': 'Rítchens', 'Gracie': 'Grêici', 'Archibald': 'Ártchibald', 'Rostron': 'Róstron', 'Arthur': 'Ártur', 'Cottam': 'Cótam', 'Lowe': 'Lôu', 'Henry': 'Rênri', 'Etches': 'Étches', 'Herbert': 'Rérbert',
    'Pitman': 'Pítman', 'Hoffman': 'Rófman', 'Hartley': 'Rártli', 'Hart': 'Rárt', 'Stewart': 'Istíuart', 'Joughin': 'Djókin', 'Charles': 'Tchárls', 'Wilson': 'Uílson', 'Charlotte': 'Charlót', "Macy's": 'Mêicis',
    'Madeleine': 'Madelên', 'Margaret': 'Márgaret', 'Brown': 'Bráun', 'Browne': 'Bráun', 'Molly': 'Móli', 'McCawley': 'Mecóli', 'Mesaba': 'Messába', 'Baltic': 'Báltic', 'Caronia': 'Carônia', 'Nomadic': 'Nomádic',
    'Traffic': 'Tráfic', 'Norman': 'Nórman', 'Wilkinson': 'Uílquinson', 'Percy': 'Pérci', 'Fletcher': 'Flétcher', 'Reginald': 'Rédjinald', 'Lee': 'Lí', 'Rothes': 'Rótes', 'Violet': 'Váiolet', 'Jessop': 'Djéssop',
    'Giglio': 'Djílio', 'Trevor': 'Trévor', 'Allison': 'Álisson', 'Wallace': 'Uólas', 'Widener': 'Uáidner', 'Wight': 'Uáit', 'William': 'Uíliam', 'Lucy': 'Lúci', 'Dorothy': 'Dóroti', 'Gibson': 'Guíbson',
    'Ellen': 'Élen', 'Bird': 'Bérd', 'Francis': 'Frâncis', 'Osman': 'Ósman', 'Barrett': 'Báret', 'Bruce': 'Brúss', 'Byles': 'Báils', 'Luigi': 'Luídji', 'Gatti': 'Gáti', 'Cleaver': 'Clíver', 'Alice': 'Ális',
    'Alnwick': 'Ânic', 'Buckley': 'Bâcli', 'Michel': 'Michél', 'Navratil': 'Navratíl', 'Joseph': 'Djôusef', 'Carter': 'Cárter', 'Ernest': 'Érnest', 'iceberg': 'áissebergue', 'icebergs': 'áissebergues', 'squash': 'iscuóch',
    'Halomonas': 'Alomônas', 'titanicae': 'titanice', 'rusticles': 'rústicols', 'CQD': 'cê, quê, dê', 'SOS': 'ésse, ó, ésse', 'MGY': 'ême, gê, ípsilon', 'EUA': 'Estados Unidos'
}
NAMES = re.compile(r'(?<![\w-])(' + '|'.join(re.escape(k) for k in sorted(SAY, key=len, reverse=True)) + r')(?![\w])')


def speakable(t):
    t = re.sub(r'(?<=\d)\s?km\b', ' quilômetros', re.sub(r'(?<=\d)\s?m\b', ' metros', t)).replace(' × ', ' por ')
    t = re.sub(r"(\d+)\s?°\s?(\d+)['′]\s?", lambda m: f'{words(int(m[1]))} graus e {words(int(m[2]))} minutos ', t)
    t = re.sub(r'(\d+)\s?°\s?C\b', lambda m: f'{words(int(m[1]))} ' + ('grau' if m[1] == '1' else 'graus'), t)
    t = re.sub(r'(\d+)\s?°\s?([NSLO])\b', lambda m: f'{words(int(m[1]))} graus {dict(N="norte", S="sul", L="leste", O="oeste")[m[2]]},', t)
    t = re.sub(r'(\d+)\s?°', lambda m: f'{words(int(m[1]))} graus', t)
    t = re.sub(r'\b(\d{1,2}):(\d\d)\b', lambda m: hour(m[1], m[2]), t)
    t = re.sub(r'\b(\d{1,2})h(\d\d)?\b', lambda m: hour(m[1], m[2]), t)
    t = re.sub(r'\b1º', 'primeiro', t)
    t = re.sub(r'\b([123])ª', lambda m: ('primeira', 'segunda', 'terceira')[int(m[1]) - 1], t)
    t = re.sub(r'\b([A-Z])-(\d+)', lambda m: f'{dict(B="bê", C="cê", D="dê", E="é")[m[1]]} {words(int(m[2]))}', t)
    t = re.sub(r'\bConvés ([A-G])\b', lambda m: 'Convés ' + dict(A='á', B='bê', C='cê', D='dê', E='é', F='éfe', G='gê')[m[1]], t)
    t = re.sub(r'(\d+),(\d+)', lambda m: f'{words(int(m[1]))} vírgula {words(int(m[2]))}', t)
    t = re.sub(r'(\d[\d.]*\d|\d)(\s+)?(\w+)?', lambda m: words(int(m[1].replace('.', '')), (m[3] or '') in FEM) + (m[2] or '') + (m[3] or ''), t)
    t = NAMES.sub(lambda m: SAY[m[1]], t)
    t = re.sub(r'["“”]', '', t).replace(' · ', ', ').replace('/', ' ')
    t = re.sub(r'\bJ\. ', 'Jota ', t)
    return re.sub(r'\s+', ' ', t).strip()


def engine(root, name, threads=1):
    import sherpa_onnx as so
    d = f'{root}/{name}'
    v = so.OfflineTtsVitsModelConfig(model=f'{d}/pt_BR-{name}-medium.onnx', tokens=f'{d}/tokens.txt', data_dir=f'{d}/espeak-ng-data', noise_scale=.6, noise_scale_w=.72, length_scale=1.06)
    return so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(vits=v, num_threads=threads), max_num_sentences=1, silence_scale=.34))


def main(src, out, voices, only=None):
    import numpy as np, soundfile as sf
    lines = json.load(open(src)); os.makedirs(out, exist_ok=True)
    if only: lines = {k: v for k, v in lines.items() if k in only}
    tts = {}
    for i, (k, v) in enumerate(lines.items()):
        dst = f'{out}/{k}.mp3'
        if os.path.exists(dst): continue
        who = {'narrador': 'faber', 'relato': 'cadu'}[v['who']]
        t = tts.get(who) or tts.setdefault(who, engine(voices, who))
        a = t.generate(speakable(v['text']))
        x = np.asarray(a.samples, np.float32)
        with tempfile.TemporaryDirectory() as d:
            sf.write(d + '/a.wav', np.concatenate([np.zeros(int(.12 * a.sample_rate), np.float32), x, np.zeros(int(.25 * a.sample_rate), np.float32)]), a.sample_rate)
            # grave limpo, corpo de locução, sibilantes contidas e volume igual em todas as frases
            eq = 'highpass=f=75,equalizer=f=190:t=q:w=1.1:g=2,equalizer=f=3000:t=q:w=1.2:g=1.5,deesser=i=.35,acompressor=threshold=-20dB:ratio=2.4:attack=8:release=140,loudnorm=I=-17:TP=-1.5:LRA=7'
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', d + '/a.wav', '-af', eq, '-ar', '22050', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '40k', '-map_metadata', '-1', dst + '.part.mp3'], check=True)
        os.replace(dst + '.part.mp3', dst)
        if i % 20 == 0: print(i, len(lines), flush=True)
    if only: return
    for f in os.listdir(out):
        if f.endswith('.mp3') and f[:-4] not in lines: os.remove(f'{out}/{f}')
    have = sorted(k for k in lines if os.path.exists(f'{out}/{k}.mp3'))
    json.dump(have, open(f'{out}/index.json', 'w'), separators=(',', ':'))
    print(len(have), 'falas,', round(sum(os.path.getsize(f'{out}/{k}.mp3') for k in have) / 1e6, 1), 'MB')


if __name__ == '__main__': main(*sys.argv[1:4])
