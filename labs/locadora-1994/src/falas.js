import { PEDIDOS } from './pedidos.js';

/**
 * Tudo o que se ouve na loja. Cada item vira áudio (tests/blender/truco-locadora/voz.py) e balão.
 * `pedido` segue a ordem de PEDIDOS; os outros grupos são as reações de cada pessoa.
 */
const pessoa = (quem, resto) => ({ pedido: PEDIDOS[quem].map((p) => p.diz), ...resto });

export const FALAS = {
    dirce: pessoa('dirce', {
        oi: ['Boa noite, meu filho.'], devolve: ['Vim trazer a fita.'], ama: ['Ai, é esse mesmo! Que Deus lhe pague.'], serve: ['Esse serve, sim.'], errado: ['Não era bem isso, não.'],
        sangue: ['Virgem Maria, tem sangue nesse!'], medo: ['Eu moro sozinha, menino. Isso assusta.'], tiro: ['Tiro, não. Chega o jornal.'], triste: ['Esse é triste demais.'], idade: ['Isso é filme de gente sem modos.'], legenda: ['Esse tem letrinha embaixo. Eu não enxergo.'], dublado: ['Esse é dublado.'], longo: ['É comprido, eu durmo.'],
        paga: ['Está certo. Eu esqueci mesmo.'], injusto: ['Mas eu rebobinei, meu filho! Olhe a fita.'], perdoa: ['Você é um menino bom.'], lancamento: ['Aquele do viaduto já chegou? Minha irmã só fala nele.'], reserva: ['Eu vim buscar o do viaduto. Está reservado no meu nome.'], traido: ['Mas eu reservei! Dei o meu nome!'], embora: ['Deixe. Vou ver a novela.'], tchau: ['Até segunda. Eu rebobino, viu?'], fiado: ['Esqueci a carteira na outra bolsa. Posso pagar segunda?'], negado: ['Eu compro aqui há dez anos, menino.']
    }),
    helio: pessoa('helio', {
        oi: ['Opa. Boa noite.'], devolve: ['Tá aqui a fita.'], ama: ['Agora sim! Esse é filme.'], serve: ['Vai esse mesmo.'], errado: ['Não foi isso que eu pedi.'],
        sangue: ['Eu falei sem sangue, rapaz.'], medo: ['Susto, não. O coração não é mais aquele.'], tiro: ['Tem tiro nesse. Hoje, não.'], triste: ['Esse aí é de chorar. Dispenso.'], idade: ['Esse não dá para o menino.'], legenda: ['Legenda, não. Vim ver filme, não ler.'], dublado: ['Esse é dublado.'], longo: ['Muito comprido.'],
        paga: ['Tá certo. Regra é regra.'], injusto: ['Eu rebobinei. Pode olhar.'], perdoa: ['Obrigado, chefe. Fico devendo uma.'], lancamento: ['E o do viaduto, tem?'], reserva: ['Vim buscar o do viaduto. Reservei com o seu patrão.'], traido: ['Reserva, na minha época, valia alguma coisa.'], embora: ['Boa noite. Vou ver o jogo.'], tchau: ['Falou. Bom serviço.'], fiado: ['Só tenho nota grande. Anota aí e eu acerto segunda?'], negado: ['Então fica com a fita.']
    }),
    marcelo: pessoa('marcelo', {
        oi: ['E aí, tudo certo?'], devolve: ['Vim devolver essa aqui.'], ama: ['Perfeito. Você salvou a minha noite!'], serve: ['Beleza, levo esse.'], errado: ['Não é bem o que eu queria.'],
        sangue: ['Sangue, não, pelo amor de Deus.'], medo: ['Terror? Ela vai embora no primeiro susto.'], tiro: ['Tiroteio não combina com hoje.'], triste: ['Esse é de chorar! Eu avisei.'], idade: ['Muito pesado.'], legenda: ['Legendado, não.'], dublado: ['Esse é dublado.'], longo: ['Muito longo.'],
        paga: ['É justo, vai. Desculpa aí.'], injusto: ['Olha a fita, cara. Tá rebobinada.'], perdoa: ['Valeu mesmo!'], lancamento: ['Chegou o Meia-Noite no Viaduto?'], reserva: ['Tem uma reserva para o Marcelo. O do viaduto.'], traido: ['Mas eu reservei, cara! Eu liguei aqui!'], embora: ['Deixa. Vou no cinema.'], tchau: ['Valeu! Bom sábado.'], fiado: ['Putz, saí sem dinheiro. Pago segunda, pode ser?'], negado: ['Poxa. Tá bom, então.']
    }),
    beto: pessoa('beto', {
        oi: ['Oi, moço!'], devolve: ['Minha mãe mandou devolver.'], ama: ['É esse! É esse!'], serve: ['Tá bom, esse é legal.'], errado: ['Não é esse, não.'],
        sangue: ['Tem sangue! Eca!'], medo: ['Esse dá medo de verdade.'], tiro: ['Minha mãe não deixa ver tiro.'], triste: ['Esse é de chorar.'], idade: ['Minha mãe não deixa ver esse.'], legenda: ['Eu ainda leio devagar.'], dublado: ['Esse é dublado.'], longo: ['É muito grande.'],
        paga: ['Tá. Era o dinheiro da bala.'], injusto: ['Mas eu que rebobinei, com a caneta!'], perdoa: ['Oba! Obrigado, moço!'], lancamento: ['Tem o do viaduto? É para o meu pai!'], reserva: ['Meu pai reservou o do viaduto.'], traido: ['Mas o meu pai reservou! Ele vai ficar bravo!'], embora: ['Vou brincar na rua, então.'], tchau: ['Tchau, moço!'], fiado: ['Minha mãe disse que paga segunda.'], negado: ['Ela vai ficar brava comigo.']
    }),
    sandra: pessoa('sandra', {
        oi: ['Boa noite.'], devolve: ['Devolução.'], ama: ['Nossa. É exatamente isso.'], serve: ['Pode ser esse.'], errado: ['Não. Presta atenção no que eu falei.'],
        sangue: ['Isso é um açougue. Eu disse sem sangue.'], medo: ['Terror, hoje, não.'], tiro: ['Só tem tiro.'], triste: ['Dramalhão, não.'], idade: ['Não.'], legenda: ['Legendado, não.'], dublado: ['Esse é dublado. Eu pedi legendado.'], longo: ['Longo demais.'],
        paga: ['Tudo bem. Quanto é?'], injusto: ['Está rebobinada. Quer que eu mostre?'], perdoa: ['Gentileza sua.'], lancamento: ['O Meia-Noite no Viaduto. Tem?'], reserva: ['Reserva em nome de Sandra. O do viaduto.'], traido: ['Eu reservei. Vocês sabem o que é uma reserva?'], embora: ['Perdi meu tempo.'], tchau: ['Boa noite.'], fiado: ['Meu cartão não passa aqui, né? Pago segunda.'], negado: ['Ótimo. Tem outra locadora na esquina.']
    }),
    lucia: pessoa('lucia', {
        oi: ['Oi, boa noite!'], devolve: ['Trouxe a fita de volta.'], ama: ['Ai, que lindo! É esse!'], serve: ['Esse está bom, obrigada.'], errado: ['Acho que não é esse, não.'],
        sangue: ['Credo, tem sangue.'], medo: ['Esse assusta, e eu tenho criança em casa.'], tiro: ['Muito violento.'], triste: ['Esse é triste.'], idade: ['Não dá para ver com criança.'], legenda: ['A minha avó não consegue ler.'], dublado: ['Esse é dublado.'], longo: ['É longo demais.'],
        paga: ['Ah, desculpa! Eu pago, claro.'], injusto: ['Moço, eu rebobinei essa. Tenho certeza.'], perdoa: ['Você é um amor!'], lancamento: ['Por acaso sobrou o do viaduto?'], reserva: ['Oi! Vim buscar a minha reserva, o do viaduto.'], traido: ['Mas eu reservei na quinta-feira!'], embora: ['Tudo bem. Fica para outro dia.'], tchau: ['Obrigada, bom trabalho!'], fiado: ['Ai, que vergonha, estou sem a carteira. Pago segunda?'], negado: ['Entendo. Desculpa.']
    }),
    wagner: pessoa('wagner', {
        oi: ['Fala, chefia!'], devolve: ['Toma aí a fita.'], ama: ['É isso aí! Agora vai!'], serve: ['Tá valendo.'], errado: ['Não, não. Isso aí é fraco.'],
        sangue: ['Muito sangue, até para mim.'], medo: ['Terror, não.'], tiro: ['Tem tiro. Eu quero soco.'], triste: ['De chorar? Tá me estranhando?'], idade: ['Não.'], legenda: ['Tem que ler? Tô fora.'], dublado: ['Esse é dublado.'], longo: ['Muito longo.'],
        paga: ['Tá bom, tá bom. Toma.'], injusto: ['Tá maluco? Rebobinei essa aí!'], perdoa: ['Você é parceiro!'], lancamento: ['O do viaduto. Pago o dobro.'], reserva: ['Vim buscar o do viaduto. Tá no nome do Wagner.'], traido: ['Quê? Eu reservei, pô!'], embora: ['Que locadora, hein? Fui.'], tchau: ['Falou, chefia!'], fiado: ['Anota aí que segunda eu acerto.'], negado: ['Mão de vaca!']
    }),
    carol: pessoa('carol', {
        oi: ['Oi, oi!'], devolve: ['Vim devolver essa.'], ama: ['Ai, amei! É esse!'], serve: ['Tá, gostei. Levo.'], errado: ['Hum, não. Outro?'],
        sangue: ['Que nojo!'], medo: ['Eu não durmo se vir isso.'], tiro: ['Só tiro, ai, não.'], triste: ['Não, não, não. Esse eu vou chorar.'], idade: ['Pesado demais.'], legenda: ['Legendado, hoje, não.'], dublado: ['Esse é dublado.'], longo: ['Muito longo.'],
        paga: ['Ops! Foi mal. Eu pago.'], injusto: ['Mas eu rebobinei! Juro!'], perdoa: ['Ai, obrigada!'], lancamento: ['Tem o do viaduto? Todo mundo já viu, menos eu.'], reserva: ['Oi! Reserva da Carol, o do viaduto!'], traido: ['Ah, não! Eu reservei!'], embora: ['Ah, deixa. Vou dormir.'], tchau: ['Tchau! Bom sábado!'], fiado: ['Me empresta até segunda? Juro que eu pago.'], negado: ['Tá bom, vai.']
    }),
    tania: pessoa('tania', {
        oi: ['Boa noite, estou com pressa.'], devolve: ['Devolvendo.'], ama: ['Isso! Era disso que eu precisava.'], serve: ['Serve. Vamos.'], errado: ['Não. Outro, rápido.'],
        sangue: ['Sangue eu já vejo no trabalho.'], medo: ['Susto, não.'], tiro: ['Tiroteio, não.'], triste: ['Triste, não.'], idade: ['Não.'], legenda: ['Legenda, não. Estou cansada.'], dublado: ['Esse é dublado.'], longo: ['Não cabe no meu horário.'],
        paga: ['Certo, sem problema.'], injusto: ['Eu rebobinei. Não tenho tempo para isso.'], perdoa: ['Obrigada. De verdade.'], lancamento: ['O do viaduto está aí?'], reserva: ['Reserva da Tânia. O do viaduto.'], traido: ['Eu reservei e saí do plantão para isso!'], embora: ['Não dá mais tempo. Tchau.'], tchau: ['Obrigada, até mais.'], fiado: ['Saí correndo sem a bolsa. Pago segunda?'], negado: ['Tudo bem. Depois eu volto.']
    }),
    chefe: {
        abre: ['Alô? Escuta: do Meia-Noite no Viaduto só tem uma cópia, e ela está na rua. Quando voltar, segura.'],
        reserva: ['Tem reserva dele para hoje. O nome está no papelzinho do balcão. Reserva é sagrada.'],
        fecha: ['Dez horas. Pode baixar a porta e fazer o caixa.']
    }
};
