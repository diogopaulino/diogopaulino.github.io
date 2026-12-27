/**
 * Acervo do quarto: faixas, CDs, disquetes e jogos de console.
 * Quarto, computador, TV e áudio usam os mesmos ids.
 */

export const TRACKS = [
    { id: 'verao', title: 'Verão Sem Fim', artist: 'Os Paralelepípedos', secs: 64 },
    { id: 'pulso', title: 'Pulso Único', artist: 'DJ Modem', secs: 62 },
    { id: 'garagem', title: 'Garagem 04', artist: 'Banda Larga', secs: 58 },
    { id: 'chuva', title: 'Chuva na Antena', artist: 'Static Hearts', secs: 72 },
    { id: 'fliper', title: 'Fliperama', artist: 'Nexus Sound', secs: 56 }
];

/** kind: audio | game | data | blank. `tracks` são ids de TRACKS. */
export const DISCS = [
    { id: 'mix', label: 'MIX 2004 vol. 3', kind: 'audio', tracks: ['verao', 'garagem', 'chuva', 'pulso', 'fliper'] },
    { id: 'labirinto', label: 'Labirinto Zero', kind: 'game' },
    { id: 'revista', label: 'Revista do CD nº 47', kind: 'data' },
    { id: 'virgem', label: 'CD-R 700 MB', kind: 'blank', tracks: [] }
];

export const FLOPPIES = [
    { id: 'trabalho', label: 'TRABALHO HIST.', color: '#1c2430' },
    { id: 'boot', label: 'DISCO DE BOOT', color: '#8d1f24' },
    { id: 'secreto', label: 'NÃO ABRIR', color: '#d8a81c' }
];

export const GAMES = [
    { id: 'turbo', label: 'Turbo Noturno' },
    { id: 'orbital', label: 'Defesa Orbital' }
];
