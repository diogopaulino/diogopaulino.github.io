/**
 * Freguesia e pedidos. Quem pede fala do clima, nunca da ficha: cabe a quem atende ler as caixas.
 *
 * Um pedido compara com o filme assim:
 *   g       estantes aceitas            som     'D' só aceita dublado, 'L' só legendado
 *   quer    tags obrigatórias           min     duração máxima em minutos
 *   gosta   tags que fazem amar         idade   classificação máxima
 *   foge    tags que estragam a noite   certo   o filme exato que a pessoa tenta lembrar
 * O resultado sai de `avalia`: recusa com motivo, serve ou ama.
 */

export const CLIENTES = {
    dirce: { nome: 'Dona Dirce', paciencia: 3 },
    helio: { nome: 'Seu Hélio', paciencia: 3 },
    marcelo: { nome: 'Marcelo', paciencia: 3 },
    beto: { nome: 'Beto', paciencia: 4 },
    sandra: { nome: 'Sandra', paciencia: 2 },
    lucia: { nome: 'Lúcia', paciencia: 3 },
    wagner: { nome: 'Wagner', paciencia: 2 },
    carol: { nome: 'Carol', paciencia: 3 },
    tania: { nome: 'Tânia', paciencia: 2 }
};

export const PEDIDOS = {
    dirce: [
        { diz: 'Meu filho, eu queria um romance daqueles antigos, de suspirar. Mas não me dê filme novo, não.', g: ['romance'], quer: ['classico'], gosta: ['chorar'] },
        { diz: 'As meninas do bingo vão lá em casa. Quero rir, mas sem pouca-vergonha, e dublado, que ninguém enxerga a letrinha.', g: ['comedia', 'infantil'], gosta: ['classico', 'bicho'], som: 'D', idade: 10 },
        { diz: 'Me vê um com gente da minha idade namorando. Existe isso?', quer: ['velhos'], gosta: ['casal'], foge: ['susto'] }
    ],
    helio: [
        { diz: 'Quero um faroeste. Homem, cavalo e poeira. O resto é frescura.', quer: ['faroeste'], gosta: ['classico'] },
        { diz: 'Um de avião, que eu trabalhei em aeroporto. Mas nada de sangue, que eu janto assistindo.', quer: ['aviao'], gosta: ['suspense'], foge: ['sangue'] },
        { diz: 'O neto vem dormir em casa. Quero um para ver nós dois, avô e menino.', g: ['infantil', 'ficcao'], gosta: ['velhos', 'viagemtempo'], foge: ['susto', 'tiro'], idade: 0 }
    ],
    marcelo: [
        { diz: 'Primeiro encontro, lá em casa. Preciso de um romance leve. Se ela chorar, acabou minha noite.', quer: ['casal'], gosta: ['musica', 'jovem', 'engracado'], foge: ['chorar', 'susto', 'tiro'] },
        { diz: 'Quero um de ficção que dê nó na cabeça. Nada de bobagem com marciano.', g: ['ficcao'], gosta: ['suspense'], foge: ['engracado', 'familia'] },
        { diz: 'Ação, mas com moto. Moto faz diferença.', g: ['acao'], quer: ['perseguicao', 'casal'], gosta: ['casal'] }
    ],
    beto: [
        { diz: 'Moço, tem um de futebol? Minha mãe só deixa se for de criança.', quer: ['futebol'], gosta: ['crianca'], idade: 0 },
        { diz: 'Eu quero um de fantasma, mas um que não dê medo. Quer dizer, eu não tenho medo. É a minha irmã.', quer: ['fantasma'], gosta: ['musica'], foge: ['susto'], idade: 0 },
        { diz: 'Tem um de um bicho que o menino esconde da mãe? Eu vi na casa do meu primo e dormi no meio.', quer: ['bicho', 'crianca'], gosta: ['bicho'], certo: 'dragao', idade: 0 }
    ],
    sandra: [
        { diz: 'Hoje eu quero levar susto. Mas sangue, não. Sangue me dá sono.', g: ['terror'], gosta: ['sobrenatural', 'classico'], foge: ['sangue'] },
        { diz: 'Um suspense legendado. Dublado, não, que me irrita.', quer: ['suspense'], gosta: ['futuro', 'espaco', 'policia'], som: 'L' },
        { diz: 'Eu vi o cartaz de um com uma vila que aparece dentro da água. Assustador. Como chamava mesmo?', quer: ['sobrenatural'], certo: 'acude' }
    ],
    lucia: [
        { diz: 'Quero chorar. Chorar mesmo, de soluçar. E se for história real, melhor.', quer: ['chorar'], gosta: ['verdade'] },
        { diz: 'É para ver com a família toda, da minha avó ao caçula. E já é quase Natal, né?', g: ['infantil', 'comedia'], quer: ['familia'], gosta: ['natal'], idade: 0 },
        { diz: 'Um romance com mistério. Eu gosto de ficar desconfiada do moço.', g: ['romance'], quer: ['suspense'], gosta: ['casal'] }
    ],
    wagner: [
        { diz: 'Pancadaria. Mas de soco, tá? Não quero tiro. Quero ver técnica.', quer: ['luta'], gosta: ['superacao'], foge: ['tiro'] },
        { diz: 'A turma vai lá em casa. Quero o terror mais sangrento que você tiver.', g: ['terror'], quer: ['sangue'], gosta: ['hospital'] },
        { diz: 'Me dá um de robô com tiro. Não precisa ter história.', quer: ['robo'], gosta: ['tiro'] }
    ],
    carol: [
        { diz: 'Uma comédia de casal que termine bem. Eu acabei de terminar e não aguento tragédia.', g: ['comedia', 'romance'], quer: ['casal'], gosta: ['engracado'], foge: ['chorar'] },
        { diz: 'Tem musical? Ou pelo menos um em que as pessoas dançam?', quer: ['musica'], gosta: ['casal'], foge: ['susto'] },
        { diz: 'Eu estou lembrando de um em que o patrão e o menino do escritório trocam de corpo. Tem aí?', quer: ['engracado'], certo: 'troca' }
    ],
    tania: [
        { diz: 'Tenho uma hora e meia antes do plantão. Tem que caber. E me faz rir, por favor.', quer: ['engracado'], gosta: ['estrada', 'extraterrestre'], min: 90 },
        { diz: 'Quero um terrorzinho para rir junto. Aqueles que são sustos e bobagem.', g: ['terror'], quer: ['engracado'], gosta: ['susto'] },
        { diz: 'Me dá um suspense bom. Só não pode ter hospital, que eu passo o dia inteiro em um.', quer: ['suspense'], gosta: ['aviao', 'espaco', 'policia'], foge: ['hospital'] }
    ]
};

/** Compara filme e pedido. Devolve { nota: 0 | 1 | 2, motivo }. */
export function avalia(p, fm) {
    if (p.certo) return fm.id === p.certo ? { nota: 2 } : { nota: 0, motivo: 'errado' };
    if (p.lancamento) return fm.id === 'viaduto' ? { nota: 2 } : avalia(p.serve, fm);
    const tem = (t) => fm.tags.includes(t);
    const ruim = (p.foge || []).find(tem);
    if (ruim) return { nota: 0, motivo: { sangue: 'sangue', susto: 'medo', tiro: 'tiro', chorar: 'triste' }[ruim] || 'errado' };
    if (p.idade !== undefined && fm.idade > p.idade) return { nota: 0, motivo: 'idade' };
    if (p.som && fm.som !== p.som) return { nota: 0, motivo: p.som === 'D' ? 'legenda' : 'dublado' };
    if (p.min && fm.min > p.min) return { nota: 0, motivo: 'longo' };
    if (p.g && !p.g.includes(fm.g)) return { nota: 0, motivo: 'errado' };
    if ((p.quer || []).some((t) => !tem(t))) return { nota: 0, motivo: 'errado' };
    return { nota: (p.gosta || []).some(tem) ? 2 : 1 };
}

/** Quem veio atrás do lançamento e topa outra coisa se a conversa for boa. */
export const ALTERNATIVA = { g: ['acao', 'ficcao'], gosta: ['suspense', 'policia'], foge: ['faroeste'] };
