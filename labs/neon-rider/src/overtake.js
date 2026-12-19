// Coordenada Z decresce na direção da moto. Medir só na saída recompensa
// quem fechou o carro por trás e ignora quem já voltou à faixa com segurança.
export function passedClose(car, bike, speed, invuln) {
    if (car.passed) return false;
    const dz = car.z - bike.z;
    const span = (car.l + bike.l) / 2;
    if (dz < -span) {
        // Uma tentativa abortada não pode pontuar na próxima aproximação.
        car.closest = Infinity;
        car.contact = false;
        return false;
    }
    if (dz <= span) {
        const gap = Math.abs(car.x - bike.x) - (car.w + bike.w) / 2;
        if (gap <= 0 || invuln > 0) car.contact = true;
        else if (speed * 3.6 > 80) car.closest = Math.min(car.closest, gap);
        return false;
    }
    car.passed = true;
    return !car.contact && invuln <= 0 && speed * 3.6 > 80 && car.closest < 0.9;
}

// Acertar outra passagem em até 3 s aumenta a recarga de nitro em 4 pontos
// percentuais, até 16%. O placar continua comparável com os recordes salvos.
export function passStreak(run, count) {
    if (run.time - run.lastPass > 3) run.chain = 0;
    run.lastPass = run.time;
    let recharge = 0;
    for (let i = 0; i < count; i++) {
        run.chain++;
        recharge += Math.min(16, 4 + 4 * run.chain);
    }
    run.bestChain = Math.max(run.bestChain, run.chain);
    return recharge;
}
