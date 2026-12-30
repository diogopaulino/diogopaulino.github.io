// Toque real no Gladiador: direcional flutuante, corrida, câmera com o segundo dedo, painel e cartões.
// Usa o mesmo Chrome de teste da suíte: node tests/gladiador-toque.mjs [largura altura]
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const origin = process.env.LAB_URL || 'http://localhost:8000';
const chrome = process.env.CHROME_URL || 'http://localhost:9222';
const [W, H] = process.argv.length > 3 ? process.argv.slice(2).map(Number) : [390, 844];

// O jogo avança 1/60 s por quadro: o resultado não depende da velocidade da máquina.
// O teste confere controles e enquadramento, não a imagem, e por isso dispensa os desenhos.
const relogio = `(() => {
    let agora = 100;
    window.quadros = 0;
    performance.now = () => agora;
    const raf = requestAnimationFrame.bind(window);
    let marcado = -1;
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[n] = () => {};
    window.requestAnimationFrame = f => raf(t => {
        if (marcado !== t) { marcado = t; agora += 1000 / 60; window.quadros++; }
        f(agora);
    });
})()`;

const alvo = await (await fetch(`${chrome}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((ok, falha) => { ws.onopen = ok; ws.onerror = falha; });
const pedidos = new Map();
const erros = [];
let numero = 0;
ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { pedidos.get(m.id)?.(m); pedidos.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description);
};
const envia = (method, params = {}) => new Promise((ok, falha) => {
    const id = ++numero;
    pedidos.set(id, m => m.error ? falha(new Error(m.error.message)) : ok(m.result));
    ws.send(JSON.stringify({ id, method, params }));
});
const roda = async expression => {
    const r = await envia('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
};
const espera = async (condicao, prazo = 60000) => {
    const fim = Date.now() + prazo;
    while (Date.now() < fim) { if (await roda(`!!(${condicao})`)) return; await delay(50); }
    throw new Error(`Não aconteceu: ${condicao}`);
};
const quadros = async n => espera(`quadros >= ${await roda('quadros') + n}`);
const toca = (type, ...pontos) => envia('Input.dispatchTouchEvent', { type, touchPoints: pontos.map(([x, y, id]) => ({ x, y, id })) });
const bate = async id => {
    const [x, y] = await roda(`(() => { const r = document.getElementById('${id}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    await toca('touchStart', [x, y, 1]);
    await toca('touchEnd');
};
const estado = () => roda(`(() => { const c = __cassia, a = document.getElementById('alavanca'), r = a.getBoundingClientRect();
    return { x: c.p.x, z: c.p.z, vel: c.p.vel, yaw: c.camera.estado.yaw, classe: a.className, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);

/** Alvos de 44 px, dentro da tela, sem um botão sobre o outro. */
async function confereTela(nome) {
    const falhas = await roda(`(() => {
        const visivel = e => {
            const s = getComputedStyle(e), r = e.getBoundingClientRect();
            if (!r.width || s.visibility === 'hidden' || s.pointerEvents === 'none') return false;
            for (let q = e; q; q = q.parentElement) if (+getComputedStyle(q).opacity < .05 || q.inert) return false;
            return true;
        };
        const b = [...document.querySelectorAll('button, a, input')].filter(visivel).map(e => ({ n: e.id || e.className, r: e.getBoundingClientRect(), lista: !!e.closest('#tempo') }));
        const f = [];
        if (document.documentElement.scrollWidth > innerWidth) f.push('rolagem lateral');
        b.forEach((a, i) => {
            if (a.r.width < 43.5 || a.r.height < 43.5) f.push(a.n + ' pequeno');
            if (!a.lista && (a.r.left < -1 || a.r.top < -1 || a.r.right > innerWidth + 1 || a.r.bottom > innerHeight + 1)) f.push(a.n + ' fora');
            for (const c of b.slice(i + 1)) if (!(a.lista && c.lista) && a.r.right - 1 > c.r.left && c.r.right - 1 > a.r.left && a.r.bottom - 1 > c.r.top && c.r.bottom - 1 > a.r.top) f.push(a.n + ' sobre ' + c.n);
        });
        return f;
    })()`);
    assert.deepEqual(falhas, [], `${W}x${H} ${nome}`);
}

try {
    await envia('Runtime.enable');
    await envia('Page.enable');
    await envia('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: true });
    await envia('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await envia('Page.addScriptToEvaluateOnNewDocument', { source: relogio });
    await envia('Page.navigate', { url: `${origin}/labs/gladiador/?teste&tier=low` });
    await espera("document.readyState === 'complete' && document.getElementById('comeca')?.offsetWidth");
    await confereTela('menu');
    await bate('comeca');
    await espera("document.body.classList.contains('em-cena') && window.__cassia");
    await roda('__cassia.camera.pula()');
    await quadros(60);
    await confereTela('arena');

    const x = W * 0.2;
    const y = H * 0.8;
    const parado = await estado();
    await toca('touchStart', [x, y, 1]);
    await toca('touchMove', [x + 30, y, 1]);
    await quadros(40);
    const anda = await estado();
    assert.ok(Math.hypot(anda.cx - x, anda.cy - y) < 50, 'o direcional nasce sob o polegar');
    assert.ok(Math.hypot(anda.x - parado.x, anda.z - parado.z) > 0.3 && !anda.classe.includes('correndo'), 'Aulo anda');
    await toca('touchMove', [x + 110, y, 1]);
    await quadros(60);
    const corre = await estado();
    assert.ok(corre.classe.includes('correndo') && corre.vel > anda.vel + 0.5, 'além do aro ele corre');
    await toca('touchStart', [x + 110, y, 1], [W * 0.75, H * 0.4, 2]);
    await toca('touchMove', [x + 110, y, 1], [W * 0.75 - 70, H * 0.4, 2]);
    await quadros(10);
    const gira = await estado();
    assert.ok(Math.abs(gira.yaw - corre.yaw) > 0.1 && gira.classe.includes('correndo'), 'o segundo dedo gira a câmera sem parar a corrida');
    await toca('touchEnd');
    await quadros(20);
    assert.ok(!/ativa|correndo/.test((await estado()).classe), 'soltar encerra o direcional');

    await bate('mais');
    await quadros(20);
    assert.ok(await roda("document.body.classList.contains('ajustes')"), 'o painel abre');
    await confereTela('ajustes');
    await toca('touchStart', [W * 0.5, H * 0.55, 1]);
    await toca('touchEnd');
    assert.ok(await roda("!document.body.classList.contains('ajustes')"), 'tocar fora fecha o painel');
    await bate('acao');
    await quadros(5);
    assert.ok(await roda('__cassia.jogo.saudados + (__cassia.jogo.sauda > 0) > 0'), 'o botão da mão saúda');

    await roda('__cassia.carregaEstrada(72).then(() => { __cassia.vaiEstrada(72); })');
    await espera("document.getElementById('cartao').classList.contains('visivel')");
    await quadros(100);
    await confereTela('parada');
    // Aulo não pode ficar atrás do cartão, nem deslocado do ponto em que o jogo o coloca.
    const corpo = await roda(`(() => { const c = __cassia, v = c.stage.camera.position.clone(), r = document.getElementById('cartao').getBoundingClientRect();
        const o = c.aulo.objeto, q = c.aulo.objeto.getObjectByName('Hips').getWorldPosition(v.clone());
        const desvio = Math.hypot(q.x - o.position.x, q.z - o.position.z);
        q.project(c.stage.camera);
        const px = (q.x + 1) / 2 * innerWidth, py = (1 - q.y) / 2 * innerHeight;
        return { desvio, atras: px > r.left && px < r.right && py > r.top && py < r.bottom, dentro: px > 0 && px < innerWidth }; })()`);
    assert.ok(corpo.dentro && !corpo.atras, 'Aulo fica na parte livre da tela');
    assert.ok(corpo.desvio < 0.25, `quadril a ${corpo.desvio.toFixed(2)} m do corpo`);
    await bate('segue');
    await quadros(30);
    assert.ok(await roda("!document.body.classList.contains('parada')"), 'Seguir fecha o cartão');
    await confereTela('estrada');
    assert.deepEqual(erros, []);
    console.log(`OK toque ${W}x${H}`);
} finally {
    ws.close();
    await fetch(`${chrome}/json/close/${alvo.id}`).catch(() => {});
}
