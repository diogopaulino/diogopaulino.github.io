/** Gladiador · tudo o que fica guardado entre visitas, num item só do localStorage. */
const CHAVE = 'gladiador:v1';
const VAZIO = () => ({
    denarios: 0,
    luta: 0,
    palmas: [],
    classe: 'murmilo',
    treino: { vigor: 0, folego: 0, dano: 0, couraca: 0, ritmo: 0 },
    traje: 'azul',
    compras: ['azul'],
    dia: { numero: 0, pontos: 0, sequencia: 0, recorde: 0, melhorSequencia: 0 },
    quiz: { numero: 0, acertos: 0, jogou: 0 },
    cesar: null,
    legados: [],
    curiosidades: ['imperador', 'polegar', 'concreto'],
    vitorias: 0,
    som: true
});

let atual = null;

export function progresso() {
    if (atual) return atual;
    atual = VAZIO();
    try {
        const lido = JSON.parse(localStorage.getItem(CHAVE) || 'null');
        if (lido && typeof lido === 'object') for (const k of Object.keys(atual)) {
            if (lido[k] === undefined || typeof lido[k] !== typeof atual[k] && atual[k] !== null) continue;
            atual[k] = atual[k] && typeof atual[k] === 'object' && !Array.isArray(atual[k]) ? { ...atual[k], ...lido[k] } : lido[k];
        }
    } catch { /* navegador sem armazenamento: o jogo segue só na memória */ }
    return atual;
}

export function guarda(muda) {
    if (muda) Object.assign(progresso(), muda);
    try { localStorage.setItem(CHAVE, JSON.stringify(progresso())); } catch { /* idem */ }
    window.dispatchEvent(new CustomEvent('gladiador:progresso'));
}

/** Sorteia curiosidades ainda fechadas. Devolve as novas. */
export function libera(album, quantas = 1) {
    const p = progresso();
    const novas = [];
    for (let i = 0; i < quantas; i++) {
        const fechadas = album.filter(c => !p.curiosidades.includes(c.id));
        if (!fechadas.length) break;
        const c = fechadas[Math.floor(Math.random() * fechadas.length)];
        p.curiosidades.push(c.id);
        novas.push(c);
    }
    guarda();
    return novas;
}
