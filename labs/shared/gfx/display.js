// O custo dos alvos HDR, profundidade e pós cresce com largura × altura × DPR².
// Limita só o desenho 3D. A interface em CSS continua na resolução nativa.
export function displayRatio(width, height, limit, budget = 4_194_304) {
    const area = Math.max(1, width * height);
    return Math.min(window.devicePixelRatio || 1, limit, Math.sqrt(budget / area));
}

// Mantém o fator da resolução adaptativa ao mudar de monitor ou girar a tela.
export function scaleRatio(current, previousLimit, limit) {
    if (limit === previousLimit) return current;
    return previousLimit ? Math.min(1, current / previousLimit) * limit : limit;
}

// Diálogo nativo também aparece acima de menus e da tela cheia. Nunca recarrega
// sozinho: o navegador pode recuperar o contexto sem perder a partida.
export function graphicsNotice(recoverable = true) {
    const notice = document.createElement('dialog');
    notice.className = 'graphics-notice';
    notice.setAttribute('aria-labelledby', 'graphics-title');
    notice.setAttribute('aria-describedby', 'graphics-help');
    notice.innerHTML = `
        <style>
            dialog.graphics-notice {
                box-sizing: border-box; margin: auto; width: min(24rem, 90vw); max-height: 90dvh;
                overflow: auto; padding: 24px; color: #f3f6ff; background: #121826;
                border: 1px solid #394760; border-radius: 20px; text-align: left;
                font: 500 16px/1.5 system-ui, sans-serif; box-shadow: 0 16px 72px #0008;
            }
            dialog.graphics-notice::backdrop { background: #050915c9; }
            .graphics-notice strong { font-size: 1.2em; }
            .graphics-notice p { margin: 8px 0 18px; color: #bdcbe0; }
            .graphics-notice div { display: flex; gap: 12px; flex-wrap: wrap; }
            .graphics-notice :is(a, button) {
                display: inline-flex; align-items: center; justify-content: center; flex: auto;
                min-height: 44px; padding: 0 14px; border: none; border-radius: 12px;
                color: inherit; font: inherit; cursor: pointer; background: #263249;
            }
            .graphics-notice button { color: #0b1822; background: #8de3f9; }
            .graphics-notice strong:focus { outline: none; }
            .graphics-notice :is(a, button):focus-visible { outline: 2px solid white; outline-offset: 3px; }
        </style>
        <strong id="graphics-title" tabindex="-1" autofocus>Imagem 3D interrompida</strong>
        <p id="graphics-help">${recoverable
            ? 'Aguardando a recuperação automática. Se a imagem não voltar, recarregue a página.'
            : 'Recarregue a página para iniciar a cena novamente.'} O progresso não salvo pode ser perdido ao recarregar.</p>
        <div><a href="/labs/">Voltar aos labs</a><button type="button">Recarregar</button></div>`;
    notice.querySelector('button').addEventListener('click', () => location.reload());
    notice.addEventListener('cancel', event => event.preventDefault());
    // As teclas do diálogo não devem acionar atalhos do jogo por baixo dele.
    notice.addEventListener('keydown', event => event.stopPropagation());
    document.body.append(notice);
    notice.showModal();
    return () => {
        notice.close();
        notice.remove();
    };
}

export function watchContext(canvas, { onLost, onRestored } = {}) {
    let dismiss;
    function lost(event) {
        event.preventDefault();
        if (dismiss) return;
        if (document.pointerLockElement) document.exitPointerLock();
        dismiss = graphicsNotice();
        onLost?.();
    }
    function restored() {
        if (!dismiss) return;
        onRestored?.();
        dismiss();
        dismiss = null;
    }
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    return {
        get lost() { return Boolean(dismiss); },
        dispose() {
            canvas.removeEventListener('webglcontextlost', lost);
            canvas.removeEventListener('webglcontextrestored', restored);
            dismiss?.();
            dismiss = null;
        }
    };
}
