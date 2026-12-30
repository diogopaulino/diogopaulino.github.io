/**
 * Gladiador · linha do tempo do Coliseu.
 * `epoca` escolhe o cenário (arena.js), `cena` o elenco (museu.js). Câmera em órbita: alvo em metros a
 * partir do centro da arena, raio, altura do olhar (rad) e ângulo.
 *
 * Fontes e leituras complementares no README do lab.
 */
export const EPOCAS = [
    {
        ano: '65 a.C.', nome: 'Os jogos de César', epoca: 'cesar', cena: 'prata', hora: 14.4, sombra: 26,
        texto: 'Mais de um século antes do Coliseu, Roma já assistia a combates no Fórum. Em 65 a.C., Júlio César ocupava o cargo de edil e organizou jogos para o público.',
        nota: 'Plutarco conta que César apresentou 320 pares de gladiadores. Plínio descreve a prata usada no equipamento. A cena reconstitui uma arena temporária de madeira.',
        camera: { alvo: [2, 1.5, 0], raio: 9, alto: 0.16, giro: -1.15, fov: 44, anda: 0.02 }
    },
    {
        ano: '46 a.C.', nome: 'César no poder', epoca: 'cesar', cena: 'cesar', hora: 15.4, sombra: 9,
        texto: 'De volta das campanhas militares, César celebra quatro triunfos. Manda escavar um lago no Campo de Marte para encenar uma batalha naval.',
        nota: 'O Coliseu pertenceria a outra Roma, governada pela dinastia Flávia. César foi assassinado em 44 a.C. A coroa de louros da cena foi uma das honras que recebeu, segundo Suetônio.',
        camera: { alvo: [15.4, 4.42, 0], raio: 2.7, alto: 0.02, giro: -1.25, fov: 34, anda: 0 }
    },
    {
        ano: 'Década de 70', nome: 'Do lago ao anfiteatro', epoca: 'obra', hora: 9.6, sombra: 150,
        texto: 'Neste vale existia o lago artificial do palácio de Nero. O novo imperador, Vespasiano, mandou drenar o lago e usar o terreno para um anfiteatro público. Seu filho Tito inauguraria o edifício.',
        nota: 'Repare na fachada em construção. Seus blocos de travertino eram unidos com grampos de ferro. O interior combinava pedra, tijolo e concreto romano.',
        camera: { alvo: [0, 14, 0], raio: 205, alto: 0.30, giro: 0.95, fov: 40, anda: 0.02 }
    },
    {
        ano: '80', nome: 'Tito inaugura', epoca: 'inauguracao', cena: 'par1', hora: 14.2, sombra: 150,
        texto: 'Tito inaugura o Anfiteatro Flávio com jogos, caçadas e combates. O público entra pelos arcos numerados e segue para os lugares reservados à sua posição social. Os senadores sentam perto da areia.',
        nota: 'Aulo Vétio é fictício. A reconstrução apresenta um coroamento provisório e um velário ilustrativo. O contorno preciso do ático em 80 é incerto. Domiciano prosseguiu as obras e refez em alvenaria as estruturas subterrâneas, originalmente de madeira.',
        camera: { alvo: [0, 13, 0], raio: 222, alto: 0.46, giro: -0.75, fov: 40, anda: 0.03 }
    },
    {
        ano: 'Século I', nome: 'Murmilo contra trácio', epoca: 'auge', cena: 'par1', hora: 14.2, sombra: 9,
        texto: 'O murmilo leva um escudo grande e uma espada curta. O trácio usa escudo pequeno, grevas altas para proteger as pernas e uma lâmina curva. O treino ensinava a lutar com as vantagens e os limites de cada equipamento.',
        nota: 'O árbitro da cena mostra que os duelos tinham regras. A vida do derrotado podia ser poupada, e alguns gladiadores voltavam à arena durante anos.',
        camera: { alvo: [0, 1.02, 0], raio: 4.6, alto: 0.07, giro: 0.4, fov: 40, anda: 0.05 }
    },
    {
        ano: '81–96', nome: 'Debaixo da areia', epoca: 'hipogeu', hora: 11.8, sombra: 75,
        texto: 'No reinado de Domiciano, os bastidores de madeira deram lugar a um subsolo de alvenaria. Ali, trabalhadores preparavam os espetáculos. Guinchos e roldanas moviam plataformas até os alçapões da arena.',
        nota: 'A vista em corte revela o eixo central e as passagens laterais. O traçado simplifica o que restou de várias reformas. O equipamento de madeira ilustra um princípio de funcionamento.',
        camera: { alvo: [0, -2.5, 0], raio: 55, alto: 0.85, giro: 0.65, fov: 49, anda: 0.025, limites: [27, 120, 0.38, 1.42] }
    },
    {
        ano: 'Século II', nome: 'Reciário contra secutor', epoca: 'auge', cena: 'par2', hora: 14.2, sombra: 9,
        texto: 'O reciário usa rede, tridente e punhal. O secutor carrega um escudo grande e usa elmo liso com duas aberturas pequenas para os olhos. O elmo podia escapar da rede, mas restringia a visão.',
        nota: 'O árbitro podia interromper o duelo quando um lutador se rendia. O significado exato dos gestos com o polegar ainda é discutido.',
        camera: { alvo: [0, 1.02, 0], raio: 5.0, alto: 0.07, giro: -0.5, fov: 40, anda: 0.05 }
    },
    {
        ano: '217', nome: 'O incêndio', epoca: 'fogo', hora: 18.0, sombra: 150,
        texto: 'Um raio provoca um incêndio que danifica o anfiteatro e destrói os equipamentos de madeira e corda sob a arena. O edifício fica anos fechado.',
        nota: 'O Coliseu reabre em 222 com os corredores subterrâneos reconstruídos. A última caçada registrada ali é de 523.',
        camera: { alvo: [0, 32, 0], raio: 215, alto: 0.16, giro: -1.0, fov: 42, anda: 0.02 }
    },
    {
        ano: '1349', nome: 'O terremoto', epoca: 'ruina', hora: 16.2, sombra: 150,
        texto: 'Um terremoto derruba parte do anel externo. Ao longo dos séculos, blocos do anfiteatro também são retirados e reutilizados em outras construções de Roma.',
        nota: 'A cena condensa o declínio medieval, com sedimentos sobre o hipogeu, blocos caídos e vegetação. Em 1855, Richard Deakin registrou cerca de 420 espécies de plantas na ruína.',
        camera: { alvo: [0, 11, 0], raio: 185, alto: 0.34, giro: 1.05, fov: 40, anda: 0.02 }
    },
    {
        ano: 'Hoje', nome: 'Antes e depois', epoca: 'hoje', compara: true, hora: 15.2, sombra: 150,
        texto: 'Arraste a linha para comparar o Coliseu de hoje com a reconstrução do fim do século I. Por dentro, os corredores sob o piso são visíveis. Da rua, os contrafortes do século XIX sustentam o que restou da fachada.',
        nota: 'Os furos nas pedras da fachada marcam pontos onde os grampos de ferro foram retirados para reaproveitar o metal.',
        camera: { alvo: [6, 11, 0], raio: 178, alto: 0.40, giro: -0.15, fov: 42, anda: 0 },
        vistas: [
            { nome: 'De cima', alvo: [6, 11, 0], raio: 178, alto: 0.40, giro: -0.15, fov: 42 },
            { nome: 'Por dentro', alvo: [0, 5, 8], raio: 52, alto: 0.42, giro: 3.14, fov: 56 },
            { nome: 'Da rua', alvo: [-54, 19, 34], raio: 62, alto: -0.16, giro: -0.85, fov: 60 }
        ]
    }
];
