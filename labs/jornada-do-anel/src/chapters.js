/** A Jornada do Anel — cenários na ordem da campanha. */

import { buildBattle } from './ch-battle.js?v=42';
import { buildShire } from './ch-shire.js?v=42';
import { buildForest } from './ch-forest.js?v=42';
import { buildTown } from './ch-town.js?v=42';
import { buildRuins } from './ch-ruins.js?v=42';
import { buildVale } from './ch-vale.js?v=42';
import { buildPass } from './ch-pass.js?v=42';
import { buildLake } from './ch-lake.js?v=42';
import { buildMines } from './ch-mines.js?v=42';
import { buildGrove } from './ch-grove.js?v=42';
import { buildRiver } from './ch-river.js?v=42';
import { buildAmbush } from './ch-ambush.js?v=42';

const BUILDERS = {
    battle: buildBattle,
    shire: buildShire,
    forest: buildForest,
    town: buildTown,
    ruins: buildRuins,
    vale: buildVale,
    pass: buildPass,
    lake: buildLake,
    mines: buildMines,
    grove: buildGrove,
    river: buildRiver,
    ambush: buildAmbush
};

export function buildChapter(id, ctx) {
    return BUILDERS[id](ctx);
}
