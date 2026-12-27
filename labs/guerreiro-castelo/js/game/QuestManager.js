/**
 * Objetivos da aventura. O HUD mostra o atual; atualizações exibem banner.
 * Trocar de objetivo no meio do jogo é festa (confete e elogio). No modo Fácil a voz lê o
 * objetivo novo assim que as falas acabam.
 */

export const QUEST_ORDER = [
    { id: 'explore_ship', text: 'Fale com seus amigos' },
    { id: 'talk_crew', text: 'Fale com seus amigos' },
    { id: 'horizon', text: 'Olhe o mar lá na frente' },
    { id: 'check_helm', text: 'Veja o leme do navio' },
    { id: 'teco_play', text: 'Chame o macaco Teco' },
    { id: 'free_helm', text: 'Peça para Teco soltar o leme' },
    { id: 'steer_rock', text: 'Desvie da rocha' },
    { id: 'reach_castle', text: 'Siga as estrelas até o castelo' },
    { id: 'other_entrance', text: 'Peça para Teco subir na árvore' },
    { id: 'hidden_door', text: 'Vá até a porta escondida' },
    { id: 'open_door', text: 'Abra a porta' },
    { id: 'stealth_up', text: 'Pegue as chaves. Shhh!' },
    { id: 'steal_keys', text: 'Pegue as chaves' },
    { id: 'find_camila', text: 'Encontre a princesa Camila' },
    { id: 'cell_key', text: 'Tente abrir a cela' },
    { id: 'teco_tiger', text: 'Peça para Teco pegar a chave do tigre' },
    { id: 'back_camila', text: 'Abra a cela de Camila' },
    { id: 'free_camila', text: 'Solte Camila' },
    { id: 'leave_cell', text: 'Volte ao salão com Camila' },
    { id: 'flee', text: 'Fuja do castelo!' },
    { id: 'reach_ship', text: 'Corra até o navio!' },
    { id: 'untie', text: 'Solte a corda do navio' },
    { id: 'raise_sail', text: 'Levante a vela' },
    { id: 'take_helm', text: 'Pegue o leme' },
    { id: 'escaped', text: 'Você escapou!' }
];

/** Trocas de objetivo que não são conquista: a primeira tarefa e o alarme da fuga. */
const QUIET = new Set(['explore_ship', 'talk_crew', 'flee', 'reach_ship']);

export class QuestManager {
    constructor(game) {
        this.game = game;
        this.current = QUEST_ORDER[0];
        this.completed = new Set();
        this._unread = '';
    }

    /** `quiet`: carregando partida salva, sem comemorar. */
    set(id, quiet = false) {
        const q = QUEST_ORDER.find((x) => x.id === id);
        if (!q) return;
        if (q !== this.current && !quiet && !QUIET.has(id)) this.game.celebrate();
        this.current = q;
        this._unread = q.text;
        if (this.game && this.game.hud) {
            this.game.hud.showObjective(q.text, id === 'flee');
        }
    }

    complete(id) {
        this.completed.add(id);
        const i = QUEST_ORDER.findIndex((x) => x.id === id);
        if (i >= 0 && i + 1 < QUEST_ORDER.length && this.current.id === id) {
            this.set(QUEST_ORDER[i + 1].id);
        }
    }

    update() {
        const g = this.game;
        if (!this._unread || g.dialogue.active || g.cutscenes.blocking || g.narrator.busy) return;
        if (g.mode.easy) g.narrator.say(null, this._unread);
        this._unread = '';
    }
}
