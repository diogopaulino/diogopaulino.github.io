/**
 * Modos de jogo. O modo muda números e ajudas, nunca a história nem os cenários.
 *
 *   easy       (padrão, para crianças) um botão resolve tudo, ninguém perde, guardas lentos e
 *              de vista curta, flechas avisadas no chão, leme com ajuda, masmorra mais clara
 *   adventure  as regras originais: agachar, defender, correr e recomeçar do ponto salvo
 *
 * guard   view    fração do alcance do cone · seen/heard  enchimento do alerta (1/s) vendo/ouvindo
 *         speed   perseguição (m/s) · hit  corações por golpe · cooldown  s entre golpes
 * sword   dano do golpe de Dico (guarda tem 2 de vida: 2 = nocaute na primeira)
 * arrow   every   s entre tiros de cada arqueiro · spread  erro da mira (m, lado do quadrado)
 *         speed   fração da velocidade da flecha · hit  corações · warn  alvo desenhado no chão
 *         deck    s entre as flechas que caem no convés durante a partida
 * camera  wait    s parado até recentralizar · rate  λ do giro para trás de Dico (1/s)
 * light   multiplicador da exposição e do preenchimento dentro do castelo
 */
export const MODES = {
    easy: {
        id: 'easy', easy: true, sword: 2, tigerHit: 0.5, light: 1.55,
        guard: { view: 0.6, seen: 0.3, heard: 0.15, speed: 2.4, hit: 0.5, cooldown: 2.6 },
        arrow: { every: 4.4, deck: 2.4, spread: 10, speed: 0.62, hit: 0.5, warn: true },
        camera: { wait: 0.35, rate: 2.2 }
    },
    adventure: {
        id: 'adventure', easy: false, sword: 1, tigerHit: 1, light: 1,
        guard: { view: 1, seen: 0.65, heard: 0.5, speed: 3.4, hit: 1, cooldown: 1.6 },
        arrow: { every: 2.8, deck: 1.1, spread: 7, speed: 1, hit: 1, warn: false },
        camera: { wait: 1.2, rate: 0.9 }
    }
};
