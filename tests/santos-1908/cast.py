"""Elenco: quem é cada figura, corpo, roupa e cores (junho de 1908)."""
from functools import partial

from cloth import fabric, recolor

ASIAN, AFRICAN, EURO, MIXED = (0, 1, 0), (1, 0, 0), (0, 0, 1), (.55, .1, .35)
BLACK, DARK, BROWN, GREY = (.035, .03, .03), (.07, .05, .04), (.16, .1, .06), (.42, .4, .38)


def suit(pid, color, seed=0, **k):
    return dict(id=pid, zone=1, dens=.85, paint=partial(recolor, color=color, seed=seed, bright=.42, keep=.45), **k)


def shoes(pid='shoes04', color=None, seed=0):
    return dict(id=pid, zone=0, rough=.5, dens=.6, paint=partial(recolor, color=color, keep=.8, seed=seed, dirt=.35) if color else None)


def pants(color, seed=0, dirt=.2):
    return partial(recolor, color=color, seed=seed, keep=.55, dirt=dirt, mask=None, lo=.5, hi=1.35)


def felt(color, band=(.05, .045, .04), seed=0):
    return dict(cloth=fabric(color, 'felt', 256, seed), felt=fabric(color, 'felt', 256, seed), band=fabric(band, 'linen', 128, seed), peak=fabric((.03, .03, .03), 'felt', 128, seed))


def straw(color=(.78, .66, .42), band=(.06, .05, .05), seed=0, dirt=.15):
    return dict(cloth=fabric(color, 'straw', 256, seed, dirt=dirt), straw=fabric(color, 'straw', 256, seed, dirt=dirt), band=fabric(band, 'linen', 128, seed))


def tweed(color, seed=0, color2=(.1, .09, .08)):
    return dict(cloth=fabric(color, 'plaid', 256, seed, color2=color2), band=fabric(color, 'wool', 128, seed))


CAST = [
    # --- emigrantes do Kasato Maru: roupa ocidental comprada para a viagem
    dict(name='jm1', stature=1.6, body=dict(gender=1, age=.42, muscle=.55, weight=.42, height=.42, race=ASIAN),
         detail={'nose/nose-width1-incr': .3, 'head/head-square': .3, 'chin/chin-width-incr': .3},
         skin='young_asian_male', tone=(.86, .8, .74), haircolor=BLACK, hair='short02', brow='eyebrow009', stubble=.12,
         wear=[suit('male_elegantsuit01', (.2, .165, .13), 1), shoes()], hat='cap', hatcloth=tweed((.24, .2, .15), 2)),
    dict(name='jm2', stature=1.57, body=dict(gender=1, age=.52, muscle=.5, weight=.4, height=.36, race=ASIAN),
         detail={'head/head-oval': .5, 'cheek/l-cheek-bones-incr': .5, 'cheek/r-cheek-bones-incr': .5},
         skin='middleage_asian_male', tone=(.84, .78, .72), haircolor=BLACK, hair='short04', brow='eyebrow009', moustache=.021,
         wear=[suit('toigo_male_suit_3', (.12, .125, .15), 3), shoes()], hat='bowler', hatcloth=felt((.06, .055, .055))),
    dict(name='jm3', stature=1.61, body=dict(gender=1, age=.38, muscle=.5, weight=.35, height=.4, race=ASIAN),
         detail={'head/head-triangular': .35, 'nose/nose-hump-incr': .25},
         skin='young_asian_male', tone=(.9, .84, .78), haircolor=BLACK, hair='culturalibre_hair_02', brow='eyebrow009',
         wear=[dict(id='male_casualsuit05', split='all', paint=partial(recolor, color=(.27, .25, .22), seed=5, keep=.5, lo=.6, hi=1.25), lower=pants((.17, .155, .14), 6, .1)), shoes()]),
    dict(name='jm4', stature=1.54, body=dict(gender=1, age=.86, muscle=.4, weight=.35, height=.32, race=ASIAN),
         detail={'head/head-age-incr': .4}, skin='old_asian_male', tone=(.86, .8, .74), haircolor=GREY, hair='short04', brow='eyebrow004', beard=.007, moustache=.022,
         wear=[suit('male_elegantsuit01', (.105, .1, .1), 7), shoes()], hat='bowler', hatcloth=felt((.12, .1, .085), seed=3)),
    dict(name='jf1', stature=1.49, body=dict(gender=0, age=.42, muscle=.45, weight=.42, height=.4, race=ASIAN),
         detail={'head/head-round': .3}, skin='young_asian_female', tone=(.96, .92, .88), haircolor=BLACK, hair='rehmanpolanski_hair_bun_brown', brow='eyebrow003', scalp=.8, gloves=True,
         wear=[dict(id='female_elegantsuit01', split='upper', puff=.006, paint=partial(recolor, color=(.87, .84, .77), stripes=(.8, .77, .71), seed=8)), shoes()],
         skirt=dict(waist=.085, cloth=fabric((.12, .125, .16), 'wool', 512, 9)), hat='ladyhat', hatcloth=straw((.82, .74, .55), (.45, .12, .12), 4, 0)),
    dict(name='jf2', stature=1.47, body=dict(gender=0, age=.56, muscle=.45, weight=.45, height=.36, race=ASIAN),
         detail={'head/head-square': .2}, skin='middleage_asian_female', tone=(.94, .9, .86), haircolor=BLACK, hair='rehmanpolanski_hair_bun_brown', brow='eyebrow003', scalp=.8,
         wear=[dict(id='female_elegantsuit01', split='upper', puff=.006, paint=partial(recolor, color=(.8, .8, .78), stripes=(.36, .42, .52), seed=10)), shoes()],
         skirt=dict(waist=.085, cloth=fabric((.27, .24, .21), 'wool', 512, 11), flare=.22)),
    dict(name='jf3', stature=1.48, body=dict(gender=0, age=.45, muscle=.45, weight=.45, height=.38, race=ASIAN),
         skin='young_asian_female', tone=(.95, .91, .87), haircolor=BLACK, hair='rehmanpolanski_hair_bun_brown', brow='eyebrow003', scalp=.8,
         wear=[dict(id='female_elegantsuit01', split='upper', puff=.012, paint=partial(recolor, color=(.2, .22, .32), stripes=(.17, .19, .29), seed=12)), shoes(color=(.32, .24, .15))],
         skirt=dict(waist=.15, cloth=fabric((.2, .22, .32), 'print', 512, 13, color2=(.75, .73, .68)), flare=.03, pleat=.01)),
    dict(name='jg', stature=1.18, body=dict(gender=0, age=.2, muscle=.45, weight=.45, height=.5, race=ASIAN),
         skin='young_asian_female', tone=(.98, .94, .9), haircolor=BLACK, hair='toigo_blunt_bob_with_bangs', brow='eyebrow003',
         wear=[dict(id='female_elegantsuit01', split='upper', puff=.004, paint=partial(recolor, color=(.85, .82, .76), stripes=(.62, .3, .28), seed=14)), shoes()],
         skirt=dict(waist=.085, cloth=fabric((.38, .16, .15), 'wool', 512, 15), hem=.2, flare=.2)),
    dict(name='jb', stature=1.24, body=dict(gender=1, age=.21, muscle=.45, weight=.42, height=.5, race=ASIAN),
         skin='young_asian_male', tone=(.92, .86, .8), haircolor=BLACK, hair='short02', brow='eyebrow009',
         wear=[suit('male_elegantsuit01', (.15, .16, .2), 16), shoes()], hat='cap', hatcloth=felt((.09, .095, .13), seed=5)),
    # --- estiva e carregadores
    dict(name='ba1', stature=1.74, body=dict(gender=1, age=.46, muscle=.85, weight=.42, height=.5, race=AFRICAN),
         detail={'chin/chin-width-incr': .3}, skin='young_african_male', tone=(1.05, 1.02, 1.), haircolor=BLACK, hair='afro01', brow='eyebrow009', curl=.6, scalp=.5,
         wear=[dict(id='male_casualsuit06', split='all', hem=.55, paint=partial(recolor, color=(.68, .63, .53), seed=17, keep=.35, lo=.8, hi=1.1, dirt=.5), lower=pants((.4, .35, .27), 18, .5))],
         hat='straw', hatcloth=straw(seed=6, dirt=.4)),
    dict(name='ba2', stature=1.71, body=dict(gender=1, age=.5, muscle=.95, weight=.38, height=.48, race=(.8, 0, .2)),
         detail={'head/head-rectangular': .4}, skin='middleage_african_male', tone=(1., .97, .95), haircolor=BLACK, hair='afro01', brow='eyebrow009', curl=.6, scalp=.5, stubble=.25,
         wear=[dict(id='male_casualsuit06', split='lower', hem=.4, lower=pants((.27, .25, .23), 19, .5))]),
    dict(name='ba3', stature=1.67, body=dict(gender=1, age=.58, muscle=.75, weight=.6, height=.42, race=EURO),
         detail={'nose/nose-hump-incr': .4, 'head/head-square': .4}, skin='middleage_caucasian_male', tone=(.86, .78, .72), haircolor=DARK, hair='short01', brow='eyebrow009', curl=.6, stubble=.3, moustache=.03,
         wear=[dict(id='male_casualsuit03', split='all', puff=.004, sleeve=.12, paint=partial(recolor, color=(.76, .72, .63), stripes=(.33, .36, .42), seed=20, dirt=.3), lower=pants((.22, .175, .135), 21, .4)), shoes('shoes01', (.17, .115, .075), 22)],
         hat='cap', hatcloth=tweed((.3, .27, .22), 7)),
    dict(name='ba4', stature=1.7, body=dict(gender=1, age=.47, muscle=.8, weight=.45, height=.46, race=MIXED),
         detail={'head/head-oval': .3}, skin='young_caucasian_male', tone=(.62, .47, .37), haircolor=BLACK, hair='short02', brow='eyebrow009', curl=.6, stubble=.15,
         wear=[dict(id='male_casualsuit01', zone=1, sleeve=.2, hem=.18, paint=partial(recolor, color=(.36, .4, .45), seed=23, keep=.9, dirt=.4))],
         hat='straw', hatcloth=straw((.7, .58, .36), (.2, .08, .06), 8, .5)),
    dict(name='ba5', stature=1.68, body=dict(gender=1, age=.62, muscle=.7, weight=.5, height=.45, race=EURO),
         detail={'nose/nose-width1-incr': .3, 'head/head-rectangular': .4}, skin='middleage_caucasian_male', tone=(.8, .69, .62), haircolor=BROWN, hair='short01', brow='eyebrow009', curl=.6, moustache=.026, stubble=.4,
         wear=[dict(id='male_worksuit01', zone=2, paint=partial(recolor, color=(.27, .29, .31), seed=24, keep=.8, bright=.93, dirt=.5)), shoes('shoes01', (.13, .1, .075), 25)],
         hat='cap', hatcloth=felt((.14, .13, .12), seed=9)),
    # --- fiscais, cidade
    dict(name='cu1', stature=1.72, body=dict(gender=1, age=.6, muscle=.6, weight=.55, height=.5, race=EURO),
         skin='middleage_caucasian_male', tone=(.92, .86, .8), haircolor=DARK, hair='short04', brow='eyebrow009', moustache=.034,
         wear=[dict(id='toigo_male_double-breasted_suit', zone=1, dens=.85, paint=partial(recolor, color=(.075, .085, .125), seed=26, keep=.4)), shoes()],
         hat='kepi', hatcloth=felt((.07, .08, .12), (.42, .32, .12), 10)),
    dict(name='ge1', stature=1.75, body=dict(gender=1, age=.5, muscle=.5, weight=.5, height=.52, race=EURO),
         detail={'nose/nose-scale-vert-incr': .3}, skin='young_caucasian_male', tone=(.95, .89, .84), haircolor=BROWN, hair='short04', brow='eyebrow009', moustache=.03,
         wear=[suit('male_elegantsuit01', (.74, .68, .56), 27), shoes('shoes01', (.3, .19, .12), 28)], hat='boater', hatcloth=straw((.85, .76, .54), (.05, .05, .08), 11, 0)),
    dict(name='ge2', stature=1.7, body=dict(gender=1, age=.78, muscle=.45, weight=.72, height=.48, race=EURO),
         skin='old_caucasian_male', tone=(.94, .88, .84), haircolor=(.3, .28, .26), hair='short04', brow='eyebrow004', moustache=.034, beard=.008,
         wear=[suit('toigo_male_suit_3', (.095, .09, .09), 29), shoes()], hat='bowler', hatcloth=felt((.045, .045, .05), seed=12)),
    dict(name='la1', stature=1.62, body=dict(gender=0, age=.48, muscle=.45, weight=.45, height=.5, race=EURO),
         skin='young_caucasian_female', tone=(1, .96, .92), haircolor=BROWN, hair='rehmanpolanski_hair_bun_brown', brow='eyebrow003', scalp=.8, gloves=True,
         wear=[dict(id='female_elegantsuit01', split='upper', puff=.007, paint=partial(recolor, color=(.88, .85, .79), stripes=(.84, .8, .74), seed=30)), shoes()],
         skirt=dict(waist=.085, cloth=fabric((.84, .8, .72), 'linen', 512, 31), flare=.28, pleat=.06, hem=.03), hat='ladyhat', hatcloth=straw((.88, .8, .62), (.24, .3, .42), 13, 0)),
    dict(name='ve1', stature=1.6, body=dict(gender=0, age=.62, muscle=.6, weight=.62, height=.46, race=AFRICAN),
         skin='middleage_african_female', tone=(1.05, 1., .98), haircolor=BLACK, brow='eyebrow009',
         wear=[dict(id='female_elegantsuit01', split='upper', puff=.014, sleeve=.05, paint=partial(recolor, color=(.85, .82, .75), stripes=(.82, .78, .7), seed=32))],
         skirt=dict(waist=.085, cloth=fabric((.42, .17, .13), 'print', 512, 33, color2=(.72, .55, .3)), flare=.3, pleat=.08, hem=.05), hat='turban', hatcloth=dict(cloth=fabric((.84, .8, .7), 'linen', 256, 34))),
    dict(name='bo1', stature=1.33, body=dict(gender=1, age=.22, muscle=.5, weight=.35, height=.5, race=MIXED),
         skin='young_caucasian_male', tone=(.7, .55, .45), haircolor=BLACK, hair='short02', brow='eyebrow009', dirt=.4,
         wear=[dict(id='male_casualsuit03', split='all', puff=.004, sleeve=.3, hem=.8, paint=partial(recolor, color=(.62, .57, .47), stripes=(.55, .5, .41), seed=35, dirt=.4), lower=pants((.24, .21, .17), 36, .5))],
         hat='cap', hatcloth=tweed((.26, .22, .17), 14)),
    # --- tripulação
    dict(name='cr1', stature=1.65, body=dict(gender=1, age=.6, muscle=.55, weight=.5, height=.46, race=ASIAN),
         skin='middleage_asian_male', tone=(.86, .8, .74), haircolor=BLACK, hair='short04', brow='eyebrow009', moustache=.024,
         wear=[dict(id='toigo_male_double-breasted_suit', zone=1, dens=.85, paint=partial(recolor, color=(.055, .062, .095), seed=37, keep=.4)), shoes()],
         hat='navy', hatcloth=felt((.85, .84, .8), (.05, .05, .06), 15)),
    dict(name='cr2', stature=1.61, body=dict(gender=1, age=.42, muscle=.7, weight=.42, height=.42, race=ASIAN),
         skin='young_asian_male', tone=(.82, .75, .69), haircolor=BLACK, hair='short02', brow='eyebrow009', curl=.6, stubble=.15,
         wear=[dict(id='male_casualsuit03', split='all', puff=.004, sleeve=.4, paint=partial(recolor, color=(.72, .71, .68), stripes=(.68, .67, .64), seed=38, dirt=.3), lower=pants((.1, .11, .155), 39, .3)), shoes()],
         hat='sailor', hatcloth=felt((.8, .79, .75), (.06, .06, .1), 16)),
]
