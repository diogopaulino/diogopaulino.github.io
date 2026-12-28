// O Safari do iPhone deixa o contexto em 'interrupted' (ligação, tela bloqueada)
// e cria contextos suspensos fora do toque. Execute: node --test tests/audio-wake.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../labs/shared.js', import.meta.url), 'utf8');

class FakeContext extends EventTarget {
    constructor() {
        super();
        this.state = 'suspended';
        this.resumes = 0;
    }
    go(state) {
        this.state = state;
        this.dispatchEvent(new Event('statechange'));
    }
    resume() {
        this.resumes++;
        this.go('running');
        return Promise.resolve();
    }
}

function load() {
    const document = Object.assign(new EventTarget(), {
        documentElement: { getAttribute: () => null, setAttribute() {} },
        readyState: 'loading',
        hidden: false,
        getElementById: () => null
    });
    const window = Object.assign(new EventTarget(), { AudioContext: FakeContext });
    const localStorage = { getItem: () => null, setItem() {} };
    new Function('window', 'document', 'localStorage', 'HTMLCanvasElement', source)(window, document, localStorage, class { getContext() {} });
    return { window, document };
}

test('o toque libera o contexto criado suspenso e o interrompido pelo sistema', () => {
    const { window } = load();
    const ctx = new window.AudioContext();
    assert.ok(ctx instanceof FakeContext && ctx instanceof window.AudioContext);
    window.dispatchEvent(Object.assign(new Event('touchend'), { changedTouches: [] }));
    assert.equal(ctx.state, 'running');
    ctx.go('interrupted');
    window.dispatchEvent(new Event('click'));
    assert.equal(ctx.state, 'running');
    assert.equal(ctx.resumes, 2);
});

test('voltar para a aba retoma o interrompido e respeita a pausa do lab', () => {
    const { window, document } = load();
    const ctx = new window.AudioContext();
    ctx.go('running');
    ctx.go('interrupted');
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(ctx.state, 'running');
    ctx.go('suspended');
    window.dispatchEvent(Object.assign(new Event('touchend'), { changedTouches: [] }));
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(ctx.state, 'suspended');
});
