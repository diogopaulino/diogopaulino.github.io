const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function chessMatch() {
    const mode = document.querySelector('#modeSelect');
    mode.value = 'local';
    mode.dispatchEvent(new Event('change'));
    document.querySelector('#startButton').click();
    await delay(650);
    const board = document.querySelector('#scene');
    const announcement = document.querySelector('#boardAnnouncement');
    let square = 'e2';
    const key = code => board.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
    for (const target of ['f2', 'f3', 'e7', 'e5', 'g2', 'g4', 'd8', 'h4']) {
        board.focus();
        for (let i = 0; square !== target && i < 16; i++) {
            const dx = target.charCodeAt(0) - square.charCodeAt(0);
            const dy = Number(target[1]) - Number(square[1]);
            key(dx > 0 ? 'ArrowRight' : dx < 0 ? 'ArrowLeft' : dy > 0 ? 'ArrowUp' : 'ArrowDown');
            square = announcement.textContent.slice(0, 2);
        }
        if (square !== target) throw Error('Casa inacessível pelo teclado: ' + target);
        key('Enter');
        // O próximo comando precisa do fim da animação e da troca de turno.
        // Na última jogada o botão de dica permanece desabilitado pelo mate.
        if (target !== 'h4') {
            for (let i = 0; i < 120 && document.querySelector('#hintBtn').disabled; i++) await delay(50);
        }
    }
}

export function minefield() {
    const select = document.querySelector('#difficulty-select');
    select.value = 'beginner';
    select.dispatchEvent(new Event('change'));
    // Tabuleiro fixo: desliga o "Sem chute" pela própria caixa (senão o gerador
    // pode sortear de novo até achar um campo resolvível só com lógica).
    const noGuess = document.querySelector('#noguess-toggle');
    const noGuessWas = noGuess?.checked;
    if (noGuess?.checked) noGuess.click();
    const reset = document.querySelector('#reset-btn');
    const mines = [1, 10, 14, 18, 32, 40, 61, 70, 73, 78];
    // Primeiro toque em (5,1): a zona segura 3x3 em volta dele não tem mina
    // da lista, então o sorteio semeado reproduz exatamente as 10 minas.
    const first = 46;
    const results = [];
    for (const win of [false, true]) {
        reset.click();
        const cells = [...document.querySelectorAll('.cell')];
        // A primeira jogada distribui as minas. Fornece um tabuleiro conhecido
        // apenas durante o sorteio, depois joga pelos botões normais.
        const coords = mines.flatMap(i => [(Math.floor(i / 9) + 0.5) / 9, (i % 9 + 0.5) / 9]);
        const random = Math.random;
        try {
            Math.random = () => coords.length ? coords.shift() : random();
            cells[first].click();
        } finally { Math.random = random; }
        if (win) cells.forEach((cell, i) => { if (!mines.includes(i)) cell.click(); });
        else {
            for (const type of ['pointerdown', 'pointerup']) {
                cells[1].dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 7, bubbles: true }));
            }
        }
        results.push(reset.querySelector('use').getAttribute('href'));
        if (!document.querySelector(win ? '.cell use[href="#flag"]' : '.cell use[href="#mine"]')) {
            throw Error('Faltou o ícone do campo ao terminar a partida');
        }
        if (win) document.querySelector('#resultAgain').click();
        else document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        if (!document.querySelector('#result').hidden || !document.activeElement.matches('#board .cell[tabindex="0"]')) {
            throw Error('O foco deve voltar ao campo ao fechar o resultado');
        }
        // O toque não move o foco: voltar ao canto tiraria a mina atingida da tela.
        if (!win && document.activeElement !== cells[1]) throw Error('O foco deve voltar à última célula tocada');
    }
    if (noGuess && noGuess.checked !== noGuessWas) noGuess.click();
    return results;
}
