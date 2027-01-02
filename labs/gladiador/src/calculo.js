/** Gladiador · contas sem dependência do 3D, usadas pelas regras, pelo menu e pelos testes. */
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** Mulberry32: a mesma semente repete a mesma sequência. */
export function sorteio(semente = 1) {
    let s = semente >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Dia local como número AAAAMMDD, base da semente e da sequência diária. */
export const numeroDoDia = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

const MESES = ['Ianuarias', 'Februarias', 'Martias', 'Apriles', 'Maias', 'Iunias', 'Iulias', 'Augustas', 'Septembres', 'Octobres', 'Novembres', 'Decembres'];
const MESES_ABL = ['Ianuariis', 'Februariis', 'Martiis', 'Aprilibus', 'Maiis', 'Iuniis', 'Iuliis', 'Augustis', 'Septembribus', 'Octobribus', 'Novembribus', 'Decembribus'];

export function romano(n) {
    let r = '';
    for (const [v, s] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { r += s; n -= v; }
    return r;
}

/**
 * Data no calendário juliano de César: conta regressiva e inclusiva até calendas, nonas ou idos.
 * Em março, maio, julho e outubro as nonas caem no dia 7 e os idos no 15; nos demais, 5 e 13.
 * No ano bissexto, 24 e 25 de fevereiro são ambos "ante diem VI", e o segundo é o "bis".
 */
export function dataRomana(d = new Date()) {
    const dia = d.getDate();
    const m = d.getMonth();
    const longo = [2, 4, 6, 9].includes(m);
    const nonas = longo ? 7 : 5;
    const idos = nonas + 8;
    const diz = (falta, marco, mes) => falta === 0 ? null : falta === 1 ? `pridie ${marco} ${MESES[mes]}` : `ante diem ${romano(falta + 1)} ${marco} ${MESES[mes]}`;
    if (dia === 1) return `Kalendis ${MESES_ABL[m]}`;
    if (dia <= nonas) return diz(nonas - dia, 'Nonas', m) ?? `Nonis ${MESES_ABL[m]}`;
    if (dia <= idos) return diz(idos - dia, 'Idus', m) ?? `Idibus ${MESES_ABL[m]}`;
    const ano = d.getFullYear();
    const ultimo = new Date(ano, m + 1, 0).getDate();
    let falta = ultimo + 1 - dia;
    if (m === 1 && ultimo === 29) {
        if (dia === 25) return 'ante diem bis VI Kalendas Martias';
        if (dia < 25) falta--;
    }
    return diz(falta, 'Kalendas', (m + 1) % 12);
}
