/**
 * Catálogo da cidade: cada escultura, praça, museu, prédio e vista da orla com a sua história.
 *
 * Textos escritos para o projeto a partir das fontes listadas em `sources` (Prefeitura de Santos,
 * Turismo Santos, Novo Milênio, Juicy Santos, Wikipédia e jornais locais). `gap` diz o que não foi confirmado.
 * Coordenadas do mapa real (s = metros ao longo da avenida, n = metros para o mar):
 *   at      objeto: [s, n, altura do rótulo em m]
 *   arrive  onde o visitante chega; ele olha para `at`
 *   view    enquadramento da foto e do passeio guiado: [câmera s,y,n], [alvo s,y,n], fov (°)
 * Os oito pontos do roteiro (LANDMARKS) têm o mesmo `id` aqui.
 */
import { LANDMARKS, S0, N0 } from './config.js';

export const CATEGORIES = {
    arte: { label: 'Esculturas', color: '#ff8a5c' },
    memoria: { label: 'Monumentos', color: '#e6b85c' },
    historia: { label: 'História', color: '#d99a7a' },
    museu: { label: 'Museus', color: '#b79cf0' },
    fe: { label: 'Fé', color: '#f3a6c0' },
    lazer: { label: 'Lazer', color: '#5fd0a8' },
    natureza: { label: 'Natureza', color: '#9ccf5f' },
    mar: { label: 'Porto e mar', color: '#62b8ec' }
};

const DATA = [
    {
        id: 'porchat', cat: 'natureza', name: 'Ilha Porchat',
        short: 'Ilha Porchat', year: '', author: '',
        at: [-1450, 1150, 110], arrive: [60, 120], view: [[-420, 30, 500], [-1450, 50, 1150], 30],
        blurb: 'Morro habitado em São Vicente, ligado à praia por uma avenida.',
        story: 'O nome vem da família Porchat, dona do lugar no século 19. A ilha teve casas de veraneio, um cassino e, nos anos 1980 e 1990, discotecas. Hoje é um bairro de moradores. Antes da avenida, o morro virava ilha quando a maré subia. No alto, a 76 metros, fica o monumento de Oscar Niemeyer pelos 500 anos do Descobrimento, inaugurado em 2002, com vista para as praias de Santos e São Vicente.',
        fact: 'Antes de se chamar Porchat, ela foi ilha do Mudo, das Cobras e das Cabras.',
        sources: [['Wikipédia: Ilha Porchat', 'https://pt.wikipedia.org/wiki/Ilha_Porchat']]
    },
    {
        id: 'urubuquecaba', cat: 'natureza', name: 'Ilha Urubuqueçaba',
        short: 'Urubuqueçaba', year: '', author: '',
        at: [344, 615, 34], arrive: [383, 225], view: [[420, 8, 300], [344, 14, 615], 46],
        blurb: 'Ilhota coberta de mata, em frente à divisa de Santos com São Vicente.',
        story: 'O nome vem do tupi e quer dizer pouso dos urubus. Já houve planos de erguer ali um sanatório para tuberculosos, em 1889, e um conjunto de lazer, nos anos 1940, mas nada saiu do papel. Em 1963 a ilha foi comprada pelo empresário Cláudio Doneux. A mata continua de pé e a visita do público não é permitida.',
        fact: 'Na maré baixa a faixa de areia quase liga a ilha à praia. O pintor Benedito Calixto retratou a paisagem.',
        sources: [['Novo Milênio: Urubuqueçaba', 'https://www.novomilenio.inf.br/santos/h0192.htm'], ['Novo Milênio: Urubuqueçaba (4)', 'https://www.novomilenio.inf.br/santos/h0192d.htm'], ['Wikipédia: Ilha Urubuqueçaba', 'https://pt.wikipedia.org/wiki/Ilha_Urubuque%C3%A7aba']]
    },
    {
        id: 'skatepark', cat: 'lazer', name: 'Santos Skatepark Chorão',
        short: 'Skatepark Chorão', year: '2023', author: '',
        at: [596, 341, 8], arrive: [616, 352], view: [[615.5, 11, 378], [596, 1.5, 341], 56],
        blurb: 'Pista de skate do Novo Quebra-Mar, batizada em memória do cantor Chorão.',
        story: 'A pista foi inaugurada em 10 de dezembro de 2023, na final do Campeonato Brasileiro de Street. São 2.400 m², o dobro do espaço anterior: 1.220 m² de street, com escadas, corrimãos e caixotes, e 650 m² de park, o bowl de paredes curvas com um vulcão no meio. O nome homenageia Chorão, vocalista da banda Charlie Brown Jr., formada em Santos, que morreu em 2013.',
        fact: 'A obra custou cerca de R$ 4 milhões.',
        sources: [['Prefeitura: skatepark é inaugurada', 'https://www.santos.sp.gov.br/?q=noticia/santos-skatepark-chorao-e-inaugurada-no-novo-quebra-mar'], ['Prefeitura: inauguração', 'https://www.santos.sp.gov.br/?q=noticia/santos-skatepark-chorao-e-inaugurada-no-novo-quebra-mar']]
    },
    {
        id: 'tomie', cat: 'arte', name: 'Escultura de Tomie Ohtake',
        short: 'Tomie Ohtake', year: '2008', author: 'Tomie Ohtake',
        at: [618, 438, 19], arrive: [596, 428], view: [[596, 6, 424], [616.5, 9, 439.5], 66],
        blurb: 'Onda de aço vermelho com 15 metros, feita para os 100 anos da imigração japonesa.',
        story: 'A escultura foi inaugurada em 21 de junho de 2008, no centenário da chegada dos primeiros imigrantes japoneses ao Porto de Santos. A autora, Tomie Ohtake, nasceu em Quioto, no Japão, e fez carreira no Brasil. A peça de aço vermelho tem 15 metros de altura e fica na ponta do parque, cercada pelo mar. Em janeiro de 2026 ela foi repintada e ganhou um espelho d\'água de 67 m² com fundo branco, que reflete a escultura e evita que subam nela.',
        fact: 'A obra não tem título: a artista dizia que nenhum trabalho seu tinha nome. Embaixo dela, o som do mar parece mais forte.',
        sources: [['Juicy Santos: o monumento do emissário', 'https://www.juicysantos.com.br/diversao/o-que-fazer-em-santos/tomie-ohtake-e-o-monumento-do-emissario-submarino/'], ['Juicy Santos: a escultura que amplifica o mar', 'https://www.juicysantos.com.br/diversao/o-que-fazer-em-santos/tomie-ohtake-no-emissario-a-escultura-que-amplifica-o-mar/'], ['Prefeitura: mais de 100 monumentos', 'https://www.santos.sp.gov.br/?q=noticia/mais-de-100-monumentos-contam-a-historia-de-santos'], ['Turismo Santos: revitalização de 2026', 'https://turismosantos.com.br/en/node/21418']]
    },
    {
        id: 'emissario', cat: 'lazer', name: 'Parque Municipal Roberto Mário Santini (Novo Quebra-Mar)',
        short: 'Novo Quebra-Mar', year: '2009', author: 'Ruy Ohtake',
        at: [632, 232, 9], arrive: [623, 76], view: [[560, 46, 150], [620, 2, 300], 58],
        blurb: 'Parque sobre o mar, construído na plataforma do emissário de esgoto da cidade.',
        story: 'O emissário submarino foi inaugurado em 21 de julho de 1978, com a presença do presidente Ernesto Geisel, para levar o esgoto de Santos e São Vicente para longe da praia. A plataforma da obra passou cerca de 30 anos sem uso definido. Em 26 de janeiro de 2009 ela virou parque, com projeto de Ruy Ohtake e o nome de Roberto Mário Santini, que dirigiu o jornal A Tribuna.',
        fact: 'A tubulação que leva o esgoto para o alto-mar tem cerca de 4,5 quilômetros.',
        sources: [['Novo Milênio: Geisel inaugura emissário', 'https://www.novomilenio.inf.br/santos/h0282.htm'], ['Novo Milênio: o parque municipal', 'https://www.novomilenio.inf.br/santos/h0282i.htm'], ['Turismo Santos: parque', 'https://www.turismosantos.com.br/pt-br/content/parque-municipal-roberto-m%C3%A1rio-santini']]
    },
    {
        id: 'museuSurfe', cat: 'museu', name: 'Museu do Surfe',
        short: 'Museu do Surfe', year: '2009', author: 'Ruy Ohtake',
        at: [634, 271, 8], arrive: [619, 262], view: [[612, 4.6, 262], [633, 5, 271.5], 58],
        blurb: 'Acervo de pranchas e histórias do surfe, dentro do Novo Quebra-Mar.',
        story: 'O museu nasceu em 2009 e a ferrugem obrigou a derrubar o primeiro prédio. O atual, também desenhado por Ruy Ohtake, abriu em 24 de janeiro de 2020 no mesmo lugar: 450 m² de vidro e metal, com um tubo amarelo que ondula em volta da fachada. O acervo começou como exposição itinerante em 2002, por iniciativa do surfista Diniz Iozzi, o Pardal, e reúne pranchas de campeões como Gabriel Medina, Ítalo Ferreira e Kelly Slater. O site oficial de turismo informava que o espaço estava fechado; confirme antes de ir.',
        fact: 'Uma das histórias contadas ali é a de Thomas Rittscher, que surfou no Gonzaga nos anos 1930 com uma prancha copiada de uma revista americana.',
        sources: [['Turismo Santos: Museu do Surfe', 'https://www.turismosantos.com.br/pt-br/content/museu-do-surfe'], ['Novo Milênio: história do surfe em Santos', 'https://www.novomilenio.inf.br/santos/h0280g.htm'], ['Prefeitura: entrega do novo museu', 'https://www.santos.sp.gov.br/?q=noticia/entrega-do-novo-museu-do-surfe-em-santos-reune-centenas-de-amantes-das-ondas']]
    },
    {
        id: 'espacoKids', cat: 'lazer', name: 'Espaço Kids e Parque das Águas',
        short: 'Espaço Kids', year: '2023', author: '',
        at: [650.5, 180, 7], arrive: [643, 178], view: [[640.4, 4.4, 182], [651, 3.6, 177], 66],
        blurb: 'Playground com os prédios tortos, o farol e o navio de Santos em versão de brinquedo.',
        story: 'Aberto em 26 de janeiro de 2023, no aniversário da cidade, o espaço transforma símbolos de Santos em brinquedo: a fita amarela desenha os morros, os prédios tortos, o navio e o farol. Ao lado ficam as árvores com cordas, o morro de escalada e os balanços inclusivos. No parque das águas, dezenas de jatos saem do chão em coreografia, e uma moldura amarela com o nome da cidade chuvisca em quem posa para a foto.',
        fact: 'A moldura foi pensada para parecer que as pessoas estão saindo de dentro de um quadro.',
        sources: [['Prefeitura: Espaço Kids é inaugurado', 'https://www.santos.sp.gov.br/?q=noticia/espaco-kids-e-inaugurado-no-novo-quebra-mar-em-santos']]
    },
    {
        id: 'japoneses', cat: 'memoria', name: 'Monumento aos Imigrantes Japoneses',
        short: 'Imigrantes Japoneses', year: '1998', author: 'Cláudia Fernandes',
        at: [660, 81, 8.2], arrive: [660, 92], view: [[652, 4.1, 88.5], [660, 4.8, 81], 40],
        blurb: 'Família japonesa com roupas do começo do século 20, diante do mar por onde chegou.',
        story: 'A escultura marcou os 90 anos da imigração japonesa e foi inaugurada em 21 de junho de 1998 na praia do Boqueirão. Mostra uma família vestida como os passageiros do navio Kasato Maru, que saiu de Kobe em 28 de abril de 1908 e chegou a Santos em 18 de junho. Em outubro de 2009 foi transferida para o parque do emissário.',
        fact: 'A imagem quase foi parar em uma moeda japonesa do centenário, mas uma dúvida sobre direitos autorais impediu.',
        sources: [['Novo Milênio: monumento 057', 'https://www.novomilenio.inf.br/santos/h0360m057.htm'], ['Juicy Santos: 7 monumentos', 'https://www.juicysantos.com.br/diversao/o-que-fazer-em-santos/7-monumentos-de-santos-e-suas-historias/']]
    },
    {
        id: 'saturnino', cat: 'memoria', name: 'Monumento a Saturnino de Brito',
        short: 'Saturnino de Brito', year: '1969', author: 'Caetano Fraccaroli',
        at: [949, 28, 8], arrive: [949, 38], view: [[942, 4.3, 37], [949, 5, 28], 48],
        blurb: 'Estátua do engenheiro que projetou os canais e o sistema de esgoto de Santos.',
        story: 'Francisco Saturnino Rodrigues de Brito (1864 a 1929) assumiu em 1905 a comissão estadual encarregada de sanear Santos, cidade então castigada pela febre amarela. Projetou os canais, a rede de esgoto e a Ponte Pênsil de São Vicente. A estátua de Caetano Fraccaroli foi inaugurada em abril de 1969; um livro cita 1964, data corrigida depois com um jornal da época.',
        fact: 'A Ponte Pênsil, de 1914, foi pensada para sustentar o cano que levava o esgoto até o Itaipu.',
        sources: [['Novo Milênio: monumento 055', 'https://www.novomilenio.inf.br/santos/h0360m055.htm'], ['Prefeitura: o legado de Saturnino', 'https://www.santos.sp.gov.br/?q=noticia/saturnino-de-brito-um-legado-para-santos-muito-alem-dos-canais']]
    },
    {
        id: 'descobrimento', cat: 'memoria', name: 'Homenagem ao Descobrimento da América',
        short: 'Descobrimento da América', year: '1992', author: 'Luís Garcia Jorge (atribuição divergente)',
        at: [1396, 41, 10.3], arrive: [1396, 30], view: [[1404, 4.2, 52], [1396, 5.4, 41], 52],
        blurb: 'Colombo, um globo e duas velas, presente da colônia espanhola nos 500 anos da viagem.',
        story: 'O conjunto foi inaugurado em 11 de outubro de 1992, véspera dos 500 anos da chegada de Cristóvão Colombo à América, e foi doado pela colônia espanhola da cidade. Tem cerca de 10 metros de altura, com um mastro em forma de cruz. A autoria diverge: um livro de 1996 cita Alfonso Comesaña Hermida e Luís Garcia Jorge; em 2011 a Secretaria de Cultura citou só o segundo.',
        fact: '',
        sources: [['Novo Milênio: monumento 005', 'https://www.novomilenio.inf.br/santos/h0360m005.htm']]
    },
    {
        id: 'surfista', cat: 'arte', name: 'Monumento ao Surfista',
        short: 'Surfista', year: '2001', author: 'Daniel Leandro Gonzalez',
        at: [1465, 40, 9], arrive: [1465, 28], view: [[1456, 4.2, 27], [1465, 5.6, 40], 52],
        blurb: 'Surfista de 2,30 metros sobre uma fonte, em frente à escola pública de surfe.',
        story: 'A escultura foi inaugurada em 22 de dezembro de 2001, em frente ao Posto 2 e à Escola Radical de Surf. Daniel Leandro Gonzalez moldou em fibra de vidro colorida um surfista de 2,30 metros, instalado no centro de uma fonte de 14 metros de diâmetro, com jatos que lembram ondas. Em 2022 a Prefeitura anunciou o restauro da peça.',
        fact: 'No mesmo dia foi inaugurado, a poucos passos, o monumento ao surfista Osmar Gonçalves, do mesmo autor.',
        sources: [['Prefeitura: restauro do monumento', 'https://www.santos.sp.gov.br/?q=noticia/monumento-ao-surfista-em-santos-passara-por-restauro'], ['Prefeitura: área homenageará surfistas', 'https://www.santos.sp.gov.br/?q=noticia/area-de-lazer-homenageara-os-surfistas'], ['Novo Milênio: monumento 053', 'https://www.novomilenio.inf.br/santos/h0360m053.htm']]
    },
    {
        id: 'pioneiro', cat: 'memoria', name: 'Monumento a Osmar Gonçalves, pioneiro do surfe',
        short: 'Pioneiro do Surfe', year: '2001', author: 'Daniel Leandro Gonzalez',
        at: [1490, 46, 10], arrive: [1490, 34], view: [[1496, 4.2, 38], [1490, 5.8, 46], 50],
        blurb: 'Surfista de 5,60 metros segura a prancha, em memória de um pioneiro do esporte.',
        story: 'Osmar Gonçalves e os amigos Juá Haffers e Silvio Manzoni construíram uma prancha de madeira e surfaram no Gonzaga por volta de 1938. Por isso ele foi homenageado, em 22 de dezembro de 2001, como primeiro surfista do Brasil. Pesquisas posteriores apontam que Thomas Rittscher já surfava em Santos alguns anos antes, a partir de 1934.',
        fact: 'Em 2013 a estátua precisou sair para conserto: tinha rachaduras e formigas morando dentro.',
        sources: [['Prefeitura: estátua passa por manutenção', 'https://www.santos.sp.gov.br/?q=noticia/estatua-do-surfista-osmar-goncalves-passa-por-manutencao'], ['Novo Milênio: história do surfe', 'https://www.novomilenio.inf.br/santos/h0280g.htm'], ['Turismo Santos: Museu do Surfe', 'https://www.turismosantos.com.br/pt-br/content/museu-do-surfe']]
    },
    {
        id: 'martinsFontes', cat: 'memoria', name: 'Monumento a Martins Fontes',
        short: 'Martins Fontes', year: '1941', author: '',
        at: [1691, 21, 7], arrive: [1691, 31], view: [[1686, 4.1, 29], [1691, 4.4, 21], 44],
        blurb: 'Busto do médico e poeta santista, perto da casa onde ele morava.',
        story: 'José Martins Fontes (1884 a 1937) nasceu em Santos, trabalhou com Oswaldo Cruz no combate a epidemias e atendeu doentes na gripe de 1918. Também escreveu poesia. Depois da morte, amigos organizaram a homenagem, inaugurada em 20 de junho de 1941 no jardim do José Menino, em frente ao endereço onde ele viveu.',
        fact: 'Segundo a Prefeitura, um morador aposentado costuma fazer orações diante do busto.',
        gap: 'Nome do escultor não encontrado.',
        sources: [['Novo Milênio: monumento 054', 'https://www.novomilenio.inf.br/santos/h0360m054.htm'], ['Novo Milênio: lista de monumentos', 'https://www.novomilenio.inf.br/santos/h0360c.htm'], ['Wikipédia: Martins Fontes', 'https://pt.wikipedia.org/wiki/Martins_Fontes']]
    },
    {
        id: 'canais', cat: 'historia', name: 'Canais de Santos',
        short: 'Canais', year: '1907', author: 'Saturnino de Brito',
        at: [1798, 46, 6], arrive: [1788, 47], view: [[1798, 8.4, 58], [1798, 1.6, 18], 58],
        blurb: 'Canais a céu aberto que drenaram o terreno alagado e ajudaram a vencer epidemias.',
        story: 'No fim do século 19, a febre amarela matou milhares de pessoas em Santos. Saturnino de Brito separou a água da chuva do esgoto e projetou nove canais para secar a planície até o mar. O primeiro trecho, com cerca de 2 quilômetros, foi entregue em 27 de agosto de 1907. O Canal 5 veio em 1927 e o 7, já fora do plano original, em 1968.',
        fact: 'Na festa de 1907, barcos iluminados passearam pelo canal com uma banda a bordo.',
        sources: [['Prefeitura: o legado de Saturnino', 'https://www.santos.sp.gov.br/?q=noticia/saturnino-de-brito-um-legado-para-santos-muito-alem-dos-canais'], ['Novo Milênio: guerra pelos canais', 'https://www.novomilenio.inf.br/santos/h0076a.htm'], ['Novo Milênio: paisagem canalizada', 'https://www.novomilenio.inf.br/santos/h0076b.htm']]
    },
    {
        id: 'jardins', cat: 'natureza', name: 'Jardins da orla de Santos',
        short: 'Jardins da orla', year: 'déc. 1930', author: '',
        at: [2010, 30, 8], arrive: [2010, 41], view: [[1955, 24, 72], [2045, 2, 24], 55],
        blurb: 'O maior jardim de praia do mundo, com mais de 5 quilômetros.',
        story: 'Saturnino de Brito já imaginava um jardim na praia em 1914, e a campanha de Vicente de Carvalho, em 1921, evitou a venda dos terrenos. O plantio começou nos anos 1930, com o prefeito Aristides Bastos Machado, e seguiu até os anos 1960. Em 2002 o Guinness reconheceu o recorde: 5.335 metros de extensão. O tombamento estadual foi aprovado em 2010.',
        fact: 'Muitas flores ficam em vasos enterrados, o que facilita a troca quando murcham.',
        sources: [['Novo Milênio: jardins da praia', 'https://www.novomilenio.inf.br/santos/h0099a.htm'], ['Turismo Santos: Jardim da Orla', 'https://www.turismosantos.com.br/pt-br/content/jardim-da-orla'], ['Prefeitura: jardim vira patrimônio', 'https://www.santos.sp.gov.br/?q=content/jardim-da-orla-torna-se-patrimonio-historico']]
    },
    {
        id: 'onca', cat: 'arte', name: 'Onça da praia',
        short: 'Onça da praia', year: 'c. 1940', author: 'Alunos do Instituto Escolástica Rosa',
        at: [2088, 31, 6], arrive: [2088, 41], view: [[2083, 4, 38], [2088, 3.7, 31], 44],
        blurb: 'Escultura branca que muita gente chama de leoa, mas é uma onça.',
        story: 'A peça foi feita por alunos da oficina do Instituto Dona Escolástica Rosa, escola de ofícios que funcionava na praia da Aparecida. O nome de quem a modelou não ficou registrado. Por fazer dupla com o leão, ela passou décadas sendo chamada de leoa. Em 2008, um veterinário examinou a escultura e concluiu que se trata de um jaguar, a onça brasileira.',
        fact: 'A pista que resolveu a dúvida foi a cauda, com 1,20 metro.',
        gap: 'Autor individual não registrado. Data incerta: a fonte fala em década de 1940, mas cita um álbum de 1935 em que a peça já aparece.',
        sources: [['Novo Milênio: monumento 052', 'https://www.novomilenio.inf.br/santos/h0360m052.htm']]
    },
    {
        id: 'leao', cat: 'arte', name: 'Leão da praia',
        short: 'Leão da praia', year: '1940', author: 'Sigismundo Fernandes',
        at: [2194, 27, 6], arrive: [2194, 37], view: [[2189, 4, 34], [2194, 3.8, 27], 44],
        blurb: 'Leão de concreto pintado de branco, parada de fotos de várias gerações.',
        story: 'O leão foi encomendado pela Prefeitura ao escultor espanhol Sigismundo Fernandes, que trabalhava para a empresa Labor. Feito em concreto e pintado de branco, foi entregue em 10 de outubro de 1940, quando os jardins da orla ainda estavam ganhando forma. A poucos metros fica a onça, feita por outras mãos, em uma escola de ofícios da cidade.',
        fact: 'O chão em volta dele usa os mesmos bloquinhos de pedra que o calçadão dos jardins tinha no começo.',
        sources: [['Novo Milênio: monumento 052', 'https://www.novomilenio.inf.br/santos/h0360m052.htm']]
    },
    {
        id: 'bonde', cat: 'historia', name: 'Bonde do Gonzaga (Posto de Informações Turísticas)',
        short: 'Bonde do Gonzaga', year: 'déc. 1950', author: '',
        at: [2412, 28.6, 7], arrive: [2400, 30], view: [[2420, 5.4, 18], [2411.5, 4.2, 28.6], 54],
        blurb: 'Bonde fechado, do tipo camarão, que hoje atende turistas na praça.',
        story: 'Os bondes de passageiros pararam em Santos em 1971. Este, fabricado pela companhia municipal entre 1950 e 1960, voltou aos trilhos em junho de 1984 em uma linha turística entre a Igreja do Embaré e o Canal 5, que durou cerca de dois anos. Depois virou posto de informações. Em 2017 recuperou as cores daquela época.',
        fact: 'Um bonde da década de 1920, doado pela cidade do Porto, em Portugal, está em restauro para ocupar o lugar dele em 2027.',
        gap: 'O fim da linha turística aparece como outubro de 1986 em uma fonte e fevereiro de 1987 em outra.',
        sources: [['Prefeitura: bonde ganha revitalização', 'https://www.santos.sp.gov.br/?q=noticia/bonde-do-posto-turistico-do-gonzaga-ganha-revitalizacao'], ['Prefeitura: 150 anos do bonde', 'https://www.santos.sp.gov.br/?q=noticia/historia-do-bonde-em-santos-completa-150-anos'], ['Prefeitura: bonde português em restauro', 'https://www.santos.sp.gov.br/?q=noticia/bonde-historico-portugues-e-restaurado-para-abrigar-posto-turistico-de-santos']]
    },
    {
        id: 'fonte9', cat: 'historia', name: 'Fonte 9 de Julho',
        short: 'Fonte 9 de Julho', year: '1936', author: '',
        at: [2424, 30, 9], arrive: [2424, 46], view: [[2438, 5.4, 26], [2424, 4.4, 30.5], 60],
        blurb: 'Fonte luminosa do Gonzaga que lembra a Revolução de 1932.',
        story: 'A fonte foi inaugurada em 9 de julho de 1936, quatro anos depois do começo da Revolução Constitucionalista, que deu nome a ela. Os anjos e peixes esculpidos cercam jatos que podem chegar a 12 metros. Uma reforma mais recente trocou o equipamento, e agora a água faz coreografias com luzes coloridas.',
        fact: 'A tecnologia nova é do mesmo tipo usado na fonte dos Jogos Olímpicos do Rio e permite até 100 coreografias.',
        sources: [['Novo Milênio: fotos do Gonzaga', 'https://www.novomilenio.inf.br/santos/fotos138.htm'], ['Juicy Santos: 5 curiosidades da praça', 'https://www.juicysantos.com.br/diversao/o-que-fazer-em-santos/5-curiosidades-sobre-a-praca-das-bandeiras/']]
    },
    {
        id: 'bandeiras', cat: 'historia', name: 'Praça das Bandeiras',
        short: 'Praça das Bandeiras', year: '1936', author: '',
        at: [2425, 16, 13], arrive: [2425, 46], view: [[2403, 8, 58], [2425, 6, 20], 56],
        blurb: 'Praça no encontro da Avenida Ana Costa com a praia, com as bandeiras dos estados.',
        story: 'A praça existe desde 1936 e foi criada para lembrar a participação de Santos na Revolução Constitucionalista de 1932, quando paulistas pegaram em armas para exigir uma Constituição. As bandeiras de todos os estados ficam hasteadas o ano todo. No mesmo espaço estão a Fonte 9 de Julho e o bonde que atende turistas.',
        fact: 'Em 2016, a praça ficou lotada de jogadores de Pokémon GO, alguns vindos de São Paulo.',
        sources: [['Juicy Santos: 5 curiosidades da praça', 'https://www.juicysantos.com.br/diversao/o-que-fazer-em-santos/5-curiosidades-sobre-a-praca-das-bandeiras/']]
    },
    {
        id: 'parqueBalneario', cat: 'historia', name: 'Parque Balneário Hotel',
        short: 'Parque Balneário', year: '1914', author: '',
        at: [2446, -62, 45], arrive: [2446, 14], view: [[2392, 16, 6], [2448, 20, -66], 60],
        blurb: 'Hotel do Gonzaga que ocupa o lugar do antigo hotel e cassino de luxo.',
        story: 'O primeiro hotel, modesto, surgiu em 1908. Reconstruído a partir de 1912 e assumido pela família Fracarolli em 1914, virou um palácio com cassino, que recebeu Getúlio Vargas, JK e o rei Alberto, da Bélgica. O Santos Futebol Clube comprou o imóvel em 1966. Em 1972 ele passou a um grupo de empresários, depois foi demolido e deu lugar ao conjunto atual.',
        fact: 'O antigo prédio foi crescendo aos poucos: ganhou novas alas em 1922 e 1926 e uma torre em 1928.',
        gap: 'Ano exato da demolição não confirmado.',
        sources: [['Novo Milênio: Parque Balneário (9)', 'https://www.novomilenio.inf.br/santos/h0183i.htm'], ['Novo Milênio: Parque Balneário', 'https://www.novomilenio.inf.br/santos/h0183.htm']]
    },
    {
        id: 'concha', cat: 'lazer', name: 'Concha Acústica Vicente de Carvalho',
        short: 'Concha Acústica', year: '1981', author: 'Carlos Prates',
        at: [2822, 49, 9], arrive: [2826, 30], view: [[2803, 6.4, 36], [2822, 4.6, 50], 50],
        blurb: 'Palco ao ar livre junto ao Canal 3, com lugar para 300 pessoas.',
        story: 'A concha foi inaugurada em junho de 1981, com projeto do arquiteto Carlos Prates. O palco tem 9 metros por 4,5 metros e ficou voltado para a avenida. O som batia nos prédios e voltava, os moradores reclamaram e os shows diminuíram. Em 1997 o espaço passou por reforma.',
        fact: '',
        gap: 'As fontes divergem no dia da inauguração: 16 ou 21 de junho de 1981.',
        sources: [['Novo Milênio: concha acústica', 'https://www.novomilenio.inf.br/santos/h0241.htm'], ['Novo Milênio: concha acústica (2)', 'https://www.novomilenio.inf.br/santos/h0241b.htm']]
    },
    {
        id: 'predios', cat: 'historia', name: 'Prédios tortos de Santos',
        short: 'Prédios tortos', year: 'déc. 1950 e 1960', author: '',
        at: [2940, -45, 45], arrive: [2940, 20], view: [[2860, 30, 60], [2980, 18, -45], 52],
        blurb: 'Edifícios inclinados pelo solo mole que existe embaixo da areia.',
        story: 'Nos anos 1950 e 1960, os prédios da orla foram erguidos com fundações rasas, apoiadas na areia. Embaixo dela há uma camada de argila mole, que cedeu de forma desigual com o peso. Um levantamento recente conta 319 edifícios com alguma inclinação, 65 deles mais acentuados. A Prefeitura afirma que são monitorados e seguros.',
        fact: 'Só um foi totalmente endireitado: o Núncio Malzoni, ao lado da Pinacoteca, com macacos hidráulicos e estacas de até 56 metros.',
        sources: [['Juicy Santos: quanto custa endireitar', 'https://www.juicysantos.com.br/noticias-da-regiao/quanto-vai-custar-endireitar-os-predios-tortos-de-santos/'], ['Prefeitura: histórias e curiosidades', 'https://www.santos.sp.gov.br/?q=noticia/477-anos-de-santos-conheca-historias-e-curiosidades-de-todas-as-regioes-da-aniversariante'], ['Juicy Santos: prédios que são atração', 'https://www.juicysantos.com.br/noticias-da-regiao/predios-tortos-predios-que-sao-atracao-em-santos/']]
    },
    {
        id: 'calcadao', cat: 'historia', name: 'Calçadão da orla',
        short: 'Calçadão', year: '', author: '',
        at: [3020, 55, 6], arrive: [3014, 54], view: [[3014, 5.2, 54], [3044, 2.4, 55.5], 60],
        blurb: 'Calçada de pedra portuguesa que acompanha a praia de ponta a ponta.',
        story: 'O piso é feito de pedrinhas encaixadas à mão, técnica conhecida como mosaico português. Em Santos, ele se espalhou pelos jardins da praia na gestão do prefeito Antônio Feliciano. O desenho muda ao longo do caminho: há ondas e, em outros trechos, quadrados com círculos em vermelho e branco. Em 1973 a Prefeitura ainda assentava pedras no José Menino. Os passeios entraram no tombamento estadual dos jardins, aprovado em 2010.',
        fact: 'Uma versão conta que as ondas surgiram em Manaus, para imitar o encontro das águas dos rios Negro e Amazonas.',
        gap: 'Não encontramos o ano exato nem o autor dos desenhos em Santos.',
        sources: [['Novo Milênio: pelas calçadas da cidade', 'https://www.novomilenio.inf.br/santos/h0264a.htm'], ['Novo Milênio: jardins da praia', 'https://www.novomilenio.inf.br/santos/h0099a.htm'], ['Prefeitura: jardim vira patrimônio', 'https://www.santos.sp.gov.br/?q=content/jardim-da-orla-torna-se-patrimonio-historico']]
    },
    {
        id: 'poetaDoMar', cat: 'memoria', name: 'Monumento a Vicente de Carvalho, o Poeta do Mar',
        short: 'Poeta do Mar', year: '1946', author: 'Caetano Fraccaroli',
        at: [3073, 28, 9], arrive: [3073, 39], view: [[3066, 4.2, 38], [3073, 5.2, 28], 50],
        blurb: 'Homenagem ao poeta que ajudou a impedir a venda das praias de Santos.',
        story: 'Vicente de Carvalho nasceu em Santos em 1866. Em 1921, quando havia risco de os terrenos da praia serem vendidos, ele escreveu ao presidente Epitácio Pessoa e defendeu que a orla ficasse para todos. O monumento de Caetano Fraccaroli, em granito, concreto e bronze, foi inaugurado em 21 de julho de 1946, no Boqueirão.',
        fact: 'No começo o poeta olhava para o mar. Depois a estátua foi reposicionada de costas para ele, o que gerou reclamações.',
        sources: [['Novo Milênio: fotos do Boqueirão', 'https://www.novomilenio.inf.br/santos/fotos136.htm'], ['Novo Milênio: monumento 050', 'https://www.novomilenio.inf.br/santos/h0360m050.htm']]
    },
    {
        id: 'relogioDoSol', cat: 'historia', name: 'Relógio de Sol',
        short: 'Relógio de Sol', year: 'déc. 1940', author: 'Dalberto de Moura Ribeiro',
        at: [3115, 28, 6], arrive: [3115, 37], view: [[3110, 4.4, 35], [3115, 3.6, 28], 46],
        blurb: 'Relógio que marca as horas pela sombra, das 6 às 18 horas.',
        story: 'O relógio foi construído entre 1941 e 1945, na gestão do prefeito Antônio Gomide Ribeiro dos Santos. Dalberto de Moura Ribeiro fez o projeto e Valdomiro Loebb cuidou dos ajustes. Uma haste inclinada, chamada gnômon, projeta a sombra sobre os números, e a leitura só funciona com sol, entre 6 da manhã e 6 da tarde.',
        fact: 'A longitude gravada na peça foi medida a partir do Rio de Janeiro, e não de Greenwich.',
        sources: [['Novo Milênio: relógio de sol', 'https://www.novomilenio.inf.br/santos/h0126.htm'], ['Novo Milênio: monumento 051', 'https://www.novomilenio.inf.br/santos/h0360m051.htm'], ['Juicy Santos: relógio de sol na orla', 'https://www.juicysantos.com.br/diversao/o-que-fazer-em-santos/um-relogio-de-sol-na-orla-de-santos/']]
    },
    {
        id: 'rotary', cat: 'memoria', name: 'Marco do Rotary Club Santos-Praia',
        short: 'Marco do Rotary', year: '1995', author: '',
        at: [3284, 34, 9.6], arrive: [3284, 43], view: [[3279, 4.1, 41], [3284, 3.9, 34], 44],
        blurb: 'Marco do clube de serviços que atua em causas sociais, no Boqueirão.',
        story: 'O marco do Rotary Club Santos-Praia foi instalado no jardim do Boqueirão, perto da pérgula, em 9 de fevereiro de 1995. O Rotary é uma associação internacional de voluntários que financia projetos sociais e de saúde. Santos tem mais de um clube, e por isso há outros marcos parecidos pela cidade, como o da Ponta da Praia.',
        fact: 'Um santista, Paulo Viriato Corrêa da Costa, presidiu o Rotary no mundo todo entre 1990 e 1991.',
        gap: 'Autor não encontrado. Há outro marco do Rotary na Ponta da Praia.',
        sources: [['Novo Milênio: monumento 058', 'https://www.novomilenio.inf.br/santos/h0360m058.htm'], ['Novo Milênio: monumento 059', 'https://www.novomilenio.inf.br/santos/h0360m059.htm'], ['Novo Milênio: monumento 100', 'https://www.novomilenio.inf.br/santos/h0360m100.htm']]
    },
    {
        id: 'pinacoteca', cat: 'museu', name: 'Pinacoteca Benedicto Calixto',
        short: 'Pinacoteca', year: '1900', author: '',
        at: [3600, -39, 15], arrive: [3600, 5], view: [[3606, 6.6, -10], [3600, 8, -40], 66],
        blurb: 'Casarão branco dos tempos do café, hoje museu com obras de Benedicto Calixto.',
        story: 'O casarão foi erguido em 1900 pelo alemão Anton Carl Dick e depois comprado por Francisco da Costa Pires, ligado ao café, que o reformou em 1921 no estilo art nouveau. Mais tarde foi asilo, pensionato e cortiço. Declarado de utilidade pública em 1979, passou por restauro entre 1986 e 1992 e abriu como pinacoteca. Guarda dezenas de obras de Calixto.',
        fact: 'É o último casarão da orla que sobrou do tempo dos barões do café.',
        sources: [['Wikipédia: Pinacoteca Benedicto Calixto', 'https://pt.wikipedia.org/wiki/Pinacoteca_Benedicto_Calixto'], ['Turismo Santos: Pinacoteca', 'https://www.turismosantos.com.br/pt-br/content/pinacoteca-benedicto-calixto']]
    },
    {
        id: 'macon', cat: 'memoria', name: 'Monumento ao Maçom',
        short: 'Maçom', year: '1992', author: '',
        at: [3624, 24, 6], arrive: [3624, 34], view: [[3619, 4.1, 31], [3624, 4, 24], 44],
        blurb: 'Marco da maçonaria no jardim, em frente à Pinacoteca.',
        story: 'O monumento fica na Praça do Maçom, trecho do jardim da praia em frente à Pinacoteca, e foi entregue em março de 1992, na gestão da prefeita Telma de Souza. As fontes não concordam sobre o dia: uma lista de monumentos indica 2 de março e a placa no local indica 6 de março. A maçonaria é uma associação de caráter filosófico e filantrópico.',
        fact: '',
        gap: 'Autor não encontrado.',
        sources: [['Novo Milênio: monumento 062', 'https://www.novomilenio.inf.br/santos/h0360m062.htm'], ['Novo Milênio: lista de monumentos', 'https://www.novomilenio.inf.br/santos/h0360c.htm']]
    },
    {
        id: 'molay', cat: 'memoria', name: 'Praça DeMolay',
        short: 'Praça DeMolay', year: '1999', author: '',
        at: [3658, 26, 6.5], arrive: [3658, 36], view: [[3653, 4.1, 33], [3658, 4, 26], 44],
        blurb: 'Marco da Ordem DeMolay, grupo de jovens ligado à maçonaria.',
        story: 'A praça foi inaugurada em 17 de dezembro de 1999, no jardim da praia do Embaré, por iniciativa do capítulo santista da Ordem DeMolay. A ordem reúne rapazes e é apoiada pela maçonaria, o que explica a vizinhança com o monumento ao maçom, inaugurado sete anos antes a poucos metros dali.',
        fact: '',
        gap: 'Autor do marco não encontrado.',
        sources: [['Novo Milênio: monumento 063', 'https://www.novomilenio.inf.br/santos/h0360m063.htm'], ['Novo Milênio: monumento 062', 'https://www.novomilenio.inf.br/santos/h0360m062.htm']]
    },
    {
        id: 'quiosques', cat: 'lazer', name: 'Quiosques da orla',
        short: 'Quiosques', year: '2012', author: '',
        at: [3712, 39, 8], arrive: [3712, 28], view: [[3694, 5.4, 26], [3716, 4, 40], 58],
        blurb: 'Lanches, porções e água de coco à beira do jardim, de canal a canal.',
        story: 'Até o começo dos anos 2010, a praia tinha 99 quiosques pequenos, de uns 5 m² cada. Um plano da Prefeitura de 2011 previu trocar todos por 60 unidades maiores, de 12 m², montadas em duplas. As primeiras foram entregues junto ao Canal 2, em 31 de outubro de 2012, e o modelo seguiu pelos outros trechos da orla.',
        fact: 'Cada conjunto ganhou também quiosques menores, só para a venda de coco.',
        sources: [['Novo Milênio: jardins da praia (4)', 'https://www.novomilenio.inf.br/santos/h0099d.htm'], ['Prefeitura: novos quiosques no Canal 2', 'https://www.santos.sp.gov.br/?q=content/clientes-e-comerciantes-aprovam-novos-quiosques-junto-ao-canal-2'], ['Prefeitura: rota gastronômica na orla', 'https://www.santos.sp.gov.br/?q=noticia/quiosques-formam-ampla-rota-gastronomica-na-orla-de-santos']]
    },
    {
        id: 'santoAntonio', cat: 'fe', name: 'Santo Antônio pregando aos peixes',
        short: 'Santo Antônio', year: '1956', author: 'Luiz Morrone',
        at: [3845, 27, 8.2], arrive: [3845, 38], view: [[3839, 4.1, 36], [3845, 4.6, 27], 46],
        blurb: 'Santo Antônio fala aos peixes, em frente à basílica que leva seu nome.',
        story: 'A escultura de Luiz Morrone foi inaugurada em 14 de outubro de 1956 na praça em frente à basílica do Embaré, no lugar onde antes havia uma luminária. Ela mostra uma história antiga sobre o santo: sem conseguir atenção das pessoas, ele teria ido até a beira da água, e os peixes se juntaram para ouvir o sermão.',
        fact: '',
        sources: [['Novo Milênio: monumento 064', 'https://www.novomilenio.inf.br/santos/h0360m064.htm']]
    },
    {
        id: 'basilica', cat: 'fe', name: 'Basílica Menor de Santo Antônio do Embaré',
        short: 'Basílica do Embaré', year: '1945', author: 'Maximilian Emil Hehl',
        at: [3849, -60, 40], arrive: [3849, 19], view: [[3843, 6, -14], [3849, 17, -60], 64],
        blurb: 'Igreja neogótica de frente para o mar, no lugar de uma capela do século 19.',
        story: 'Tudo começou com uma capela construída nos anos 1870 por Antônio Ferreira da Silva, o visconde de Embaré. As fontes divergem entre 1874 e 1875. Depois de anos de abandono, ela reabriu em 1911. Em 1930 os frades capuchinhos começaram a igreja atual, inaugurada em 1945, com projeto atribuído a Maximilian Hehl, o mesmo da Catedral da Sé. Virou basílica em 1952.',
        fact: 'O órgão tem cerca de 3.800 tubos, e as pinturas internas são de Pedro Gentili, de 1946.',
        sources: [['Wikipédia: basílica do Embaré', 'https://pt.wikipedia.org/wiki/Bas%C3%ADlica_Menor_de_Santo_Ant%C3%B4nio_do_Embar%C3%A9'], ['Turismo Santos: basílica', 'https://www.turismosantos.com.br/pt-br/content/bas%C3%ADlica-menor-de-santo-ant%C3%B4nio-do-embar%C3%A9'], ['Novo Milênio: Embaré', 'https://www.novomilenio.inf.br/santos/h0231.htm']]
    },
    {
        id: 'pauloGoncalves', cat: 'memoria', name: 'Monumento a Paulo Gonçalves',
        short: 'Paulo Gonçalves', year: '1975', author: 'Guido Zampol',
        at: [4018, 36, 7], arrive: [4018, 26], view: [[4013, 4.1, 28], [4018, 4.4, 36], 44],
        blurb: 'Busto do poeta e autor de teatro santista, morto aos 30 anos.',
        story: 'Paulo Gonçalves nasceu em Santos em 2 de abril de 1897 e morreu em 8 de abril de 1927, poucos dias depois de completar 30 anos. Foi jornalista, poeta e autor de peças como Núpcias de D. João Tenório e Quando as Fogueiras se Apagam. O busto, feito por Guido Zampol, está na praia desde 1975.',
        fact: 'As letras de metal que identificavam o busto sumiram, e por um tempo muita gente passou por ele sem saber quem era.',
        sources: [['Novo Milênio: monumento 081', 'https://www.novomilenio.inf.br/santos/h0360m081.htm'], ['Wikipédia: Paulo Gonçalves', 'https://pt.wikipedia.org/wiki/Paulo_Gon%C3%A7alves']]
    },
    {
        id: 'tamandare', cat: 'memoria', name: 'Monumento ao Almirante Tamandaré',
        short: 'Tamandaré', year: '1957', author: 'Arsenal de Marinha do Rio de Janeiro',
        at: [4162, 43, 9], arrive: [4162, 31], view: [[4153, 4.4, 31], [4162, 5.6, 43], 52],
        blurb: 'Homenagem ao patrono da Marinha do Brasil, Joaquim Marques Lisboa.',
        story: 'O monumento foi feito no Arsenal de Marinha do Rio de Janeiro e inaugurado em 13 de dezembro de 1957, Dia do Marinheiro, data de nascimento de Joaquim Marques Lisboa, o marquês de Tamandaré. Primeiro ficou em uma praça perto da Capitania dos Portos. Depois veio para a praia: um registro indica 1967 e outro, 1969.',
        fact: 'Em um levantamento sobre estátuas que mudaram de lugar em Santos, ele aparece com 2,5 quilômetros de viagem.',
        sources: [['Novo Milênio: monumento 065', 'https://www.novomilenio.inf.br/santos/h0360m065.htm'], ['Novo Milênio: monumento 032', 'https://www.novomilenio.inf.br/santos/h0360m032.htm'], ['Memória Santista: a corrida das estátuas', 'https://memoriasantista.com.br/na-corrida-das-estatuas-santistas-venceu-o-pescador/']]
    },
    {
        id: 'imigrantes', cat: 'memoria', name: 'Os Imigrantes',
        short: 'Os Imigrantes', year: '2000', author: 'Lecy Beltran',
        at: [4580, 30, 7.4], arrive: [4580, 41], view: [[4585, 4.2, 20], [4580, 4.2, 30], 46],
        blurb: 'Casal com filho e malas, em memória de quem chegou pelo Porto de Santos.',
        story: 'A escultura em bronze de Lecy Beltran tem 2,80 metros e mostra um casal com o filho e a bagagem, como tantos que desembarcaram em Santos para trabalhar no Brasil. Foi doada à cidade no ano dos 500 anos do Descobrimento, na gestão do prefeito Beto Mansur, com inauguração marcada para 21 de junho de 2000.',
        fact: 'A placa que explicava a obra foi furtada.',
        gap: 'A fonte anuncia a data da inauguração, mas não confirma que ela ocorreu naquele dia.',
        sources: [['Novo Milênio: monumento 066', 'https://www.novomilenio.inf.br/santos/h0360m066.htm']]
    },
    {
        id: 'fonte-sapo', cat: 'lazer', name: 'Fonte do Sapo',
        short: 'Fonte do Sapo', year: '1943', author: 'Alunos do Instituto Escolástica Rosa, com Domingos Saviolli',
        at: [4806, 39, 7], arrive: [4806, 22], view: [[4793, 5.4, 25], [4806, 4, 39], 54],
        blurb: 'Fonte da Aparecida onde gerações de crianças aprenderam a andar de bicicleta.',
        story: 'A fonte foi inaugurada em 10 de julho de 1943 e era chamada de Lagoa do Sapo. As esculturas foram feitas por alunos do Instituto Dona Escolástica Rosa, orientados pelo escultor Domingos Saviolli. Nos anos 1950 ela ganhou sapos menores tocando instrumentos. Em janeiro de 2022 reabriu depois de uma reforma completa.',
        fact: 'Cabem ali cerca de 500 mil litros de água. Na última reforma, saíram duas toneladas de tinta velha.',
        sources: [['Turismo Santos: Fonte do Sapo', 'https://www.turismosantos.com.br/pt-br/content/fonte-do-sapo'], ['Prefeitura: fonte é entregue', 'https://www.santos.sp.gov.br/?q=noticia/fonte-do-sapo-na-orla-de-santos-e-entregue-apos-revitalizacao']]
    },
    {
        id: 'santosDumont', cat: 'memoria', name: 'Monumento a Santos Dumont',
        short: 'Santos Dumont', year: '1990', author: '',
        at: [4888, 48, 7], arrive: [4888, 38], view: [[4883, 4.1, 40], [4888, 4.4, 48], 44],
        blurb: 'Busto do inventor do 14-Bis, que passou os últimos dias no Guarujá.',
        story: 'Alberto Santos Dumont, mineiro que voou com o 14-Bis em Paris em 1906, morreu em 1932 no Guarujá, do outro lado do canal. O busto foi inaugurado em 27 de outubro de 1990 no jardim da Aparecida, na gestão da prefeita Telma de Souza, perto da Rua Alexandre Martins.',
        fact: '',
        gap: 'Nome do escultor não encontrado.',
        sources: [['Novo Milênio: monumento 067', 'https://www.novomilenio.inf.br/santos/h0360m067.htm']]
    },
    {
        id: 'escolastica', cat: 'historia', name: 'Instituto Dona Escolástica Rosa',
        short: 'Escolástica Rosa', year: '1908', author: 'Escritório Ramos de Azevedo',
        at: [5040, -34, 14], arrive: [5040, 6], view: [[5010, 8, 16], [5040, 6, -36], 56],
        blurb: 'Escola criada com a herança de um filho de ex-escravizada, em homenagem à mãe.',
        story: 'João Octávio dos Santos deixou em testamento, em 1899, o dinheiro para uma escola gratuita de ofícios para meninos pobres, com o nome da mãe, Escolástica Rosa, que havia sido escravizada. O prédio foi inaugurado em 1º de janeiro de 1908. Em 1933 passou ao Estado e abriu vagas para meninas. Com risco na estrutura, ficou vazio em 2019. O restauro começou em 2026, com prazo de cinco anos.',
        fact: 'Os restos mortais de João Octávio foram colocados em um monumento no pátio, feito pelo escultor Amadeo Zani.',
        sources: [['Juicy Santos: Escolástica Rosa', 'https://www.juicysantos.com.br/noticias-da-regiao/escolastica-rosa-o-elefante-branco-da-orla-de-santos/'], ['Novo Milênio: monumento 068', 'https://www.novomilenio.inf.br/santos/h0360m068.htm']]
    },
    {
        id: 'joaoOctavio', cat: 'memoria', name: 'Monumento a João Octávio dos Santos',
        short: 'João Octávio', year: '1960', author: 'Caetano Fraccaroli',
        at: [5057, 56, 7.9], arrive: [5057, 45], view: [[5051, 4.1, 47], [5057, 4.6, 56], 46],
        blurb: 'O fundador da escola ao lado, retratado enquanto conduz um aluno.',
        story: 'João Octávio dos Santos (1830 a 1900) era filho de Escolástica Rosa, uma mulher que havia sido escravizada. Fez fortuna no comércio, dirigiu a Santa Casa e deixou em testamento o dinheiro para uma escola de meninos pobres com o nome da mãe. O monumento de Caetano Fraccaroli foi inaugurado em 3 de dezembro de 1960, em frente ao instituto.',
        fact: 'Antes dele, quem ocupava esse ponto do jardim era a estátua O Pescador.',
        sources: [['Novo Milênio: monumento 068', 'https://www.novomilenio.inf.br/santos/h0360m068.htm'], ['Juicy Santos: Escolástica Rosa', 'https://www.juicysantos.com.br/noticias-da-regiao/escolastica-rosa-o-elefante-branco-da-orla-de-santos/']]
    },
    {
        id: 'tobias', cat: 'memoria', name: 'Monumento ao Brigadeiro Tobias de Aguiar',
        short: 'Tobias de Aguiar', year: '1996', author: '',
        at: [5166, 54, 7], arrive: [5164.5, 44], view: [[5159, 4.1, 48], [5166, 4.4, 54], 42],
        blurb: 'Busto do fundador da Polícia Militar paulista, marido da Marquesa de Santos.',
        story: 'Rafael Tobias de Aguiar (1794 a 1857) nasceu em Sorocaba, governou a província de São Paulo e criou a força que deu origem à Polícia Militar. Em 1842 casou com Domitila de Castro, a Marquesa de Santos. O busto foi inaugurado em 7 de outubro de 1996, nos 100 anos do batalhão da PM que atua na cidade.',
        fact: 'Em 2004 tentaram furtar o busto. Ele voltou ao lugar em 9 de junho daquele ano.',
        gap: 'Nome do escultor não encontrado.',
        sources: [['Novo Milênio: monumento 069', 'https://www.novomilenio.inf.br/santos/h0360m069.htm'], ['Wikipédia: Rafael Tobias de Aguiar', 'https://pt.wikipedia.org/wiki/Rafael_Tobias_de_Aguiar']]
    },
    {
        id: 'palmas', cat: 'natureza', name: 'Ilha das Palmas',
        short: 'Ilha das Palmas', year: '', author: '',
        at: [5320, 2396, 40], arrive: [5291.2, 2316], face: -0.08, via: 'perdigao', view: [[5262, 21, 2254], [5304, 6.5, 2362], 50],
        blurb: 'Ilha na entrada da baía, sede do Clube de Pesca de Santos.',
        story: 'A ilha fica na entrada da baía, em território do Guarujá, e já tinha casas e atracadouro em um postal de 1896. O Clube de Pesca de Santos, fundado em 1934, alugou o lugar no ano seguinte e concluiu a compra em 1941, segundo o relato de um associado. A visita é restrita a sócios e convidados, que chegam de barco pela Ponta da Praia. Aqui no passeio a lancha sai da Ponte Edgard Perdigão.',
        fact: 'Até 2013, mulheres não podiam comprar título do clube nem ir à ilha aos sábados.',
        gap: 'As datas do aluguel (1935) e da compra (1941) vêm só do blog de um sócio. Contorno, trapiche e lugar das casas são do mapa; caminhos, jardins e o desenho das casas no 3D são aproximados.',
        sources: [['Clube de Pesca de Santos', 'https://clubedepescadesantos.com.br/sobre-o-clube/'], ['Juicy Santos: Ilha das Palmas', 'https://www.juicysantos.com.br/diversao/o-que-fazer-em-santos/ilha-das-palmas-clube-de-pesca-de-santos/'], ['F. Calazans: história da ilha', 'http://calazanista.blogspot.com/2020/03/a-ilha-das-palmas-do-clube-de-pesca-de.html']]
    },
    {
        id: 'farois', cat: 'mar', name: 'Faróis e sinais do canal do porto',
        short: 'Faróis do canal', year: 'déc. 1960', author: '',
        at: [5380, 90.5, 15], arrive: [5380, 74], view: [[5366, 4, 74], [5380, 8, 90.5], 56],
        blurb: 'Torres e luzes que mostram aos navios o caminho seguro para entrar no porto.',
        story: 'Para entrar no canal, o navio precisa seguir uma linha exata. No início dos anos 1960 foi construída uma torre no mar, na altura do Canal 6, para fazer par com outra na areia, a cerca de 400 metros. Quando o prático via as torres alinhadas, sabia que estava no rumo certo. A do mar perdeu a função e começou a ser demolida em 2009, mas moradores protestaram e parte dela ficou.',
        fact: 'O farol mais antigo do litoral paulista fica na Ilha da Moela, no Guarujá, e funciona desde 1830.',
        sources: [['Prefeitura: antigo farol no mar', 'https://www.santos.sp.gov.br/?q=noticia/antigo-farol-de-sinalizacao-no-mar-vai-ganhar-coluna-de-agua-iluminada'], ['Sopesp: sinalização náutica', 'https://sopesp.com.br/2019/12/23/conheca-o-porto-sinalizacao-nautica/'], ['Novo Milênio: Farol da Moela', 'https://www.novomilenio.inf.br/guaruja/gh027.htm']]
    },
    {
        id: 'santini', cat: 'memoria', name: 'Busto de Giusfredo Santini',
        short: 'Giusfredo Santini', year: '', author: '',
        at: [5453, -1, 6.1], arrive: [5453, 8], view: [[5448, 4, 5], [5453, 4.3, -1], 44],
        blurb: 'Busto do empresário que dirigiu o jornal A Tribuna por mais de 30 anos.',
        story: 'O busto perto do Aquário aparece nos mapas como sendo de Giusfredo Santini, pai de Roberto Mário Santini, que dá nome ao parque do emissário. Giusfredo nasceu em Bragança Paulista em 1897, filho de italianos, e chegou a Santos em 1921 para trabalhar. Casou com a filha do dono de A Tribuna e dirigiu o jornal de 1959 até morrer, em 1990.',
        fact: 'Roberto Mário, o filho, tem uma estátua de bronze sentado em um banco na entrada do Novo Quebra-Mar, desde 2024.',
        gap: 'O nome vem do mapa colaborativo OpenStreetMap. Data e autor não encontrados.',
        sources: [['A Tribuna: quem foi Giusfredo Santini', 'https://www.atribuna.com.br/cidades/santos/societa-italiana-celebra-historia-centenaria-giusfredo-santini-sera-homenageado-em-santos-1.374672'], ['A Tribuna: praça em Cubatão', 'https://www.atribuna.com.br/cidades/cubatao/cubat-o-reinaugura-praca-giusfredo-santini-com-homenagem-e-revitalizac-o-historica-1.445044'], ['Prefeitura: escultura no Novo Quebra-Mar', 'https://www.santos.sp.gov.br/?q=noticia/novo-quebra-mar-em-santos-ganha-escultura-em-homenagem-a-empresario-da-comunicacao']]
    },
    {
        id: 'montenegro', cat: 'memoria', name: 'Monumento a Fábio Montenegro',
        short: 'Fábio Montenegro', year: '1922', author: 'Leão Veloso',
        at: [5463, 5, 6.4], arrive: [5463, 14], view: [[5458, 4, 11], [5463, 4.3, 5], 44],
        blurb: 'Busto do poeta santista que morreu jovem, quarto monumento mais antigo da cidade.',
        story: 'Fábio Montenegro nasceu em Santos em 1891, trabalhou como escriturário na Companhia Docas e publicava versos em jornais. Morreu em agosto de 1920, aos 29 anos, três meses depois de lançar o livro Jornada Lírica. O busto de Leão Veloso foi inaugurado em 26 de novembro de 1922 na Praça dos Andradas, no Centro, e décadas depois veio para a orla. Está perto do Aquário desde 2006.',
        fact: 'Somando as mudanças de endereço, o busto já viajou 6,2 quilômetros pela cidade.',
        gap: 'A inscrição da peça traz 1892 como ano de nascimento.',
        sources: [['Memória Santista: a corrida das estátuas', 'https://memoriasantista.com.br/na-corrida-das-estatuas-santistas-venceu-o-pescador/'], ['Novo Milênio: Fábio Montenegro', 'https://www.novomilenio.inf.br/cultura/cult020.htm'], ['Novo Milênio: lista de monumentos', 'https://www.novomilenio.inf.br/santos/h0360c.htm']]
    },
    {
        id: 'iemanja', cat: 'fe', name: 'Iemanjá',
        short: 'Iemanjá', year: '2021', author: 'Luís Garcia Jorge',
        at: [5537, 20.5, 7], arrive: [5537, 12], view: [[5532, 4.1, 11.5], [5537, 4.6, 20.5], 46],
        blurb: 'Orixá das águas em forma de sereia negra, em uma praça perto do Aquário.',
        story: 'A estátua foi entregue em 2 de fevereiro de 2021, dia em que religiões de matriz africana celebram Iemanjá, a rainha do mar. A ideia foi do Pai Marcelo de Logunedé, e Luís Garcia Jorge modelou em fibra de vidro uma sereia negra de cerca de 2 metros, em tons de cobre. Por causa da pandemia, a festa foi feita em carreata.',
        fact: '',
        sources: [['Prefeitura: entrega da estátua', 'https://www.santos.sp.gov.br/?q=noticia/emocao-marca-entrega-de-estatua-e-carreata-no-dia-de-iemanja-em-santos']]
    },
    {
        id: 'cruzeiro', cat: 'fe', name: 'Cruzeiro do Aquário',
        short: 'Cruzeiro do Aquário', year: '1977', author: '',
        at: [5566, -4, 8], arrive: [5566, 6], view: [[5560, 4, 5], [5566, 5, -4], 50],
        blurb: 'Cruz junto ao Aquário onde devotos param para acender velas.',
        story: 'A cruz foi oferecida à cidade por Guilherme da Silva Dias e a esposa. Foi instalada nos jardins em frente ao Aquário em 28 de novembro de 1977, na gestão do prefeito Antônio Manoel de Carvalho. Virou ponto de devoção: tanta gente acende velas ali que a base da cruz ficou escurecida pelo fogo e pela fumaça.',
        fact: '',
        sources: [['Novo Milênio: monumento 073', 'https://www.novomilenio.inf.br/santos/h0360m073.htm']]
    },
    {
        id: 'aquario', cat: 'museu', name: 'Aquário Municipal de Santos',
        short: 'Aquário', year: '1945', author: '',
        at: [5661, 1, 13], arrive: [5661, 30], view: [[5628, 9, 40], [5661, 5, 2], 56],
        blurb: 'O aquário mais antigo do Brasil, aberto em 1945 na Ponta da Praia.',
        story: 'O Aquário foi inaugurado em 2 de julho de 1945 pelo presidente Getúlio Vargas e é o mais antigo do país. Uma reforma no começo dos anos 2000 ampliou o prédio. Fechado em junho de 2025 para outra, reabriu em 18 de dezembro de 2026 com uma sala imersiva no lugar do auditório. O tanque oceânico tem 385 mil litros de água.',
        fact: 'O leão-marinho Macaé viveu ali por 22 anos. Hoje está no acervo do Museu de Pesca.',
        sources: [['Turismo Santos: Aquário', 'https://www.turismosantos.com.br/pt-br/content/aquario'], ['Wikipédia: Aquário de Santos', 'https://pt.wikipedia.org/wiki/Aqu%C3%A1rio_Municipal_de_Santos'], ['Novo Milênio: Museu de Pesca e Macaé', 'https://www.novomilenio.inf.br/santos/h0262.htm']]
    },
    {
        id: 'caxias', cat: 'memoria', name: 'Monumento a Duque de Caxias',
        short: 'Duque de Caxias', year: '1980', author: '',
        at: [5739, 16, 6.9], arrive: [5739, 26], view: [[5734, 4.1, 23], [5739, 4.4, 16], 44],
        blurb: 'Busto de Luís Alves de Lima e Silva, patrono do Exército brasileiro.',
        story: 'O busto foi instalado em setembro de 1980 nos jardins atrás do Aquário. Homenageia Luís Alves de Lima e Silva, o duque de Caxias, militar do tempo do Império e patrono do Exército. Em 2007 a peça estava sem as placas, e pesquisadores precisaram comparar fotos e retratos para confirmar de quem era o rosto.',
        fact: '',
        gap: 'Nome do escultor não encontrado.',
        sources: [['Novo Milênio: monumento 075', 'https://www.novomilenio.inf.br/santos/h0360m075.htm'], ['Novo Milênio: lista de monumentos', 'https://www.novomilenio.inf.br/santos/h0360c.htm']]
    },
    {
        id: 'muretas', cat: 'historia', name: 'Muretas de Santos',
        short: 'Muretas', year: '1945', author: 'Carlos Lang',
        at: [5905, 48, 6], arrive: [5905, 36.5], view: [[5898, 4.2, 36], [5915, 3.2, 50], 54],
        blurb: 'A mureta vazada da Ponta da Praia que virou símbolo da cidade.',
        story: 'O engenheiro Carlos Lang desenhou a mureta em 1941 para a nova avenida da Ponta da Praia, hoje Avenida Rei Pelé, no estilo art déco. A obra foi entregue em 2 de julho de 1945, na gestão do prefeito Antônio Gomide Ribeiro dos Santos. O modelo foi copiado nas pontas dos canais e em outros lugares. Em agosto de 2026, o conselho municipal aprovou o tombamento.',
        fact: 'O desenho virou lembrança de viagem, estampa de camiseta e até tatuagem.',
        sources: [['Memória Santista: a origem das muretas', 'https://memoriasantista.com.br/muretas-dos-canais-a-origem-de-um-simbolo-santista/'], ['Juicy Santos: muretas são patrimônio', 'https://www.juicysantos.com.br/noticias-da-regiao/simbolo-da-paisagem-da-ponta-da-praia-muretas-agora-sao-patrimonio-cultural/'], ['Prefeitura: estudo de tombamento', 'https://www.santos.sp.gov.br/static/files_www/files/portal_files/SEMAM/patrimonio/estudo_de_tombamento_-_mureta_da_ponta_da_praia_novo.pdf']]
    },
    {
        id: 'lanza', cat: 'memoria', name: 'Busto de Victorio Lanza Filho',
        short: 'Victorio Lanza Filho', year: '2011', author: '',
        at: [5967, 32, 6.1], arrive: [5967, 24], view: [[5962, 4.1, 26], [5967, 4.4, 32], 44],
        blurb: 'Homenagem a um dos fundadores do ensino superior particular em Santos.',
        story: 'Victorio Lanza Filho (1936 a 1992) era engenheiro e sociólogo. Nasceu em São Paulo e veio para a Baixada Santista em 1971, quando ajudou a fundar a Aelis, associação que deu origem às faculdades depois chamadas de Unimonte. O busto foi inaugurado em 24 de outubro de 2011 na avenida da praia, em frente à Rua Carlos de Campos.',
        fact: 'A inauguração foi no dia em que ele completaria 75 anos.',
        gap: 'Nome do escultor não encontrado.',
        sources: [['Prefeitura: busto é inaugurado', 'https://www.santos.sp.gov.br/?q=noticia/busto-de-victorio-lanza-filho-e-inaugurado-na-ponta-da-praia'], ['Novo Milênio: monumento 093', 'https://www.novomilenio.inf.br/santos/h0360m093.htm']]
    },
    {
        id: 'tertulia', cat: 'lazer', name: 'Churrascaria Tertúlia',
        short: 'Tertúlia', year: '1987', author: '',
        at: [6078, -28, 14], arrive: [6078, 4], view: [[6078, 5.4, 4], [6078, 6, -34], 66],
        blurb: 'Rodízio de carnes na Ponta da Praia, aberto desde 1987.',
        story: 'A churrascaria abriu as portas em 4 de novembro de 1987, na Ponta da Praia, e segue no mesmo bairro desde então. Serve churrasco em rodízio, com um bufê de saladas no centro do salão e varanda voltada para o mar. O espaço também recebe casamentos, aniversários e festas de empresa.',
        fact: 'Tertúlia quer dizer reunião de parentes ou amigos para conversar.',
        gap: 'A única fonte encontrada é o site da própria casa.',
        sources: [['Churrascaria Tertúlia: sobre', 'https://churrascariatertulia.com.br/sobre/']]
    },
    {
        id: 'canhao', cat: 'historia', name: 'Canhão do antigo Forte Augusto',
        short: 'Canhão', year: '', author: '',
        at: [6119, -43, 5], arrive: [6119, -11.5], view: [[6114, 4, -36], [6119, 3.4, -43], 46],
        blurb: 'Canhão que lembra o forte que protegia a entrada do porto.',
        story: 'O Forte Augusto começou a ser erguido em 1714 e já funcionava por volta de 1734, na Ponta da Praia, para cruzar tiros com a Fortaleza da Barra, na margem oposta, e barrar navios inimigos. Em 1893, na Revolta da Armada, trocou tiros com o cruzador República. Depois virou ruína, e os canhões ficaram anos abandonados na areia. Em 1908 o prédio do atual Museu de Pesca ocupou o terreno.',
        fact: 'O forte tinha vários nomes: Augusto, da Estacada, da Trincheira e do Castro.',
        gap: 'Não há registro de quando a peça foi colocada ali. O mapa a liga ao Forte Augusto; um texto da Prefeitura diz que o canhão do jardim do museu veio da Fortaleza da Barra.',
        sources: [['Novo Milênio: Forte Augusto', 'https://www.novomilenio.inf.br/santos/h0140.htm'], ['Novo Milênio: Aprendizes-Marinheiros', 'https://www.novomilenio.inf.br/santos/fotos107.htm'], ['Wikipédia: Forte Augusto', 'https://pt.wikipedia.org/wiki/Forte_Augusto']]
    },
    {
        id: 'deck', cat: 'mar', name: 'Deck do Pescador',
        short: 'Deck do Pescador', year: '2003', author: 'Ricardo Cuttin e Carlos Prates',
        at: [6146, 67, 7], arrive: [6146, 42], view: [[6177.5, 36, 98.8], [6145.5, 2, 53.8], 53],
        blurb: 'Plataforma sobre a água, na entrada do canal do porto, feita para quem pesca.',
        story: 'O deck foi inaugurado em 10 de maio de 2003, com projeto dos arquitetos Ricardo Cuttin e Carlos Prates, da Prodesan, e avança 35 metros sobre o mar. Uma ressaca em agosto de 2016 destruiu parte dele. Reabriu em 18 de setembro de 2020, com vigas novas, piso de concreto no lugar da madeira e meio metro mais alto.',
        fact: 'Antes da obra, o Museu de Pesca foi à Justiça porque os banheiros previstos tapariam sua fachada.',
        sources: [['Turismo Santos: Deck do Pescador', 'https://www.turismosantos.com.br/?q=pt-br/content/deck-do-pescador'], ['Prefeitura: deck é inaugurado', 'https://www.santos.sp.gov.br/?q=noticia/deck-do-pescador-e-inaugurado-com-grande-publico'], ['Prefeitura: deck é reinaugurado', 'https://www.santos.sp.gov.br/?q=noticia/deck-do-pescador-e-reinaugurado-em-santos-apos-reforma'], ['Novo Milênio: Deck do Pescador', 'https://www.novomilenio.inf.br/santos/h0269.htm']]
    },
    {
        id: 'museuPesca', cat: 'museu', name: 'Museu de Pesca',
        short: 'Museu de Pesca', year: '1908', author: '',
        at: [6163, -33, 16], arrive: [6163, -11.5], view: [[6143, 10.5, -9], [6166, 7.4, -36], 62],
        blurb: 'Casarão de 1908 que guarda o esqueleto de uma baleia de 23 metros.',
        story: 'O prédio foi construído em 1908 no terreno do antigo Forte Augusto e aberto no ano seguinte como Escola de Aprendizes-Marinheiros. Em 1931 passou a abrigar uma escola de pesca vinda do Guarujá. O museu tomou forma em 1942, com a montagem do esqueleto de uma baleia encontrada em Peruíbe. O museu está fechado desde 2022, à espera do restauro.',
        fact: 'Era tempo de guerra, e os pescadores confundiram a baleia morta com um submarino alemão.',
        sources: [['Novo Milênio: Museu de Pesca (2)', 'https://www.novomilenio.inf.br/santos/h0262b.htm'], ['Turismo Santos: Museu de Pesca', 'https://www.turismosantos.com.br/pt-br/content/museu-de-pesca'], ['Novo Milênio: Aprendizes-Marinheiros', 'https://www.novomilenio.inf.br/santos/fotos107.htm']]
    },
    {
        id: 'fortaleza', cat: 'historia', name: 'Fortaleza de Santo Amaro da Barra Grande',
        short: 'Fortaleza da Barra', year: '1584', author: 'Giovanni Battista Antonelli (atribuição)',
        at: [6400, 521, 22], arrive: [6240, 25], view: [[6240, 12, 60], [6400, 14, 521], 15],
        blurb: 'Forte do século 16 que vigia a entrada do porto, na margem do Guarujá.',
        story: 'O forte começou a ser erguido por volta de 1584, depois que o inglês Edward Fenton atacou a região. A planta é atribuída ao italiano Giovanni Battista Antonelli. Mesmo assim, o corsário Thomas Cavendish conseguiu saquear Santos anos depois. A fortaleza foi desativada em 1911, tombada pelo Iphan em 1964 e reaberta após restauro em 1997.',
        fact: 'A antiga capela tem um grande mural do pintor Manabu Mabe, chamado Vento Vermelho.',
        sources: [['Wikipédia: Fortaleza da Barra Grande', 'https://pt.wikipedia.org/wiki/Fortaleza_de_Santo_Amaro_da_Barra_Grande']]
    },
    {
        id: 'perdigao', cat: 'mar', name: 'Ponte Edgard Perdigão (Ponte dos Práticos)',
        short: 'Ponte Edgard Perdigão', year: '1945', author: '',
        at: [6562, 56, 9], arrive: [6562, 30], view: [[6536, 14, 36], [6568, 3, 74], 58],
        blurb: 'Atracadouro de onde saem escunas e barcas para as praias do Guarujá.',
        story: 'Práticos são os profissionais que guiam os navios na entrada do porto, e era daqui que eles saíam. Um estudo da Prefeitura diz que a ponte nasceu com a avenida, em 1945; outros textos oficiais citam 1968. A maresia corroeu a estrutura, demolida em 1974 e refeita. Virou terminal de passageiros em 2006 e passou por nova reforma em 2023.',
        fact: 'Na fachada há versos de Narciso de Andrade sobre a saudade de quem vê navios partirem.',
        gap: 'Não foi encontrado quem foi Edgard Perdigão. A data de inauguração diverge (1945 ou 1968).',
        sources: [['Prefeitura: estudo de tombamento da mureta', 'https://www.santos.sp.gov.br/static/files_www/files/portal_files/SEMAM/patrimonio/estudo_de_tombamento_-_mureta_da_ponta_da_praia_novo.pdf'], ['Prefeitura: ponte é revitalizada', 'https://www.santos.sp.gov.br/?q=noticia/ponte-edgard-perdigao-na-ponta-da-praia-em-santos-e-entregue-totalmente-revitalizada'], ['Prefeitura: nova ponte em 2006', 'https://www.santos.sp.gov.br/?q=noticia/nova-ponte-edgard-perdigao-e-entregue-neste-sabado']]
    },
    {
        id: 'balsa', cat: 'mar', name: 'Travessia de balsas Santos Guarujá',
        short: 'Balsa para o Guarujá', year: '1918', author: '',
        at: [7464, 44, 10], arrive: [7440, 21.5], view: [[7424, 16, 10], [7490, 4, 70], 56],
        blurb: 'Balsas que cruzam o canal do porto com carros, em poucos minutos.',
        story: 'O primeiro barco para carros entre a Ponta da Praia e o Guarujá começou a operar em 19 de janeiro de 1918, segundo um estudo da Prefeitura. Era de madeira e levava de seis a oito automóveis. Outras fontes contam a história da travessia a partir de 1930. Hoje ela é uma das mais movimentadas do mundo no transporte de veículos. Desde 9 de novembro de 2026 é operada por uma concessionária, e quem atravessa a pé não paga.',
        fact: 'A ideia de um túnel no lugar das balsas aparece desde 1927. O leilão da obra só aconteceu em setembro de 2025.',
        sources: [['Prefeitura: estudo de tombamento da mureta', 'https://www.santos.sp.gov.br/static/files_www/files/portal_files/SEMAM/patrimonio/estudo_de_tombamento_-_mureta_da_ponta_da_praia_novo.pdf'], ['Wikipédia: travessia Santos Guarujá', 'https://pt.wikipedia.org/wiki/Travessia_Santos-Guaruj%C3%A1']]
    }
];

const route = new Map(LANDMARKS.map((lm, i) => [lm.id, { lm, step: i + 1 }]));

/** Pontos do catálogo, de oeste para leste, em coordenadas do mundo. */
export const SPOTS = DATA.map((d) => {
    const stop = route.get(d.id);
    const lx = d.at[0] - S0;
    const lz = d.at[1] - N0;
    const x = stop ? stop.lm.x : d.arrive[0] - S0;
    const z = stop ? stop.lm.z : d.arrive[1] - N0;
    return {
        ...d, x, z, lx, lz, y: d.at[2], step: stop?.step ?? 0,
        // de perto o visitante chega um pouco de lado, para não tapar a peça
        face: stop ? stop.lm.face : d.face ?? Math.atan2(lx - x, lz - z) + (Math.hypot(lx - x, lz - z) < 16 ? 0.24 : 0),
        pitch: stop ? stop.lm.pitch : 0.04,
        photo: `assets/catalogo/${d.id}.webp`,
        mini: `assets/catalogo/mini/${d.id}.webp`
    };
});

const byId = new Map(SPOTS.map((spot) => [spot.id, spot]));
export const spotById = (id) => byId.get(id);

/** Metros do visitante ao ponto: ao objeto ou ao lugar de chegada, o que estiver mais perto. */
export const spotDistance = (spot, x, z) => Math.min(Math.hypot(spot.x - x, spot.z - z), Math.hypot(spot.lx - x, spot.lz - z));
