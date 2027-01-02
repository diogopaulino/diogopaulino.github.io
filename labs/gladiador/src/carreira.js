/**
 * Gladiador · carreira, melhorias e jogos do dia, sem 3D.
 *
 * CARREIRA   dez lutas entre 73 e 80 d.C. Vencer abre a próxima. Perder com favor ≥ 50 rende a missio: sai com
 *            vida, com bolsa menor, e pode tentar de novo. Ninguém morre.
 * MELHORIA   cinco níveis por atributo. Nível n custa 60 · n^1,35 denários, arredondado à dezena.
 * DIA        a semente é a data local. Três rivais em sequência, e o vigor que sobrar passa para a luta seguinte:
 *            cura de 30% do que falta entre uma e outra.
 *            pontos da luta = (100 + 20·nível) · vitória + 1,2·favor + 80·(vigor restante) + 15 por aparo + 8 por esquiva
 *
 * Nomes de rivais vêm de grafites e inscrições (Celado, Crescente, Marco Atílio, Hilaro, Récio Félix, Petraites).
 * O encontro deles com Aulo, que é fictício, também é ficção. Prisco e Vero lutaram na inauguração, segundo Marcial.
 */
import { clamp, numeroDoDia, sorteio } from './calculo.js';
import { CLASSES } from './regras.js';

export const ATRIBUTOS = {
    vigor: { nome: 'Vigor', diz: 'Aguenta mais golpes', por: 0.06 },
    folego: { nome: 'Fôlego', diz: 'Recupera mais rápido', por: 0.09 },
    dano: { nome: 'Força', diz: 'Bate mais forte', por: 0.05 },
    couraca: { nome: 'Couraça', diz: 'Sofre menos dano', por: -0.05 },
    ritmo: { nome: 'Ritmo', diz: 'Golpeia mais depressa', por: 0.022 }
};
export const NIVEIS = 5;
export const custo = n => Math.round(60 * (n + 1) ** 1.35 / 10) * 10;
export const multiplica = treino => Object.fromEntries(Object.entries(ATRIBUTOS).map(([k, a]) => [k, 1 + a.por * clamp(treino[k] || 0, 0, NIVEIS)]));

/** Classe liberada depois de vencer a luta de número `n`. */
export const LIBERA = { murmilo: 0, tracio: 2, reciario: 4, secutor: 6 };
export const SOBRE = {
    murmilo: 'Escudo grande e espada curta. Equilibrado, bom para começar.',
    tracio: 'Lâmina curva que passa pela borda do escudo. Rápido e menos protegido.',
    reciario: 'Tridente e rede, sem elmo. Alcança longe e sofre de perto.',
    secutor: 'Elmo liso e escudo pesado. Aguenta muito, mas cansa cedo.'
};

export const TRAJES = [
    { id: 'azul', nome: 'Tanga azul', cor: 0x3a4250, preco: 0 },
    { id: 'verde', nome: 'Tanga verde', cor: 0x39492c, preco: 60 },
    { id: 'purpura', nome: 'Tanga púrpura', cor: 0x40182c, preco: 180 },
    { id: 'branca', nome: 'Tanga branca', cor: 0xa89c86, preco: 120 },
    { id: 'prata', nome: 'Armadura de prata', prata: true, preco: 600 }
];

export const LUTAS = [
    { ano: 73, lugar: 'forum', onde: 'Cápua', nome: 'Hermes', tipoRival: 'murmilo', nivel: 0, aprende: true, hora: 9.5, diz: 'Seu lanista quer saber se você presta. Hermes treina com espada sem corte, mas ainda dói.' },
    { ano: 73, lugar: 'forum', onde: 'Cápua', nome: 'Crescente', tipoRival: 'reciario', nivel: 1, hora: 11, diz: 'Um grafite de Pompeia chama Crescente de “senhor das moças”. Ele usa rede: esquive para o lado.' },
    { ano: 74, lugar: 'forum', onde: 'Nola', nome: 'Celado', tipoRival: 'tracio', nivel: 2, hora: 15.8, diz: 'O trácio Celado é o “suspiro das moças”. A lâmina curva fura a guarda: apare no instante do golpe.' },
    { ano: 75, lugar: 'forum', onde: 'Nola', nome: 'Hilaro', tipoRival: 'murmilo', nivel: 3, hora: 16.9, diz: 'Hilaro lutava na trupe de Nero e somava muitas vitórias. Escudo grande cansa: faça-o defender.' },
    { ano: 76, lugar: 'forum', onde: 'Putéolos', nome: 'Marco Atílio', tipoRival: 'murmilo', nivel: 4, hora: 10.4, diz: 'Estreante, Atílio venceu Hilaro. Homem livre, entrou na arena por vontade própria.' },
    { ano: 77, lugar: 'forum', onde: 'Putéolos', nome: 'Lúcio Récio Félix', tipoRival: 'tracio', nivel: 5, hora: 17.3, diz: 'Récio Félix tinha doze vitórias até encontrar Atílio. Agora quer recuperar a fama com você.' },
    { ano: 78, lugar: 'forum', onde: 'Pompeia', nome: 'Petraites', tipoRival: 'secutor', nivel: 6, hora: 14, diz: 'O nome de Petraites aparece em copos de vidro vendidos como lembrança. Não troque golpe por golpe.' },
    { ano: 80, lugar: 'coliseu', onde: 'Anfiteatro Flávio', nome: 'Áster', tipoRival: 'reciario', nivel: 7, hora: 11.3, diz: 'O anfiteatro acaba de abrir. São cem dias de jogos e a cidade inteira quer ver quem chegou do interior.' },
    { ano: 80, lugar: 'coliseu', onde: 'Anfiteatro Flávio', nome: 'Triunfo', tipoRival: 'secutor', nivel: 8, hora: 15.2, diz: 'Sêneca conta que um murmilo chamado Triunfo reclamava da falta de jogos. Este luta como se cada um fosse o último.' },
    { ano: 80, lugar: 'coliseu', onde: 'Anfiteatro Flávio', nome: 'Vero', tipoRival: 'murmilo', nivel: 9, empate: true, hora: 17.1, diz: 'Tito está na tribuna. Marcial descreveu uma luta assim, entre Prisco e Vero. Dê ao público algo para lembrar.' }
];

export const MODOS = [
    { id: 'calor', nome: 'Sol a pino', diz: 'O fôlego volta mais devagar', sol: 0.78, hora: 12.2 },
    { id: 'frio', nome: 'Público frio', diz: 'O favor começa em zero', favor: 0, hora: 9 },
    { id: 'festa', nome: 'Dia de festa', diz: 'O favor começa alto', favor: 60, hora: 15 },
    { id: 'tarde', nome: 'Fim de tarde', diz: 'O fôlego volta mais rápido', sol: 1.15, hora: 17.6 }
];
const RIVAIS = ['Antero', 'Cálamo', 'Dáfnis', 'Escílax', 'Espículo', 'Fúsco', 'Glauco', 'Íncito', 'Licínio', 'Lúcio Assício', 'Meleagro', 'Nobílior', 'Óceano', 'Pugnax', 'Próculo', 'Serpênio', 'Tigris', 'Ursício'];
const CASAS = ['coliseu', 'forum'];

export function jogosDoDia(data = new Date()) {
    const numero = numeroDoDia(data);
    const r = sorteio(numero * 7 + 31);
    const modo = MODOS[Math.floor(r() * MODOS.length)];
    const tipos = Object.keys(CLASSES);
    const nomes = [...RIVAIS];
    const lugar = CASAS[Math.floor(r() * 1.6)];
    const lutas = [2, 4, 6].map((base, i) => ({
        nome: nomes.splice(Math.floor(r() * nomes.length), 1)[0], tipoRival: tipos[Math.floor(r() * 4)], nivel: base + Math.floor(r() * 2),
        lugar, hora: Math.min(17.9, modo.hora + i * 0.35), semente: numero + i * 97, sol: modo.sol ?? 1, favor: modo.favor ?? 30
    }));
    return { numero, modo, lugar, tipo: tipos[Math.floor(r() * 4)], lutas };
}

export const cura = (vida, max) => Math.round(vida + (max - vida) * 0.3);

export function pontos(d, nivel) {
    const venceu = d.vence !== 'rival';
    return Math.round((venceu ? 100 + 20 * nivel : 0) + d.favor * 1.2 + 80 * Math.max(0, d.A.vida / d.A.vidaMax) + d.feitos.aparos * 15 + d.feitos.esquivas * 8);
}

/** Dias seguidos: cresce se a última participação foi ontem, recomeça se ficou um dia de fora. */
export function sequencia(ultimo, atual, hoje = new Date()) {
    const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
    if (ultimo === numeroDoDia(hoje)) return atual;
    return ultimo === numeroDoDia(ontem) ? atual + 1 : 1;
}
