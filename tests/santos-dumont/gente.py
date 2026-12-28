"""Separa de labs/santos-1908 só as figuras e os movimentos usados aqui.

  python3 gente.py <labs/santos-1908/assets/people> <labs/santos-dumont/assets/people>

Origem e licenças das figuras: as mesmas do lab Santos 1908.
"""
import json
import shutil
import struct
import sys
from pathlib import Path

FIGURAS = ['ge1', 'ge2', 'la1', 'cu1', 'bo1', 'ba3', 'ba5']
src, out = Path(sys.argv[1]), Path(sys.argv[2])
for sub in ('', '512'):
    b = (src / sub / 'people.bin').read_bytes()
    n = struct.unpack('<I', b[:4])[0]
    head, base = json.loads(b[4:4 + n]), 4 + n
    buf = bytearray()

    def leva(o):
        """Copia cada trecho [início, tamanho] citado em o e devolve a árvore com os novos inícios."""
        if isinstance(o, dict):
            return {k: ([len(buf), v[1], buf.extend(b[base + v[0]:base + v[0] + v[1]])][:2] if trecho(k, v) else leva(v)) for k, v in o.items()}
        if isinstance(o, list):
            return [leva(v) for v in o]
        return o

    def trecho(k, v):
        return k in ('vb', 'ib', 'quat', 'root') and isinstance(v, list) and len(v) == 2 and all(isinstance(x, int) for x in v)

    head['people'] = [p for p in head['people'] if p['name'] in FIGURAS]
    head = leva(head)
    js = json.dumps(head, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    d = out / sub
    d.mkdir(parents=True, exist_ok=True)
    (d / 'people.bin').write_bytes(struct.pack('<I', len(js)) + js + bytes(buf))
    for f in FIGURAS:
        for s in ('', '_n'):
            if (src / sub / f'{f}{s}.webp').exists():
                shutil.copy(src / sub / f'{f}{s}.webp', d)
    print(sub or '1024', len(b) // 1024, '->', (d / 'people.bin').stat().st_size // 1024, 'KB')
