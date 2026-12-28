/**
 * Constantes de armazenamento e lista de assets por estágio.
 */
export const STORAGE_KEY = 'guerreiro-castelo-save-v1';
export const SETTINGS_KEY = 'guerreiro-castelo-settings-v1';

/**
 * Modelos e texturas de cada estágio. O menu espera só a sala da lareira; o estágio
 * seguinte (NEXT_STAGE) desce em segundo plano enquanto a criança joga o atual.
 */
export const STAGE_ASSETS = {
    home: {
        models: [
            'GothicBed_01', 'wooden_bookshelf_worn', 'WoodenTable_01', 'WoodenChair_01', 'wine_barrel_01', 'wooden_bucket_01',
            'brass_goblets', 'marble_bust_01', 'treasure_chest', 'vintage_oil_lamp', 'large_castle_door', 'horse_statue_01'
        ],
        textures: [
            'medieval_blocks_02', 'castle_brick_02_white', 'rough_plaster_03', 'oak_wood_planks', 'dark_wooden_planks',
            'rusty_metal_02', 'fabric_pattern_07'
        ]
    },
    ship: {
        models: ['dutch_ship_medium', 'wine_barrel_01', 'wooden_crate_01', 'wooden_bucket_01'],
        textures: ['dark_wooden_planks', 'rusty_metal_02', 'thatch_roof_angled', 'cliff_side']
    },
    island: {
        models: ['dutch_ship_medium', 'large_castle_door'],
        textures: [
            'castle_wall_slates', 'medieval_blocks_02', 'roof_slates_02', 'cobblestone_floor_08', 'weathered_brown_planks',
            'dark_wooden_planks', 'rusty_metal_02', 'cliff_side', 'mossy_rock'
        ]
    },
    interior: {
        models: [
            'wine_barrel_01', 'wooden_crate_01', 'treasure_chest', 'WoodenTable_01', 'brass_goblets', 'Chandelier_01',
            'large_castle_door', 'large_iron_gate'
        ],
        textures: [
            'castle_wall_slates', 'medieval_blocks_02', 'slate_floor_02', 'cobblestone_floor_08', 'dark_wooden_planks',
            'weathered_brown_planks', 'rusty_metal_02'
        ]
    },
    shipEscape: {
        models: ['dutch_ship_medium', 'wine_barrel_01', 'wooden_crate_01', 'wooden_bucket_01'],
        textures: ['castle_wall_slates', 'medieval_blocks_02', 'roof_slates_02', 'cliff_side', 'mossy_rock', 'thatch_roof_angled']
    }
};
STAGE_ASSETS.escape = STAGE_ASSETS.island;
STAGE_ASSETS.ending = STAGE_ASSETS.ship;

export const NEXT_STAGE = { home: 'ship', ship: 'island', island: 'interior', interior: 'escape', escape: 'shipEscape', shipEscape: 'ending', ending: 'home' };
