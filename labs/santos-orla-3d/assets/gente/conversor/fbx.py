"""Leitor mínimo de FBX binário (7.x): árvore de nós, objetos e conexões."""
import struct
import zlib
import numpy as np


class Node:
    __slots__ = ('name', 'props', 'children')

    def __init__(self, name, props, children):
        self.name = name
        self.props = props
        self.children = children

    def find(self, name):
        for c in self.children:
            if c.name == name:
                return c
        return None

    def all(self, name):
        return [c for c in self.children if c.name == name]

    def __repr__(self):
        return f'<{self.name} {self.props[:3]} +{len(self.children)}>'


_ARR = {b'f': '<f4', b'd': '<f8', b'l': '<i8', b'i': '<i4', b'b': '<u1', b'c': '<u1'}


def _prop(data, o):
    t = data[o:o + 1]
    o += 1
    if t == b'Y':
        return struct.unpack_from('<h', data, o)[0], o + 2
    if t == b'C':
        return data[o] != 0, o + 1
    if t == b'I':
        return struct.unpack_from('<i', data, o)[0], o + 4
    if t == b'F':
        return struct.unpack_from('<f', data, o)[0], o + 4
    if t == b'D':
        return struct.unpack_from('<d', data, o)[0], o + 8
    if t == b'L':
        return struct.unpack_from('<q', data, o)[0], o + 8
    if t in _ARR:
        n, enc, size = struct.unpack_from('<III', data, o)
        o += 12
        raw = data[o:o + size]
        if enc == 1:
            raw = zlib.decompress(raw)
        return np.frombuffer(raw, dtype=_ARR[t], count=n).copy(), o + size
    if t in (b'S', b'R'):
        n = struct.unpack_from('<I', data, o)[0]
        o += 4
        raw = data[o:o + n]
        return (raw.decode('utf-8', 'replace') if t == b'S' else raw), o + n
    raise ValueError(f'tipo de propriedade desconhecido {t!r} em {o}')


def _node(data, o, wide):
    if wide:
        end, nprops, plen = struct.unpack_from('<QQQ', data, o)
        o += 24
    else:
        end, nprops, plen = struct.unpack_from('<III', data, o)
        o += 12
    nlen = data[o]
    o += 1
    name = data[o:o + nlen].decode('ascii', 'replace')
    o += nlen
    if end == 0:
        return None, o
    props = []
    for _ in range(nprops):
        p, o = _prop(data, o)
        props.append(p)
    children = []
    while o < end:
        c, o = _node(data, o, wide)
        if c is None:
            break
        children.append(c)
    return Node(name, props, children), end


def parse(path):
    data = open(path, 'rb').read()
    assert data[:20] == b'Kaydara FBX Binary  ', 'não é FBX binário'
    version = struct.unpack_from('<I', data, 23)[0]
    wide = version >= 7500
    o = 27
    children = []
    while o < len(data) - 160:
        c, o = _node(data, o, wide)
        if c is None:
            break
        children.append(c)
    return Node('root', [version], children)


def props70(node):
    """Properties70 → {nome: valores}."""
    out = {}
    p = node.find('Properties70')
    if p:
        for c in p.children:
            out[c.props[0]] = c.props[4:]
    return out


class Scene:
    def __init__(self, path):
        self.root = parse(path)
        objs = self.root.find('Objects')
        self.objects = {}
        for c in objs.children:
            self.objects[c.props[0]] = c
        self.children = {}   # pai → [(filho, prop)]
        self.parents = {}    # filho → [(pai, prop)]
        for c in self.root.find('Connections').children:
            kind, child, parent = c.props[0], c.props[1], c.props[2]
            prop = c.props[3] if kind == 'OP' and len(c.props) > 3 else None
            self.children.setdefault(parent, []).append((child, prop))
            self.parents.setdefault(child, []).append((parent, prop))

    def name(self, oid):
        n = self.objects[oid].props[1]
        return n.split('\x00')[0]

    def kids(self, oid, type_=None):
        out = []
        for cid, prop in self.children.get(oid, []):
            n = self.objects.get(cid)
            if n is not None and (type_ is None or n.name == type_):
                out.append(cid)
        return out

    def ups(self, oid, type_=None):
        out = []
        for pid, prop in self.parents.get(oid, []):
            n = self.objects.get(pid)
            if n is not None and (type_ is None or n.name == type_):
                out.append(pid)
        return out
