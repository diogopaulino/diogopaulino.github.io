/**
 * Via Cássia · linha do tempo do Coliseu.
 * `epoca` escolhe o cenário (arena.js), `cena` o elenco (museu.js). Câmera em órbita: alvo em metros a
 * partir do centro da arena, raio, altura do olhar (rad) e ângulo.
 *
 * Fontes: Plutarco, César 5 · Plínio, História Natural 33 · Suetônio, César 45 · Dião Cássio 66
 * · Metropolitan Museum, Gladiators: Types and Training · Structurae · Deakin, Flora of the Colosseum (1855)
 * · Artribune, Minicifre 2026 (público do parque arqueológico em 2025).
 */
export const EPOCAS = [
    {
        ano: '65 a.C.', nome: 'Os jogos de César', epoca: 'cesar', cena: 'prata', hora: 14.4, sombra: 26,
        texto: 'O Coliseu ainda não existe. Os combates acontecem em arenas de madeira montadas no Fórum. Júlio César, então edil, apresenta 320 pares de gladiadores.',
        nota: 'Os autores antigos contam que o equipamento daqueles jogos era de prata. César gastou uma fortuna para conquistar o povo.',
        camera: { alvo: [2, 1.5, 0], raio: 9, alto: 0.16, giro: -1.15, fov: 44, anda: 0.02 }
    },
    {
        ano: '46 a.C.', nome: 'César no poder', epoca: 'cesar', cena: 'cesar', hora: 15.4, sombra: 9,
        texto: 'Ele celebra quatro triunfos e manda escavar um lago no Campo de Marte só para encenar uma batalha naval. É assassinado em 44 a.C., mais de um século antes de o Coliseu abrir.',
        nota: 'Suetônio diz que a calvície o incomodava. De todas as honras que recebeu, a que mais usou foi o direito de levar sempre a coroa de louros.',
        camera: { alvo: [15.4, 4.42, 0], raio: 2.7, alto: 0.02, giro: -1.25, fov: 34, anda: 0 }
    },
    {
        ano: '72', nome: 'Vespasiano constrói', epoca: 'obra', hora: 9.6, sombra: 150,
        texto: 'Neste vale ficava o lago artificial do palácio de Nero. Vespasiano elimina o lago e devolve o terreno ao povo em forma de anfiteatro. Morre em 79, com três andares prontos.',
        nota: 'Foram perto de 100 mil metros cúbicos de travertino, presos com umas 300 toneladas de grampos de ferro.',
        camera: { alvo: [0, 14, 0], raio: 205, alto: 0.30, giro: 0.95, fov: 40, anda: 0.02 }
    },
    {
        ano: '80', nome: 'Tito inaugura', epoca: 'auge', cena: 'par1', hora: 14.2, sombra: 150,
        texto: 'Cem dias de festa abrem o Anfiteatro Flávio, com caçadas e combates. Um toldo puxado por cordas faz sombra na plateia.',
        nota: 'Dião Cássio fala em nove mil animais mortos na inauguração. O subsolo com elevadores veio depois, com Domiciano.',
        camera: { alvo: [0, 13, 0], raio: 222, alto: 0.46, giro: -0.75, fov: 40, anda: 0.03 }
    },
    {
        ano: 'Século I', nome: 'Murmilo contra trácio', epoca: 'auge', cena: 'par1', hora: 14.2, sombra: 9,
        texto: 'Um duelo com regras e árbitro. O murmilo se fecha atrás do escudo grande e avança em linha reta. O trácio leva escudo pequeno e espada curva, feita para contornar a guarda.',
        nota: 'Na estimativa do historiador Georges Ville, morriam 19 gladiadores a cada 100 combates do século I. A maioria voltava para lutar de novo.',
        camera: { alvo: [0, 1.02, 0], raio: 4.6, alto: 0.07, giro: 0.4, fov: 40, anda: 0.05 }
    },
    {
        ano: 'Século II', nome: 'Reciário contra secutor', epoca: 'auge', cena: 'par2', hora: 14.2, sombra: 9,
        texto: 'O reciário luta quase sem armadura: rede, tridente e punhal. Aqui a rede já está no chão. O secutor usa elmo liso, sem aba onde ela prenda, com dois furos para enxergar.',
        nota: 'Quem não aguentava mais erguia a mão, e o árbitro parava a luta. O polegar para baixo se popularizou com um quadro de Gérôme, de 1872: ninguém sabe ao certo qual era o gesto.',
        camera: { alvo: [0, 1.02, 0], raio: 5.0, alto: 0.07, giro: -0.5, fov: 40, anda: 0.05 }
    },
    {
        ano: '217', nome: 'O incêndio', epoca: 'fogo', hora: 18.0, sombra: 150,
        texto: 'Um raio atinge o anfiteatro e o fogo consome a madeira dos andares de cima. O Coliseu fica anos fechado.',
        nota: 'As caçadas ainda duram três séculos. A última registrada é de 523, no reinado de Teodorico.',
        camera: { alvo: [0, 32, 0], raio: 215, alto: 0.16, giro: -1.0, fov: 42, anda: 0.02 }
    },
    {
        ano: '1349', nome: 'O terremoto', epoca: 'ruina', hora: 16.2, sombra: 150,
        texto: 'O lado sul do anel externo desaba. Por séculos Roma busca ali a pedra das suas construções, e o mato toma as abóbadas.',
        nota: 'Em 1855 o médico Richard Deakin catalogou 420 espécies de plantas crescendo na ruína.',
        camera: { alvo: [0, 11, 0], raio: 185, alto: 0.34, giro: 1.05, fov: 40, anda: 0.02 }
    },
    {
        ano: 'Hoje', nome: 'Antes e depois', epoca: 'hoje', compara: true, hora: 15.2, sombra: 150,
        texto: 'Arraste a linha para comparar o ano 80 com agora. Menos da metade do anel externo segue de pé, escorada por contrafortes do século XIX. O piso sumiu e deixou o subsolo à vista.',
        nota: 'Os furos na fachada são dos grampos de ferro arrancados para reaproveitar o metal. Em 2025 o parque arqueológico recebeu 15,5 milhões de visitas.',
        camera: { alvo: [6, 11, 0], raio: 178, alto: 0.40, giro: -0.15, fov: 42, anda: 0 },
        vistas: [
            { nome: 'De cima', alvo: [6, 11, 0], raio: 178, alto: 0.40, giro: -0.15, fov: 42 },
            { nome: 'Por dentro', alvo: [0, 5, 8], raio: 52, alto: 0.42, giro: 3.14, fov: 56 },
            { nome: 'Da rua', alvo: [-54, 19, 34], raio: 62, alto: -0.16, giro: -0.85, fov: 60 }
        ]
    }
];
