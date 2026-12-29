A="$(git rev-parse --show-toplevel)/labs/quimera/assets"
while read de para; do cp out/$de.glb $A/$para.glb; done <<X
cosmo_cab astronaut-head
cosmo_corpo astronaut-body
megaphone astronaut-accessory
samurai_cab samurai-head
samurai_corpo samurai-body
katana samurai-accessory
cowboy_cab cowboy-head
cowboy_corpo cowboy-body
spade cowboy-accessory
cavaleiro_cab knight-head
cavaleiro_corpo knight-body
sword knight-accessory
medico_cab plague-head
medico_corpo plague-body
staff plague-accessory
polar_cab explorer-head
polar_corpo explorer-body
pickaxe explorer-accessory
robo_cab robot-head
robo_corpo robot-body
wrench robot-accessory
viking_cab viking-head
viking_corpo viking-body
axe viking-accessory
espartano_cab spartan-head
espartano_corpo spartan-body
spear spartan-accessory
touro_cab bull-head
colete_corpo bull-body
ukulele bull-accessory
mago_cab wizard-head
mago_corpo wizard-body
cetro wizard-accessory
pirata_cab pirate-head
pirata_corpo pirate-body
sabre pirate-accessory
ninja_cab ninja-head
ninja_corpo ninja-body
ninjato ninja-accessory
X
du -sh $A
