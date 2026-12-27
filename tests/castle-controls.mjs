// Piloto de teste de O Guerreiro e o Castelo no modo Fácil. Joga como uma criança que só
// conhece dois botões da tela: o do objetivo ("me leva") e o de ação. As cenas são puladas.
// Nada é chamado direto no jogo: se um botão sumir ou mudar de papel, a história para aqui.
export function castleControls(game) {
    // Passos fixos de 1/60 s; o relógio do palco avançaria o personagem entre as chamadas.
    game.stage.stop();
    const quests = [];
    const press = (id) => {
        const button = document.getElementById(id);
        for (const type of ['pointerdown', 'pointerup']) {
            button.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9 }));
        }
        button.click();
    };

    return function playBatch() {
        for (let i = 0; i < 90 && game.running && !game.loading; i++) {
            game.tick(1 / 60);
            game.scene.updateMatrixWorld();
            game.camera.updateMatrixWorld();
            const { id } = game.quests.current;
            if (quests.at(-1) !== id) quests.push(id);
            if (i % 24) continue;
            const skip = document.getElementById('btnSkip');
            if (!skip.hidden) skip.click();
            else if (document.body.dataset.control === 'walk' && !game.pilot.active) {
                const now = game.context();
                const act = now.kind === 'fight' || (now.kind === 'use' && now.item === game.marker.item);
                press(!act ? 'btnObjective' : game.hud.isTouch ? 'btnAction' : 'prompt');
            }
        }
        return {
            done: !document.getElementById('endOverlay').hidden,
            stage: game.stageId, quest: game.quests.current.id, quests,
            health: game.player.health, stars: game.inventory.stars
        };
    };
}
