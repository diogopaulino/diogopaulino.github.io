// O relógio do brinquedo conta só as 12 horas em que o Dino está acordado.
// Um dia civil avança o contador em 12 h. Usar a data local e os minutos
// desde 9h evita contar o sono ou a mudança de horário de verão de madrugada.
export const HOUR_MS = 3_600_000;
export const WAKE = 9;
export const SLEEP = 21;
const DAYLIGHT = (SLEEP - WAKE) * HOUR_MS;

export function awakeTime(timestamp) {
  const date = new Date(timestamp);
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  const elapsed = timestamp - date.setHours(WAKE, 0, 0, 0);
  return day * DAYLIGHT + Math.max(0, Math.min(DAYLIGHT, elapsed));
}

// Os relatos não fornecem um prazo único. O guia do Dinokun descreve
// cerca de 6 h sem cuidados para o filhote. Depois de dois consumos de
// hora cheia, demos 2 h de fome ou sede contínua e mais 2 h para tratar.
// https://aurelio.net/tamagotchi/ • https://tasvideos.org/HomePages/MUGG/DinkieDino
const EMPTY_LIMIT = 2 * HOUR_MS;
const SICK_LIMIT = 2 * HOUR_MS;

export function careDeadline(pet) {
  if (pet.sick) return pet.sickAt + SICK_LIMIT;
  return Math.min(pet.foodEmptyAt ?? Infinity, pet.drinkEmptyAt ?? Infinity) + EMPTY_LIMIT;
}

// Os marcadores são independentes. Beber não apaga o tempo sem comida.
// Use a hora real do evento ao recuperar uma partida, inclusive se a aba
// passou todo o intervalo fechada. Devolva true apenas se mudou o estado.
export function checkHealth(pet, timestamp, illness = false) {
  if (!pet.initialized || !pet.alive || pet.ending) return false;
  const now = awakeTime(timestamp);
  const food = pet.food ? null : (pet.foodEmptyAt ?? now);
  const drink = pet.drink ? null : (pet.drinkEmptyAt ?? now);
  let changed = pet.foodEmptyAt !== food || pet.drinkEmptyAt !== drink;
  pet.foodEmptyAt = food;
  pet.drinkEmptyAt = drink;
  if (!pet.sick) {
    const due = careDeadline(pet);
    if (now < due && !illness) return changed;
    pet.sick = true;
    pet.sickAt = Math.min(due, now);
    pet.lastAlertAt = 0;
    changed = true;
  }
  if (pet.sickAt === null) {
    pet.sickAt = now;
    changed = true;
  }
  if (now >= careDeadline(pet)) {
    pet.alive = false;
    pet.ending = 'grave';
    return true;
  }
  return changed;
}

// Acertar a hora não deve adiantar nem zerar os prazos já em andamento.
export function moveCareClock(pet, from, to) {
  const delta = awakeTime(to) - awakeTime(from);
  for (const key of ['foodEmptyAt', 'drinkEmptyAt', 'sickAt']) {
    if (pet[key] !== null) pet[key] += delta;
  }
}
