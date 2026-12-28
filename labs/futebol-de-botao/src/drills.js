/**
 * Desafios: oito chutes montados na mesa, três tentativas cada. Valem as mesmas contas do jogo.
 * Coordenadas em milímetro, atacando para +x. `kit` são botões do atacante, `foes` do adversário.
 * Estrelas: 3 na primeira tentativa, 2 na segunda, 1 na terceira.
 */
import { BUTTON, FIELD, atRest, createWorld, flick, settle, step } from './physics.js?v=1';
import { ballAt } from './match.js?v=1';

export const DRILLS = [
    { id: 'penalti', name: 'Pênalti', text: 'Bola na marca, goleiro na linha. Escolha o canto.', ball: [630, 0], kit: [[540, 0]], foes: [], keeper: [827, 0, 0] },
    { id: 'canto', name: 'No canto', text: 'O goleiro fechou o lado de perto. Sobrou o outro.', ball: [560, -190], kit: [[470, -235]], foes: [], keeper: [800, -42, 0.22] },
    { id: 'encobrir', name: 'Encobrir', text: 'Ele saiu demais. Use a cavada, passa por cima.', ball: [420, 0], kit: [[330, 0]], foes: [], keeper: [742, 0, 0] },
    { id: 'fresta', name: 'Na fresta', text: 'Dois zagueiros, uma fresta entre eles.', ball: [380, 40], kit: [[285, 50]], foes: [[600, -14], [600, 66]], keeper: [815, 44, 0] },
    { id: 'corte', name: 'Corte fino', text: 'Seu botão está de lado. Pegue a bola na quina.', ball: [600, -20], kit: [[505, 66]], foes: [], keeper: [815, 18, 0] },
    { id: 'barreira', name: 'Barreira', text: 'Falta com barreira de três. Por cima ou por fora.', ball: [430, 0], kit: [[340, 0]], foes: [[560, -48], [560, 0], [560, 48]], keeper: [818, 0, 0] },
    { id: 'escanteio', name: 'Quase olímpico', text: 'Quase da linha de fundo, com o goleiro no primeiro pau.', ball: [745, 210], kit: [[722, 290]], foes: [], keeper: [822, 24, 0] },
    { id: 'longe', name: 'Do meio da rua', text: 'Do meio do campo, com um zagueiro na frente.', ball: [90, -60], kit: [[0, -72]], foes: [[430, -30]], keeper: [806, -8, 0] }
];

export const TRIES = 3;

/** Monta a mesa do desafio. Botão que não entra fica guardado fora do campo, na beirada de trás. */
export function setup(drill, w = createWorld()) {
    let spare = 0;
    for (const d of w.d) {
        const list = d.team ? drill.foes : drill.kit, spot = list[d.id % 10];
        Object.assign(d, { vx: 0, vy: 0, w: 0, a: d.team ? Math.PI : 0 });
        if (spot) [d.x, d.y] = spot;
        else {
            d.x = -FIELD.x + 30 + Math.floor(spare / 2) * (BUTTON.r * 2 + 6);
            d.y = (spare % 2 ? 1 : -1) * (FIELD.y - 20);
            spare++;
        }
    }
    const [x, y, a] = drill.keeper;
    Object.assign(w.k[0], { x: -FIELD.x + 24, y: 0, a: 0 });
    Object.assign(w.k[1], { x, y, a });
    ballAt(w, ...drill.ball);
    return w;
}

export const legalKit = drill => drill.kit.map((_, i) => i);
export const scored = w => w.log.goal === 1 && w.log.foul < 0 && !w.log.ownBefore;

/** Mesma interface de `Match` no que a tela usa, com regra de uma linha: entrou, valeu. */
export class DrillMatch {
    constructor(drill) {
        this.drill = drill;
        this.w = setup(drill);
        this.turn = 0;
        this.score = [0, 0];
        this.left = TRIES;
        this.solo = { id: -1, n: 0 };
        this.shot = true;
        this.restart = null;
        this.news = [];
        this.stars = 0;
        this.phase = 'ready';
    }

    legal() {
        return this.phase === 'ready' ? legalKit(this.drill) : [];
    }

    canShoot() {
        return false;
    }

    announce() {
        return false;
    }

    time() {}

    play(id, vx, vy, chip = false) {
        if (!this.legal().includes(id)) return false;
        flick(this.w, id, vx, vy, chip);
        this.phase = 'moving';
        return true;
    }

    tick() {
        if (this.phase !== 'moving') return false;
        step(this.w);
        if (this.w.t < 0.03 || (this.w.t < 9 && !atRest(this.w))) return false;
        const { log } = this.w, good = scored(this.w);
        settle(this.w);
        this.left--;
        this.last = { team: 0, id: this.w.kicker, shot: true, goal: good };
        if (good) {
            this.stars = this.left + 1;
            this.phase = 'end';
            this.news.push({ type: 'gol', team: 0, by: 0, id: this.w.kicker });
        } else {
            this.news.push({ type: log.foul >= 0 ? 'apito' : !log.ball ? 'furada' : log.lastKeeper >= 0 ? 'defesa' : log.post ? 'trave' : 'pra-fora', team: 0 });
            if (this.left > 0) {
                setup(this.drill, this.w);
                this.phase = 'ready';
            } else this.phase = 'end';
        }
        return true;
    }
}
