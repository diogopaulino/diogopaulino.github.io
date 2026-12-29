"""Elenco: origem da escultura, comprimento real em metros e ajustes de orientação."""
E = dict(
    trex=dict(glb='a3384b', comp=12.3), triceratops=dict(glb='b6a9a3', comp=8.5, yaw=-90), spinosaurus=dict(glb='4f2332', comp=14),
    velociraptor=dict(glb='b227da', comp=1.9), stegosaurus=dict(glb='b2545e', comp=7), carnotaurus=dict(glb='ab2350', comp=7.8), allosaurus=dict(glb='6c5142', comp=8.8),
    pachycephalosaurus=dict(glb='740349', comp=4.5), acrocanthosaurus=dict(glb='06b111', comp=11), carcharodontosaurus=dict(glb='550124', comp=12), deinocheirus=dict(glb='893d4d', comp=11),
    dilophosaurus=dict(glb='b3759d', comp=7, yaw=180), ankylosaurus=dict(glb='665d9a', comp=7), sauroposeidon=dict(glb='afb6b5', comp=26), regaliceratops=dict(glb='fb2924', comp=5.5, yaw=180),
    quetzalcoatlus=dict(glb='5ef112', comp=10.5, eixo=0), pteranodon=dict(glb='7d7683', comp=6.2, eixo=0), tylosaurus=dict(glb='17a033', comp=13), styxosaurus=dict(glb='c0ee83', comp=11),
    ophthalmosaurus=dict(glb='ef7628', comp=5, so=['adult']), sarcosuchus=dict(glb='6cb4e0', comp=9.5, yaw=90), xiphactinus=dict(glb='4deb73', comp=5),
)
# Peças de museu: digitalizações de fósseis e moldes reais. `eixo='max'` mede a maior dimensão.
_m = dict(eixo='max', gaiola=.004)
E.update(
    f_duelo=dict(_m, glb='e9fa58', comp=11.6, tri=150000), f_cranio_trex=dict(_m, glb='cf4848', comp=1.4, tri=70000), f_dente=dict(_m, glb='353154', comp=.11, tri=20000), f_triceratops=dict(_m, glb='e9c507', comp=6.2, tri=110000),
    f_cranio_tri=dict(_m, glb='00099f', comp=2.2, tri=60000), f_teratophoneus=dict(_m, glb='2d7c4e', comp=.7, tri=70000), f_edmontosaurus=dict(_m, glb='2055d7', comp=1.1, tri=70000), f_archaeopteryx=dict(_m, glb='eea4d6', comp=.46, tri=60000),
    f_garra=dict(_m, glb='ba0ed7', comp=.12, tri=20000), f_amonite=dict(_m, glb='a54f99', comp=.2, tri=30000), f_trilobita=dict(_m, glb='668108', comp=.06, tri=20000), f_pegada=dict(_m, glb='3919e7', comp=.25, tri=30000),
    f_umero=dict(_m, glb='319305', comp=.3, tri=20000), f_nadadeira=dict(_m, glb='aeac1d', comp=.3, tri=40000), f_iguanodonte=dict(_m, glb='16b0bc', comp=9, tri=70000), f_ambar=dict(_m, glb='53a61d', comp=.03, tri=14000),
    f_ninho=dict(_m, glb='ded075', comp=1.5, tri=60000), f_camarasaurus=dict(_m, glb='a27533', comp=.55, tri=60000),
)
