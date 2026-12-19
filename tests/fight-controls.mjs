// Avança até o adversário e alterna golpes usando os controles da arena.
export function fightRounds() {
    const { match, step } = window.__lab;
    let held = [];
    function press(keys) {
        for (const code of held) if (!keys.includes(code)) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
        for (const code of keys) if (!held.includes(code)) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
        held = keys;
    }
    let hits = false;
    for (let frame = 0; frame < 42000 && match.phase !== 'complete'; frame++) {
        const next = [];
        if (match.phase === 'fight') {
            const gap = match.p2.x - match.p1.x;
            if (Math.abs(gap) > 48) next.push(gap > 0 ? 'KeyD' : 'KeyA');
            if (frame % 8 < 4) next.push(['KeyK', 'KeyJ', 'KeyL', 'KeyU'][Math.floor(frame / 8) % 4]);
        }
        press(next);
        step();
        if (match.p2.health < 100) hits = true;
    }
    press([]);
    return { hits, phase: match.phase, wins: Math.max(match.p1.wins, match.p2.wins) };
}

// Exercita regressões do motor com os mesmos lutadores e comandos da arena.
export async function checkCombat() {
    const [{ FIGHTERS, GROUND, LEFT_WALL, PUSH_DISTANCE }, { InputBuffer }, { Fighter, moveFor }, combat] = await Promise.all([
        import('../labs/rock-kombat/constants.js'),
        import('../labs/rock-kombat/input.js'),
        import('../labs/rock-kombat/fighter.js'),
        import('../labs/rock-kombat/combat.js')
    ]);
    const { applyHit, bodyPush, resolveCombat, spawnProjectile, updateProjectiles } = combat;

    function assert(condition, detail) {
        if (!condition) throw new Error(detail);
    }

    function setup(first = 0, second = 1) {
        const p1 = new Fighter(FIGHTERS[first], new InputBuffer());
        const p2 = new Fighter(FIGHTERS[second], new InputBuffer(), true);
        const match = { p1, p2, effects: [], rings: [], projectiles: [], damageNumbers: [], events: [], shake: 0, hitStop: 0 };
        p1.setMatch(match);
        p2.setMatch(match);
        p1.reset(700);
        p2.reset(700 + PUSH_DISTANCE);
        let frame = 0;

        function step(count = 1) {
            for (let i = 0; i < count; i++) {
                frame++;
                p1.input.updateFrame(frame);
                p2.input.updateFrame(frame);
                p1.update(p2);
                p2.update(p1);
                bodyPush(match);
                resolveCombat(match);
                updateProjectiles(match);
            }
        }

        return { p1, p2, match, step };
    }

    {
        const { p1, p2, step } = setup();
        p1.input.tap('light');
        step();
        p1.input.tap('medium');
        step(5);
        assert(p1.move?.name === 'medium' && p2.health < 100, 'Comando antecipado não encaixou no combo');
        step(8);
        assert(p1.combo === 2 && p1.comboDamage > 0, 'Segundo golpe não entrou no combo');
        p1.input.tap('dash');
        step();
        assert(!p1.encore && p1.dashType === 'forward' && !p1.move, 'Bis não cancelou a recuperação');
        p1.input.tap('light');
        step(7);
        assert(p1.combo === 3, 'Bis interrompeu a contagem do combo');
    }

    {
        const { p1, p2, step } = setup();
        p1.input.tap('launcher');
        step(9);
        assert(p2.launched, 'Lançador não levantou o rival');
        p1.input.tap('jump');
        step();
        assert(p1.superJumping && !p1.grounded(), 'Lançador não aceitou o salto com toque rápido');
        step(7);
        p1.input.tap('light');
        step(7);
        assert(p1.combo >= 2, 'Golpe aéreo não conectou após o lançador');
    }

    {
        const { p1, p2, step } = setup();
        p2.x = 1140;
        p1.input.tap('jump');
        step(10);
        assert(p1.y < GROUND - 95, 'Salto não chegou à altura do dash');
        p1.input.tap('dash');
        step();
        assert(p1.dashType === 'air', 'Dash aéreo não começou');
        step(70);
        assert(p1.grounded() && p1.dashType === null, 'Dash aéreo travou a queda');
    }

    {
        const { p1, p2, match } = setup();
        p1.x = LEFT_WALL;
        p2.x = LEFT_WALL + 4;
        bodyPush(match);
        assert(p1.x === LEFT_WALL && p2.x - p1.x === PUSH_DISTANCE, 'Colisão de corpo cedeu no canto');
        p1.beginMove('light');
        p2.beginMove('light');
        p1.moveFrame = p1.move.startup;
        p2.moveFrame = p2.move.startup;
        resolveCombat(match);
        assert(p1.health < 100 && p2.health < 100, 'O primeiro jogador teve prioridade em golpes simultâneos');
    }

    {
        const { p1, p2, match } = setup();
        p1.beginMove('throw');
        p1.moveFrame = p1.move.startup;
        p2.y -= 12;
        resolveCombat(match);
        assert(p2.health === 100, 'Agarrão terrestre acertou um rival no ar');
        p2.y = GROUND;
        resolveCombat(match);
        assert(p2.health < 100 && p2.launched, 'Agarrão não acertou um rival ao alcance');
    }

    {
        const { p1, p2, match } = setup();
        const move = moveFor(p1, 'special');
        p1.beginMove('heavy');
        p2.input.down('right');
        spawnProjectile(match, p1, move);
        updateProjectiles(match);
        assert(p2.health === 100 && match.projectiles.length === 0, 'Projétil não foi aparado');
        assert(p1.move?.name === 'heavy', 'Aparar projétil interrompeu remotamente seu dono');
    }

    {
        const { p1, p2, match } = setup();
        p1.wins = 1;
        p2.health = 2;
        const light = moveFor(p1, 'light');
        applyHit(match, p1, p2, light);
        assert(p2.health === 1 && p2.state === 'dizzy' && match.finishTimer === 210, 'Finalização não abriu no último round');
        applyHit(match, p1, p2, light);
        assert(p2.health === 0 && match.stageFinisher && !match.hyperFinish, 'Nocaute comum foi identificado como Hyper');
    }

    for (let index = 0; index < FIGHTERS.length; index++) {
        const { p1, p2, step } = setup(index, (index + 1) % FIGHTERS.length);
        p1.meter = 200;
        p2.x = 980;
        p1.input.tap('hyper');
        step(94);
        assert(p1.meter < 200 && p2.health < 88, `Hyper de ${p1.data.name} não atingiu o rival`);
    }

    return true;
}

// Exercita as transições de tela e o teclado no próprio navegador, sem depender
// da velocidade de renderização nem da dificuldade que ficou no localStorage.
export async function checkModes() {
    const click = selector => document.querySelector(selector).click();
    const { step } = window.__lab;
    const advance = n => { for (let frame = 0; frame < n; frame++) step(); };
    function assert(ok, message) { if (!ok) throw new Error(message); }
    async function start(button = '#fight-button') {
        click(button);
        const start = document.querySelector('#versus-start');
        for (let i = 0; start.disabled && i < 200; i++) await new Promise(resolve => setTimeout(resolve, 20));
        assert(!start.disabled && document.querySelector('#versus-back').hidden, 'Falha ao carregar a luta');
        start.click();
        advance(95);
        return window.__lab.match;
    }
    function back() {
        click('#pause-button');
        click('#quit-button');
        click('#select-back');
    }
    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));

    click('[data-mode=training]');
    const treino = await start();
    key('KeyP', true);
    key('KeyP', false);
    advance(86);
    assert(treino.p2.health < 100 && treino.p1.meter === 300, 'Energia ou dano no treino');
    advance(240);
    assert(treino.bestCombo >= 2 && treino.p2.health === 100 && treino.timerFrames === 99 * 60, 'Recuperação do treino');
    back();

    click('[data-mode=local]');
    const local = await start();
    key('KeyD', true);
    key('ArrowLeft', true);
    advance(30);
    key('KeyD', false);
    key('ArrowLeft', false);
    key('KeyJ', true);
    key('KeyJ', false);
    advance(10);
    assert(local.p1.health < 100 && local.p2.health === 100 && local.cpuDamage === 1, 'Controles do segundo jogador');
    back();

    click('[data-mode=tour]');
    const stages = new Set();
    const rivals = new Set();
    for (let i = 0; i < 3; i++) {
        const match = await start(i ? '#next-button' : '#fight-button');
        stages.add(match.stageId);
        rivals.add(match.p2.data.id);
        if (i === 2) assert(match.p2.alt && match.p1.data.id === match.p2.data.id, 'Paleta do reflexo');
        // Simula o fim do segundo round. fightRounds cobre a partida completa.
        match.p1.wins = 1;
        match.p2.health = 0;
        advance(180);
        assert(match.phase === 'complete' && document.querySelector('#next-button').hidden === (i === 2), 'Progressão da turnê');
    }
    assert(stages.size === 3 && rivals.size === 3, 'Rival ou palco repetido na turnê');
    click('#change-button');
    click('#select-back');
    return true;
}
