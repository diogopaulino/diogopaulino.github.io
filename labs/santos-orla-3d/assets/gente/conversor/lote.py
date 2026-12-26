"""
Converte o conjunto inteiro e escreve index.json:

    python3 -I lote.py <raiz do clone Rocketbox> <saída> [ids…]
    python3 -I lote.py --padroes        # padrões do sparse-checkout com só o que o conversor lê
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import converte  # noqa: E402

# id, pasta, sexo, faixa etária, tom de pele aproximado, roupa
GENTE = [
    ('visitante', 'Adults/Male_Adult_01', 'm', 'jovem', 'clara', 'polo listrada, bermuda cáqui, tênis'),
    ('h1', 'Adults/Male_Adult_16', 'm', 'jovem', 'clara', 'camiseta azul, jeans, tênis'),
    ('h2', 'Adults/Male_Adult_09', 'm', 'adulto', 'amarela', 'camiseta preta, jeans, tênis'),
    ('h3', 'Adults/Male_Adult_12', 'm', 'adulto', 'negra', 'jaqueta jeans, camiseta branca, jeans, tênis'),
    ('h4', 'Adults/Male_Adult_14', 'm', 'idoso', 'clara', 'camisa cinza, calça cáqui, sapato'),
    ('h5', 'Professions/Sports_Male_01', 'm', 'adulto', 'clara', 'sunga, descalço'),
    ('h6', 'Professions/Sports_Male_04', 'm', 'adulto', 'clara', 'regata azul, short branco, tênis de corrida'),
    ('h7', 'Professions/Sports_Male_03', 'm', 'jovem', 'parda', 'camisa de futebol alvinegra, calção, chuteira'),
    ('m1', 'Adults/Female_Adult_17', 'f', 'jovem', 'clara', 'camiseta verde, jeans claro, sapatilha'),
    ('m2', 'Adults/Female_Adult_08', 'f', 'jovem', 'clara', 'camiseta cinza, jeans, bota curta'),
    ('m3', 'Adults/Female_Adult_03', 'f', 'adulto', 'amarela', 'regata roxa, calça preta, sapatilha'),
    ('m4', 'Adults/Female_Party_02', 'f', 'jovem', 'parda', 'blusa estampada, minissaia preta, sandália'),
    ('m5', 'Professions/Sports_Female_01', 'f', 'jovem', 'clara', 'biquíni, descalça'),
    ('m6', 'Professions/Sports_Female_02', 'f', 'adulto', 'clara', 'regata cinza, calça esportiva preta, tênis'),
    ('m7', 'Adults/Female_Adult_02', 'f', 'idoso', 'clara', 'suéter branco, saia jeans, sapato de salto'),
    ('c1', 'Children/Male_Child_02', 'm', 'criança', 'negra', 'camiseta laranja, bermuda cargo, sandália'),
    ('c2', 'Children/Female_Child_01', 'f', 'criança', 'clara', 'camiseta rosa, jeans claro, tênis'),
    ('c3', 'Children/Male_Child_01', 'm', 'criança', 'clara', 'moletom azul, jeans, tênis')
]

def patterns():
    out = ['/LICENSE.md', '/README.md']
    for ident, folder, *_ in GENTE:
        name = folder.split('/')[-1]
        out += [f'/Assets/Avatars/{folder}/Export/{name}.fbx', f'/Assets/Avatars/{folder}/Textures/*_color.tga']
        if ident == 'visitante':
            out.append(f'/Assets/Avatars/{folder}/Textures/*_normal.tga')
    return out


if __name__ == '__main__':
    if sys.argv[1] == '--padroes':
        print('\n'.join(patterns()))
        sys.exit(0)
    root, out = sys.argv[1], sys.argv[2]
    only = set(sys.argv[3:])
    path = os.path.join(out, 'index.json')
    index = {e['id']: e for e in json.load(open(path))} if os.path.exists(path) and only else {}
    for ident, folder, sexo, faixa, pele, roupa in GENTE:
        if only and ident not in only:
            continue
        info = {'sexo': sexo, 'faixa': faixa, 'pele': pele, 'roupa': roupa}
        rep = converte.convert(os.path.join(root, 'Assets', 'Avatars', folder), ident, out, hero=ident == 'visitante', child=faixa == 'criança', info=info)
        entry = {
            'id': ident, 'origem': rep['origem'], 'papel': 'visitante' if ident == 'visitante' else 'multidão', **info,
            'alturaReal': rep['alturaReal'], 'topo': rep['topo'], 'triangulos': rep['triangulos'], 'vertices': rep['vertices'],
            'bytes': {**rep['bytes'], 'total': sum(rep['bytes'].values())}
        }
        index[ident] = entry
        print(json.dumps(entry, ensure_ascii=False))
    order = [g[0] for g in GENTE]
    final = [index[i] for i in order if i in index]
    json.dump(final, open(path, 'w'), ensure_ascii=False, indent=1)
    print('total', sum(e['bytes']['total'] for e in final), 'bytes em', len(final), 'avatares')
