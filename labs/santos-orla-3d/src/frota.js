/**
 * A frota da cidade: uma linha por tipo, na ordem das malhas de cars.js.
 *
 *   mass    t            power  m/s² na arrancada em asfalto    top    m/s
 *   brake   m/s² no pedal, com μ = 1                            grip   multiplica o μ do piso
 *   lock    rad de esterço parado                               high   m acima do teto baixo de um sedã:
 *                                                                      altura da vista e do banco
 *   voice   altura do ronco; os elétricos só zunem
 *   sink    m/s² perdidos na areia fofa por roda pequena ou pneu liso
 *   share   peso no sorteio do trânsito e das vagas (o ônibus entra à parte)
 *
 * Números de jogo, na proporção dos reais: o esportivo passa de 200 km/h, o jipe perde no
 * asfalto e ganha na areia (`dirt` é a fração do piso ruim que ele sente), a moto arranca na
 * frente de todos e derruba quem bate.
 */
export const FROTA = [
    { id: 'hatch', name: 'hatch', mass: 1.1, power: 5.4, top: 28, brake: 9, grip: 1, lock: 0.6, high: 0, share: 26 },
    { id: 'sedan', name: 'sedã', mass: 1.35, power: 5.5, top: 30, brake: 9, grip: 1, lock: 0.6, high: 0, share: 20 },
    { id: 'suv', name: 'SUV', mass: 1.68, power: 5.7, top: 31, brake: 8.8, grip: 0.98, dirt: 0.7, lock: 0.6, high: 0.17, share: 17 },
    { id: 'bus', name: 'ônibus', mass: 11.7, power: 2.4, top: 28, brake: 6.5, grip: 1, lock: 0.72, high: 1, share: 0, voice: 0.62 },
    { id: 'picape', name: 'picape', mass: 2.05, power: 5.2, top: 29, brake: 8.2, grip: 0.95, dirt: 0.6, lock: 0.56, high: 0.17, share: 10, voice: 0.82 },
    { id: 'esportivo', name: 'esportivo', mass: 1.45, power: 9.2, top: 44, brake: 11.5, grip: 1.22, lock: 0.56, high: -0.12, share: 4, voice: 1.35 },
    { id: 'conversivel', name: 'conversível', mass: 1.4, power: 7.6, top: 38, brake: 10.2, grip: 1.12, lock: 0.58, high: -0.12, share: 5, voice: 1.18 },
    { id: 'jipe', name: 'jipe', mass: 1.75, power: 5.6, top: 27, brake: 8.4, grip: 0.94, dirt: 0.3, lock: 0.66, high: 0.17, share: 5, voice: 0.85 },
    { id: 'moto', name: 'moto', mass: 0.27, power: 8.6, top: 40, brake: 9.4, grip: 1.08, dirt: 0.8, lock: 0.62, high: 0, share: 7, two: true, voice: 1.7 },
    { id: 'scooter', name: 'scooter', mass: 0.2, power: 5.8, top: 25, brake: 8, grip: 1, sink: 2.6, lock: 0.7, high: 0, share: 4, two: true, voice: 2.1 },
    { id: 'motoneta', name: 'motoneta', mass: 0.18, power: 5.2, top: 24, brake: 7.6, grip: 1, dirt: 0.9, lock: 0.7, high: 0, share: 6, two: true, voice: 1.9 },
    { id: 'superbike', name: 'superesportiva', mass: 0.29, power: 12.5, top: 58, brake: 11, grip: 1.24, sink: 3.6, lock: 0.5, high: 0, share: 2, two: true, voice: 1.45 },
    { id: 'bigtrail', name: 'big trail', mass: 0.36, power: 9.6, top: 46, brake: 9.6, grip: 1.08, dirt: 0.4, lock: 0.6, high: 0.08, share: 2, two: true, voice: 1.05 },
    { id: 'eletrica', name: 'moto elétrica', mass: 0.15, power: 4.6, top: 13, brake: 7, grip: 0.98, sink: 2.4, lock: 0.75, high: 0, share: 1, two: true, voice: 6, electric: true },
    { id: 'patinete', name: 'patinete', mass: 0.1, power: 3.4, top: 7.2, brake: 5.5, grip: 0.92, sink: 3.1, lock: 0.8, high: 0.1, share: 0, two: true, voice: 9, electric: true },
    { id: 'rocam', name: 'moto da patrulha', mass: 0.3, power: 10.4, top: 48, brake: 9.8, grip: 1.1, dirt: 0.35, lock: 0.64, high: 0.06, share: 0, two: true, voice: 1.2 }
];

export const BUS = 3;
/**
 * Prata do táxi de Santos. A cor é a própria identidade do carro: segue com ele na vaga, na
 * batida e no jogo salvo, e cars.js pinta a faixa verde em quem a usa.
 */
export const TAXI_PAINT = 0xbdc2c4;
/** Hatch, sedã e SUV: os portes que fazem táxi e corrida de aplicativo. */
export const carriesFare = (kind) => kind < BUS;
/** Tipos usados pela patrulha: o SUV e a trail de uso exclusivo. */
export const PATROL_CAR = 2, PATROL_BIKE = FROTA.findIndex((k) => k.id === 'rocam');
/** Moto ou scooter: sem cabine, sem porta, com o piloto à vista. */
export const twoWheels = (c) => !!FROTA[c?.kind]?.two;

const FEMININE = ['suv', 'picape', 'moto', 'scooter', 'motoneta', 'superbike', 'bigtrail', 'eletrica', 'rocam'];
/** "o sedã", "a picape". */
export const article = ({ id, name }) => `${FEMININE.includes(id) ? 'a' : 'o'} ${name}`;

const TOTAL = FROTA.reduce((n, k) => n + k.share, 0);
/** Tipo sorteado por u em [0, 1). */
export function pickKind(u) {
    let left = u * TOTAL;
    for (let i = 0; i < FROTA.length; i++) if ((left -= FROTA[i].share) < 0) return i;
    return 0;
}
