"""Layout ABNT2 em unidades de tecla (19,05 mm). A mesma lista gera as teclas 3D e a serigrafia."""
import json, os
K = []


def row(y, items, x=0.0, h=1):
    for it in items:
        if isinstance(it, (int, float)):
            x += it
            continue
        code, w, a, *b = it
        hh = b[1] if len(b) > 1 else h
        K.append(dict(code=code, x=round(x, 3), y=y, w=w, h=hh, a=a, b=b[0] if b else ''))
        x += w


def k(code, a, b=''):
    return (code, 1, a, b)


row(0, [k('Escape', 'Esc'), 1] + [k(f'F{i}', f'F{i}') for i in range(1, 5)] + [.5] + [k(f'F{i}', f'F{i}') for i in range(5, 9)]
    + [.5] + [k(f'F{i}', f'F{i}') for i in range(9, 13)] + [.25, k('PrintScreen', 'Print\nScrn'), k('ScrollLock', 'Scroll\nLock'), k('Pause', 'Pause')])
row(1.4, [k('Backquote', "'", '"')] + [k(f'Digit{a}', a, b) for a, b in zip('1234567890', '!@#$%¨&*()')] + [k('Minus', '-', '_'), k('Equal', '=', '+'),
    ('Backspace', 2, '← Backspace'), .25, k('Insert', 'Insert'), k('Home', 'Home'), k('PageUp', 'Page\nUp'), .25,
    k('NumLock', 'Num\nLock'), k('NumpadDivide', '/'), k('NumpadMultiply', '*'), k('NumpadSubtract', '-')])
row(2.4, [('Tab', 1.5, 'Tab ⇥')] + [k('Key' + c, c) for c in 'QWERTYUIOP'] + [k('BracketLeft', '´', '`'), k('BracketRight', '[', '{'), 1.5, .25,
    k('Delete', 'Delete'), k('End', 'End'), k('PageDown', 'Page\nDown'), .25, k('Numpad7', '7', 'Home'), k('Numpad8', '8', '▲'), k('Numpad9', '9', 'PgUp'),
    ('NumpadAdd', 1, '+', '', 2)])
row(3.4, [('CapsLock', 1.75, 'Caps Lock')] + [k('Key' + c, c) for c in 'ASDFGHJKL'] + [k('Semicolon', 'Ç'), k('Quote', '~', '^'), k('Backslash', ']', '}'),
    1.25, 3.5, k('Numpad4', '4', '◄'), k('Numpad5', '5'), k('Numpad6', '6', '►')])
row(4.4, [('ShiftLeft', 1.25, '⇧ Shift'), k('IntlBackslash', '\\', '|')] + [k('Key' + c, c) for c in 'ZXCVBNM'] + [k('Comma', ',', '<'), k('Period', '.', '>'),
    k('Slash', ';', ':'), k('IntlRo', '/', '?'), ('ShiftRight', 1.75, '⇧ Shift'), 1.25, k('ArrowUp', '▲'), 1.25,
    k('Numpad1', '1', 'End'), k('Numpad2', '2', '▼'), k('Numpad3', '3', 'PgDn'), ('NumpadEnter', 1, 'Enter', '', 2)])
row(5.4, [('ControlLeft', 1.25, 'Ctrl'), ('MetaLeft', 1.25, '❖'), ('AltLeft', 1.25, 'Alt'), ('Space', 6.25, ''), ('AltRight', 1.25, 'Alt Gr'),
    ('MetaRight', 1.25, '❖'), ('ContextMenu', 1.25, '▤'), ('ControlRight', 1.25, 'Ctrl'), .25, k('ArrowLeft', '◄'), k('ArrowDown', '▼'), k('ArrowRight', '►'), .25,
    ('Numpad0', 2, '0', 'Ins'), k('NumpadDecimal', ',', 'Del')])
K.append(dict(code='Enter', x=13.5, y=2.4, w=1.5, h=1, a='', b=''))
K.append(dict(code='Enter', x=13.75, y=2.4, w=1.25, h=2, a='↵\nEnter', b=''))
W, H, U = 22.5, 6.4, 0.01905
if __name__ == '__main__':
    json.dump(dict(W=W, H=H, unit=U, keys=K), open(os.environ['BEIGE_WORK'] + '/gen/keys.json', 'w'), ensure_ascii=False)
    print(len(K), max(a['x'] + a['w'] for a in K))
