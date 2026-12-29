// O que roda dentro do aparelho: ligar, capa do jogo, partida, pausa e fim. Não conhece a página nem o 3D.
//
// Um jogo é { id, titulo, modos, recorde, capa(visor, t), cria(gb, modo) } e a partida criada é
// { passo(), desenha(visor), pontos, fim }, com fim = null até acabar e depois { vitoria, nota }.
// O relógio é fixo em 60 passos por segundo, então a partida corre igual em telas de 60, 90 ou 120 Hz.
import { Visor, zeros } from './visor.js?v=1';
import { toca, Trilha } from './som.js?v=1';

export const PASSO = 1000 / 60;
const LOGO = 108, ESPERA = 62; // passos até o logo parar e até abrir a capa

export function guarda(chave, valor) {
    try { localStorage.setItem(chave, String(valor)); } catch { /* sem armazenamento, vale só nesta visita */ }
}
export function le(chave, padrao) {
    try { return localStorage.getItem(chave) ?? padrao; } catch { return padrao; }
}

export class Sistema {
    constructor({ anuncia = () => {}, vibra = () => {}, mudou = () => {} } = {}) {
        this.visor = new Visor();
        this.trilha = new Trilha();
        this.estado = 'desligado';
        this.presos = new Set();
        this.novos = new Set();
        this.desde = {};
        this.t = 0;
        this.avisa = anuncia;
        this.mudou = mudou;
        const s = this;
        // O que cada jogo enxerga do aparelho.
        this.gb = {
            tem: b => s.presos.has(b),
            bateu: b => s.novos.has(b),
            /** Verdadeiro ao apertar e depois em intervalos, com o botão preso. */
            repete: (b, espera = 14, ritmo = 5) => s.novos.has(b) || (s.presos.has(b) && s.desde[b] >= espera && (s.desde[b] - espera) % ritmo === 0),
            som: toca,
            vibra,
            anuncia,
            sorte: (n = 1) => Math.random() * n,
            dado: n => Math.floor(Math.random() * n)
        };
    }

    entra(estado) {
        this.estado = estado;
        this.t = 0;
        this.mudou(estado);
    }

    liga(jogo) {
        this.jogo = jogo;
        this.partida = null;
        this.trilha.para();
        this.soltaTudo();
        const salvo = Math.max(0, jogo.modos.findIndex(m => m.id === le(jogo.chaveModo || `game-boy:${jogo.id}:modo`)));
        this.modo = salvo;
        this.recorde = Number(le(jogo.recorde, 0)) || 0;
        this.entra('logo');
    }

    desliga() {
        this.trilha.para();
        this.partida = null;
        this.jogo = null;
        this.soltaTudo();
        this.visor.limpa(0);
        this.entra('desligado');
    }

    abreCapa() {
        this.partida = null;
        this.trilha.toca(this.jogo.musicaCapa || null);
        this.entra('capa');
        this.avisa(`${this.jogo.nome}. Aperte Start para jogar.`);
    }

    comeca() {
        this.partida = this.jogo.cria(this.gb, this.jogo.modos[this.modo].id);
        this.antes = this.recorde;
        this.soltaTudo();
        toca('comeca');
        this.trilha.toca(this.jogo.musica || null);
        this.entra('jogo');
        this.avisa('Partida em andamento.');
    }

    pausa() {
        if (this.estado !== 'jogo') return;
        this.trilha.para();
        this.soltaTudo();
        this.entra('pausa');
        this.avisa('Jogo pausado.');
    }

    volta() {
        if (this.estado !== 'pausa') return;
        this.soltaTudo();
        this.trilha.toca(this.jogo.musica || null);
        this.entra('jogo');
        this.avisa('Partida em andamento.');
    }

    trocaModo(d) {
        const n = this.jogo.modos.length;
        if (n < 2 || !d) return;
        this.modo = (this.modo + d + n) % n;
        guarda(this.jogo.chaveModo || `game-boy:${this.jogo.id}:modo`, this.jogo.modos[this.modo].id);
        toca('cursor');
        this.mudou(this.estado);
    }

    escolheModo(i) {
        if (this.estado !== 'capa' && this.estado !== 'fim') return;
        this.trocaModo(i - this.modo);
        if (this.estado === 'fim') this.abreCapa();
    }

    anota() {
        const p = Math.floor(this.partida?.pontos || 0);
        if (p <= this.recorde) return;
        this.recorde = p;
        guarda(this.jogo.recorde, p);
    }

    aperta(b) {
        if (this.presos.has(b)) return;
        this.presos.add(b);
        this.novos.add(b);
        this.desde[b] = 0;
        const e = this.estado;
        if (e === 'jogo') {
            if (b === 'start') { toca('pausa'); this.pausa(); }
            else this.partida.aperta?.(b);
        } else if (e === 'pausa') {
            if (b === 'start' || b === 'a') { toca('pausa'); this.volta(); }
            else if (b === 'select') this.comeca();
            else if (b === 'b') { this.anota(); toca('cursor'); this.abreCapa(); }
        } else if (e === 'capa') {
            if (b === 'left') this.trocaModo(-1);
            else if (b === 'right' || b === 'select') this.trocaModo(1);
            else if (b === 'start' || b === 'a') this.comeca();
        } else if (e === 'fim' && this.t > 24) {
            if (b === 'start' || b === 'a') this.comeca();
            else if (b === 'b') { toca('cursor'); this.abreCapa(); }
        } else if (e === 'logo' && this.t > LOGO && (b === 'start' || b === 'a')) this.abreCapa();
    }

    solta(b) {
        if (!this.presos.delete(b)) return;
        if (this.estado === 'jogo') this.partida?.solta?.(b);
    }

    soltaTudo() {
        for (const b of [...this.presos]) this.solta(b);
        this.novos.clear();
    }

    passo() {
        this.t++;
        for (const b of this.presos) this.desde[b]++;
        if (this.estado === 'logo') {
            if (this.t === LOGO) toca('ligar');
            if (this.t === LOGO + ESPERA) this.abreCapa();
        } else if (this.estado === 'jogo') {
            this.partida.passo();
            if (this.partida.fim) this.acaba();
        }
        this.novos.clear();
    }

    acaba() {
        const { vitoria, nota } = this.partida.fim;
        this.novoRecorde = this.partida.pontos > this.antes;
        this.anota();
        this.trilha.para();
        this.soltaTudo();
        toca(vitoria ? 'vitoria' : 'fim');
        this.gb.vibra(vitoria ? 30 : [40, 60, 120]);
        this.entra('fim');
        this.avisa(`${vitoria ? 'Vitória' : 'Fim de jogo'}. ${this.partida.pontos} pontos.${this.novoRecorde ? ' Novo recorde.' : nota ? ` ${nota}.` : ''}`);
    }

    desenha() {
        const v = this.visor;
        v.inteiro();
        switch (this.estado) {
            case 'desligado': v.limpa(0); return;
            case 'logo': {
                v.limpa(0);
                const y = Math.min(1, this.t / LOGO) * 78 - 16;
                v.letreiro('GAME BOY', Math.round(y), 3, -1);
                if (this.t >= LOGO) v.texto('®', 146, y);
                return;
            }
            case 'capa': return this.desenhaCapa(v);
        }
        this.partida.desenha(v);
        v.inteiro();
        if (this.estado === 'pausa') {
            v.janela(20, 44, 120, 62);
            v.centro('PAUSA', 52);
            v.texto('START', 28, 66, 2); v.texto('VOLTAR', 80, 66);
            v.texto('SELECT', 28, 78, 2); v.texto('DE NOVO', 80, 78);
            v.texto('B', 28, 90, 2); v.texto('SAIR', 80, 90);
        } else if (this.estado === 'fim' && this.t > 20) {
            const { vitoria, nota } = this.partida.fim;
            v.janela(12, 32, 136, 82);
            v.centro(vitoria ? 'VITÓRIA!' : 'FIM DE JOGO', 41);
            v.centro(`${Math.floor(this.partida.pontos)} PONTOS`, 55);
            if (this.novoRecorde) { if (this.t & 16) v.centro('NOVO RECORDE!', 68); }
            else v.centro(nota || `RECORDE ${this.recorde}`, 68, 2);
            v.texto('START', 22, 85, 2); v.texto('DE NOVO', 78, 85);
            v.texto('B', 22, 98, 2); v.texto('CAPA', 78, 98);
        }
    }

    desenhaCapa(v) {
        v.limpa(0);
        this.jogo.capa(v, this.t);
        v.inteiro();
        const m = this.jogo.modos;
        v.rect(0, 104, 160, 40, 0);
        v.rect(0, 104, 160, 1, 3);
        if (m.length > 1) {
            v.centro(m[this.modo].nome, 109);
            v.texto('<', 14 - (this.t >> 4 & 1), 109, 2);
            v.texto('>', 138 + (this.t >> 4 & 1), 109, 2);
        } else v.centro(m[0].nome, 109);
        if (this.t % 60 < 40) v.centro('APERTE START', 122);
        v.centro(`RECORDE ${zeros(this.recorde, 5)}`, 134, 2);
    }
}
