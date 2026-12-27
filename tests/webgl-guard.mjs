// O iPhone reinicia a GPU quando falta memória e o Safari guarda páginas 3D
// inteiras ao navegar. Execute: node --test tests/webgl-guard.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../labs/shared.js', import.meta.url), 'utf8');

function load({ available = () => true, store = new Map() } = {}) {
    const document = Object.assign(new EventTarget(), {
        documentElement: { getAttribute: () => null, setAttribute() {} },
        body: { nodes: [], appendChild(node) { this.nodes.push(node); } },
        readyState: 'loading',
        hidden: false,
        getElementById: () => null,
        querySelector: () => ({}),
        createElement: () => new Element()
    });
    class Element extends EventTarget {
        constructor() { super(); this.parts = {}; }
        setAttribute() {}
        querySelector(name) { return (this.parts[name] ??= new Element()); }
    }
    class Canvas extends Element {
        constructor() { super(); this.isConnected = true; this.calls = []; }
        getContext(type, attributes) {
            this.calls.push([type, attributes]);
            if (!available(type, attributes)) return null;
            const canvas = this;
            let lost = false;
            return { canvas, isContextLost: () => lost, getExtension: () => ({ loseContext() { lost = true; } }) };
        }
    }
    document.createElement = (name) => (name === 'canvas' ? new Canvas() : new Element());
    const window = new EventTarget();
    const location = { pathname: '/labs/x/', reloads: 0, reload() { this.reloads++; } };
    const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const navigator = { userAgent: 'iPhone OS 18_5 Version/18.5 Safari', platform: 'iPhone', maxTouchPoints: 5 };
    new Function('window', 'document', 'localStorage', 'sessionStorage', 'HTMLCanvasElement', 'location', 'navigator', 'setTimeout', source)(
        window, document, storage, storage, Canvas, location, navigator, (fn) => { queueMicrotask(fn); return 0; }
    );
    return { window, document, location, store, canvas: () => new Canvas() };
}

const settle = () => new Promise(resolve => setImmediate(resolve));
const notice = (page) => page.document.body.nodes[0]?.querySelector('.lab-engine-notice__title').textContent;

test('sair da página libera a GPU e voltar pelo histórico recarrega', () => {
    const page = load();
    const gl = page.canvas().getContext('webgl2');
    page.window.dispatchEvent(new Event('pagehide'));
    assert.equal(gl.isContextLost(), true);
    page.window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    assert.equal(page.location.reloads, 1);
});

test('sem 3D na página, voltar pelo histórico não recarrega', () => {
    const page = load();
    page.window.dispatchEvent(new Event('pagehide'));
    page.window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    assert.equal(page.location.reloads, 0);
});

test('a recusa ao pedido de alto desempenho ganha uma segunda chance', () => {
    const page = load({ available: (type, a) => a?.powerPreference !== 'high-performance' });
    const gl = page.canvas().getContext('webgl2', { powerPreference: 'high-performance' });
    assert.ok(gl);
});

test('GPU fora do ar recarrega uma vez e só depois avisa', async () => {
    const store = new Map();
    const first = load({ available: () => false, store });
    first.canvas().getContext('webgl2');
    await settle();
    assert.equal(first.location.reloads, 1);
    assert.equal(first.document.body.nodes.length, 0);

    const second = load({ available: () => false, store });
    second.canvas().getContext('webgl2');
    await settle();
    assert.equal(second.location.reloads, 0);
    assert.equal(notice(second), 'O 3D está bloqueado neste navegador');
});

test('lab que segue em WebGL 1 não é interrompido', async () => {
    const page = load({ available: type => type === 'webgl' });
    const canvas = page.canvas();
    canvas.getContext('webgl2');
    canvas.getContext('webgl');
    await settle();
    assert.equal(page.location.reloads, 0);
    assert.equal(page.document.body.nodes.length, 0);
});
