/**
 * Maior trecho livre de p + d·t até o primeiro bloqueio amostrado.
 * Com d unitário, t mede metros. Com d = câmera − pivô, use alcance 1.
 * Só o intervalo atingido paga as quatro bisseções. O erro na fronteira
 * cai de um passo para 1/16 dele sem testar o caminho inteiro nessa escala.
 * O teste recebe o mundo para dispensar closures e vetores por quadro.
 */
export function freeReach(p, dx, dy, dz, reach, steps, world, blocked) {
    let lo = 0;
    for (let i = 1; i <= steps; i++) {
        let hi = reach * i / steps;
        if (blocked(world, p.x + dx * hi, p.y + dy * hi, p.z + dz * hi)) {
            for (let j = 0; j < 4; j++) {
                const mid = (lo + hi) * 0.5;
                if (blocked(world, p.x + dx * mid, p.y + dy * mid, p.z + dz * mid)) hi = mid;
                else lo = mid;
            }
            return lo;
        }
        lo = hi;
    }
    return reach;
}
