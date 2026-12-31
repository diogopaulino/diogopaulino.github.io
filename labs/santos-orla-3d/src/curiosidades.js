/**
 * Santos no meio do jogo: 12 cartões-postais escondidos na orla, a locutora do rádio e o que o povo conta.
 *
 * Postal: gira a 1 m do chão e brilha a até 60 m; E a menos de 2,2 m abre o cartão e paga R$ 25. Os doze juntos
 *   pagam R$ 500. Os do que fica longe da praia (Centro, Valongo, morro) contam a história de lá.
 * Rádio: com uma estação ligada, uma fala entra aos 20 s e depois a cada 55 s, fora de missão e de perseguição. Se o
 *   aparelho tem voz em português, ela é lida; a legenda aparece sempre.
 * Os fatos saem de fontes da Prefeitura de Santos, da Alesp e do catálogo (catalogo.js). Onde as fontes
 *   divergem em data ou medida, o texto não crava o número.
 */
import * as THREE from 'three';
import { SPOTS } from './catalogo.js';
import { warpZ } from './config.js';
import { driveY } from './malha.js';

/** [id, nome, texto, x, z canônico] */
const CARDS = [
    ['pele', 'O Rei jogou aqui', 'Pelé vestiu a camisa do Santos de 1956 a 1974. O Museu Pelé fica no Valongo, no Centro Histórico.', -3085, 43],
    ['vila', 'Vila Belmiro', 'O estádio do Santos fica no bairro de mesmo nome, no meio das casas. Em dia de jogo, dá para ouvir o gol da rua.', -2700, 20],
    ['cafe', 'A Bolsa do Café', 'O palácio de 1922 onde se negociava o preço do café hoje é o Museu do Café, no Centro.', -2150, 30],
    ['monte', 'O bondinho do morro', 'O funicular do Monte Serrat sobe o morro desde 1927. Lá de cima dá para ver a cidade inteira.', -1500, 14],
    ['jardim', 'Jardim recordista', 'O jardim da orla está no Guinness como o maior jardim frontal de praia do mundo, com mais de 5 km.', -1180, 25],
    ['porto', 'O maior da América Latina', 'O Porto de Santos é o maior da América Latina. Os navios que passam rente à Ponta da Praia vão para lá.', -560, 43],
    ['bonifacio', 'Terra do Patriarca', 'José Bonifácio, o Patriarca da Independência, nasceu em Santos em 1763.', -250, 16],
    ['cubas', 'Vila desde 1546', 'Brás Cubas é o fundador de Santos, que virou vila em 1546.', 330, 28],
    ['santacasa', 'A Santa Casa', 'A Santa Casa de Santos, também obra de Brás Cubas, é citada como o primeiro hospital do Brasil.', 610, 43],
    ['balao', 'O Padre Voador', 'Bartolomeu de Gusmão, que fez subir um balão de ar quente em Lisboa no século 18, era santista.', 960, 22],
    ['tortos', 'Por que os prédios entortam', 'Os prédios da orla pisam em areia sobre uma camada de argila mole, que cede com o peso. Daí a inclinação.', 1480, 30],
    ['barra', 'A entrada da barra', 'Na Ponta da Praia o canal é estreito: dá para acenar para a tripulação do navio que entra.', 2260, 43]
];
const RADIO = [
    'Trânsito na orla: dois sentidos andando, e o motorista da esquerda olhando para o mar.',
    'Você sabia? Os canais de Santos foram projetados por Saturnino de Brito, e a cidade se localiza por eles até hoje.',
    'Dica da casa: aqui ninguém fala o nome da rua. Fala o canal.',
    'Hoje é dia de jogo na Vila Belmiro. Se ouvir gritaria, já sabe.',
    'Alô, turista: pão francês em Santos é média. Pede no balcão e finge costume.'
];

const paper = (text) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 176;
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, 176);
    for (const [at, color] of [[0, '#ff9e5e'], [0.5, '#ffd98a'], [0.52, '#2d7f96'], [0.78, '#1f5f78'], [0.8, '#e8d3a0'], [1, '#dcc189']]) sky.addColorStop(at, color);
    g.fillStyle = '#fffaf0';
    g.fillRect(0, 0, 256, 176);
    g.fillStyle = sky;
    g.fillRect(10, 10, 236, 156);
    g.fillStyle = '#fff3cf';
    g.beginPath();
    g.arc(184, 70, 22, 0, 7);
    g.fill();
    g.fillStyle = '#3a3f52';
    for (const [x, w, h, tilt] of [[24, 20, 54, 0.05], [48, 24, 72, -0.03], [76, 18, 46, 0.07], [98, 26, 62, 0]]) {
        g.save();
        g.translate(x, 98);
        g.rotate(tilt);
        g.fillRect(0, -h, w, h);
        g.restore();
    }
    g.fillStyle = '#fffaf0';
    g.font = '700 40px Impact, "Arial Narrow", sans-serif';
    g.lineWidth = 6;
    g.strokeStyle = '#a63b2a';
    g.strokeText(text, 60, 154);
    g.fillText(text, 60, 154);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
};

export class Lore {
    constructor(game, saved = []) {
        this.game = game;
        this.found = new Set(saved.filter?.((id) => CARDS.some((c) => c[0] === id)) || []);
        this.cards = CARDS.map(([id, name, text, x, zc]) => ({ id, name, text, x, z: warpZ(x, zc) }));
        this.placed = false;
        this.next = 20;
        this.order = [];
        const mat = new THREE.MeshStandardMaterial({ map: paper('SANTOS'), roughness: 0.55, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.12 });
        mat.emissiveMap = mat.map;
        this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 0.43), mat, CARDS.length);
        this.mesh.frustumCulled = this.mesh.visible = false;
        this.mesh.castShadow = true;
        game.app.scene.add(this.mesh);
    }

    spots() { return this.cards.filter((c) => !this.found.has(c.id)); }

    near() {
        const { player } = this.game;
        return this.spots().find((c) => Math.hypot(c.x - player.x, c.z - player.z) < 2.2) || null;
    }

    reveal(card) {
        const { game } = this;
        this.found.add(card.id);
        const n = this.found.size;
        game.panel.card(card.name, card.text, 11000);
        game.earn(n === CARDS.length ? 525 : 25);
        if (n === CARDS.length) game.panel.splash('Santista de coração', 'Os 12 postais encontrados · R$ 500', 'won');
        else game.panel.help(`Postal ${n} de ${CARDS.length}.`, 3000);
    }

    /** Uma curiosidade qualquer, sem repetir até acabar a lista. */
    any() {
        if (!this.order.length) {
            this.order = [...RADIO, ...CARDS.map((c) => c[2]), ...SPOTS.filter((s) => s.fact).map((s) => `${s.short || s.name}. ${s.fact}`)];
            for (let i = this.order.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
            }
        }
        return this.order.pop();
    }

    update(dt) {
        const { game } = this;
        const { player } = game;
        const { station } = game.sound;
        const v = game.car?.v;
        if (v && !v.off && station < 3 && !game.missions.active && !game.police.level && !game.panel.speaking) {
            this.next -= dt;
            if (this.next <= 0) {
                this.next = 55;
                const text = this.any();
                game.panel.say(['Canal 3 FM', 'Rádio Emissário', 'Surf Quebra-Mar'][station], text);
                const { audioOn } = this;
                if (audioOn) game.app.city.voice.speak(text);
                this.talking = audioOn;
            }
        } else if (this.talking && (!v || game.police.level)) {
            this.talking = false;
            game.app.city.voice.stop();
        }
        const { mesh } = this;
        const m = new THREE.Matrix4();
        let n = 0;
        for (const c of this.spots()) {
            if (Math.abs(c.x - player.x) > 60) continue;
            if (!c.placed) {
                Object.assign(c, game.reachable(c.x, c.z), { name: c.name, placed: true });
                if (game.space.solid(c.x, c.z, 0.5)) c.z += 1.2;
            }
            mesh.setMatrixAt(n++, m.makeRotationY(game.time * 1.4 + c.x).setPosition(c.x, driveY(c.x, c.z) + 1 + Math.sin(game.time * 2 + c.x) * 0.06, c.z));
        }
        mesh.count = n;
        mesh.visible = n > 0;
        if (n) mesh.instanceMatrix.needsUpdate = true;
    }

    get audioOn() {
        const { settings } = this.game.app;
        return !settings.muted;
    }
}
