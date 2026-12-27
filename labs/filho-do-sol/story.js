// Cada objetivo é um ponto de salvamento. A cena permanece ativa dentro do ato.
// Posições em metros no referencial local de cada área. Em terra a altura
// é medida a partir do relevo. O segundo ponto é o destino de uma carga.
export const zones = {orbit:'Estação Aurora',city:'Porto Celeste',wall:'Serra de Mutianyu',etna:'Monte Etna',moon:'Mar da Tranquilidade',sun:'Coroa solar'}
export const acts = [
 ['orbit','A última transmissão','1987. Uma tempestade de luz corta a comunicação com a Terra. Ícaro, piloto da brigada solar, recebe um pedido de socorro na frequência de sua irmã, a engenheira Lia.',[
  ['fly','Alcance o farol de emergência',[0,24,22],'Lia  /  Ícaro, siga os anéis de luz até a Aurora!'],
  ['echo','Escute a caixa-preta',[-9,27,-27],'Ícaro  /  Estou ouvindo dois pulsos. Tem alguém lá fora.'],
  ['rescue','Leve a cápsula ao hangar',[-18,22,-64],'Lia  /  O rádio deles queimou. Guie a cápsula pelo sinal azul.',[7,30,-116]],
  ['heat','Corte o painel travado',[20,41,-78]],
  ['scan','Examine o gravador de bordo',[-16,28,-35],'Lia  /  Há um código estranho no registro.'],
  ['rocket','Intercepte a sonda sem piloto',[11,25,24]],
  ['ice','Resfrie o motor em chamas',[24,32,-32]],
  ['repair','Restaure a primeira antena',[-19,45,-60]],
  ['repair','Alinhe o segundo transmissor',[15,20,-114]],
  ['fly','Atravesse o corredor de retorno',[0,48,-150],'Lia  /  A rede Prisma assumiu o comando. Estão fechando o porto.']
 ]],
 ['city','O farol à deriva','O sistema Prisma controla os espelhos que iluminam o planeta. Agora redireciona toda a energia para si. Uma torre de navegação se desprendeu sobre o canal.',[
  ['echo','Sintonize o canal de socorro',[0,17,8],'Controle  /  Uma barcaça perdeu propulsão sob a ponte.'],
  ['rescue','Retire a tripulação da água',[16,2,-46],'Ícaro  /  Vou rebocar o módulo até o cais.',[-25,4,-96]],
  ['rocket','Detenha o primeiro propulsor',[-9,43,-29]],
  ['rocket','Desative o propulsor reserva',[20,24,35]],
  ['scan','Inspecione o suporte do farol',[-8,35,-46]],
  ['cargo','Equilibre e recoloque a torre',[13,44,-100],'Lia  /  Voe devagar. Incline na direção contrária ao vento.',[-18,15,22]],
  ['repair','Fixe os cabos da torre',[-5,8,55]],
  ['ice','Apague o incêndio no píer',[24,4,-17]],
  ['echo','Localize a fonte de interferência',[18,22,-89]],
  ['fight','Impeça a invasão de Prisma',[-14,22,-133],'Prisma  /  Vocês desperdiçam a luz. Eu posso guardá-la para sempre.'],
  ['fly','Cruze a saída do porto',[0,42,-154]]
 ]],
 ['wall','Pedra e vento','Uma cadeia de repetidores na serra amplia o alcance de Prisma. A guia Min conduz a evacuação enquanto as primeiras pedras se soltam.',[
  ['fly','Entre no vale',[0,25,14]],
  ['scan','Localize a fissura na encosta',[-19,14,-41],'Min  /  A passagem começou a ceder.'],
  ['heat','Abra caminho entre as rochas',[20,16,-94]],
  ['rescue','Retire os visitantes do desfiladeiro',[-15,4,-121],'Min  /  Levem o casulo para o posto de montanha.',[21,23,-70]],
  ['lift','Devolva o bloco à muralha',[13,5,-37],'',[-24,15,14]],
  ['repair','Reforce a junta de granito',[-23,15,53]],
  ['rocket','Intercepte o drone de demolição',[9,35,-14]],
  ['echo','Procure a última patrulha',[-19,15,-51]],
  ['rescue','Transporte a patrulha até o abrigo',[17,5,-102],'',[-23,17,-131]],
  ['fight','Defenda os repetidores',[12,30,-62]],
  ['scan','Decifre a rota de Prisma',[-15,44,24],'Lia  /  Os espelhos estão convergindo sobre a Sicília.']
 ]],
 ['etna','Um rio de fogo','Com a luz concentrada sobre o Etna, um rio de magma ameaça as vilas. Ícaro precisa esfriar as frentes de lava antes de enfrentar o guardião da rede.',[
  ['echo','Ouça os sensores sísmicos',[10,32,21]],
  ['ice','Solidifique a frente de lava',[-12,5,-25]],
  ['ice','Feche a segunda fissura',[21,9,-69]],
  ['rescue','Evacue os geólogos',[-20,6,-108],'Controle  /  Nossa equipe está cercada.',[17,22,-143]],
  ['heat','Corte o braço do refletor',[-16,45,-90]],
  ['lift','Desvie o fluxo com basalto',[21,6,-67],'',[6,6,5]],
  ['scan','Examine as cinzas incandescentes',[-21,28,42]],
  ['rocket','Derrube o coletor fugitivo',[23,52,-36]],
  ['ice','Resfrie a chaminé principal',[-10,16,-87]],
  ['repair','Religue o observatório',[18,35,-128]],
  ['fight','Proteja o último sensor',[-20,21,-67],'Prisma  /  Cada hora de sombra é uma hora roubada de mim.'],
  ['fly','Suba até a janela de lançamento',[0,94,22],'Ícaro  /  A sombra. Lia, precisamos dos espelhos lunares!']
 ]],
 ['moon','O lado da sombra','No solo lunar, espelhos enterrados desde as primeiras expedições podem interromper o feixe solar. A gravidade fraca prolonga cada impulso.',[
  ['fly','Desça até o campo de pouso',[0,9,4]],
  ['echo','Rastreie o módulo lunar',[21,12,-46]],
  ['heat','Funda a crosta do módulo',[-14,6,-97]],
  ['lift','Leve a lente ao primeiro refletor',[-24,6,-143],'',[14,18,-68]],
  ['repair','Calibre o eixo leste',[22,6,9]],
  ['fight','Sobreviva à emboscada',[-21,15,53]],
  ['scan','Encontre a lente soterrada',[14,6,-24]],
  ['heat','Libere a lente do regolito',[-16,4,-73]],
  ['lift','Remonte o refletor oeste',[18,9,-125],'',[-20,21,-83]],
  ['repair','Sincronize o par de refletores',[15,33,-44]],
  ['eclipse','Teste o escudo de sombra',[-12,45,29],'Lia  /  Mantenha a posição até a sombra cobrir o núcleo.'],
  ['fight','Derrube a defesa enfraquecida',[17,9,-16]],
  ['fly','Entre na corrente solar',[0,87,-115]]
 ]],
 ['sun','O coração da luz','Na coroa solar, Prisma está construindo um corpo com a energia roubada. Lia propõe projetar uma sombra sobre a máquina e devolver a luz à Terra.',[
  ['fly','Atravesse o primeiro arco',[0,24,12]],
  ['scan','Identifique o núcleo verdadeiro',[17,36,-46]],
  ['ice','Estabilize o plasma',[-16,18,-89]],
  ['repair','Conecte o terminal lunar',[20,25,-140]],
  ['birth','Observe a materialização de Prisma',[-16,29,-70],'Prisma  /  Enfim posso sentir o calor.'],
  ['fight','Afaste Prisma do terminal',[21,36,-14]],
  ['rocket','Cancele o lançamento do emissor',[-20,22,56]],
  ['echo','Recupere a voz de Lia',[9,31,-23],'Lia  /  Agora! Trave o feixe nos refletores.'],
  ['eclipse','Projete o eclipse sobre Prisma',[-16,42,-79]],
  ['fight','Desarme o guardião na sombra',[17,23,-124]],
  ['rescue','Salve a consciência de Prisma',[-17,32,-78],'Ícaro  /  Ainda há espaço para você na Aurora.',[14,21,-14]],
  ['repair','Redistribua a energia aos continentes',[-15,32,44]],
  ['fly','Voe ao encontro da alvorada',[0,61,-88],'Lia  /  As cidades estão acendendo uma por uma. Pode voltar para casa.']
 ]]
].map(([zone,title,story,steps],index)=>({zone,title,story,index,steps:steps.map(([type,name,pos,line,dest])=>({type,name,pos,line,dest}))}))

export const bonus = [
 {title:'Contra o relógio',story:'Uma falha no relógio da Aurora fechou os portais. Atravesse oito anéis em 55 segundos.',zone:'orbit',limit:55,
  steps:Array.from({length:8},(_,i)=>({type:'fly',name:'Atravesse o portal '+(i+1),pos:[i%2?22:-22,16+i*5,30-i*24]}))},
 {title:'Turno da noite',story:'O porto apagou. Escute o rádio e salve as duas tripulações em 90 segundos com a reserva da armadura.',zone:'city',limit:90,night:true,
  steps:[{type:'echo',name:'Sintonize os barcos',pos:[0,16,14]},...[1,-1].map(x=>({type:'rescue',name:'Reboque o bote',pos:[x*18,3,-40],dest:[-x*24,6,-120]}))]},
 {title:'Arena de plasma',story:'Prisma testa duas cópias da armadura sob o Sol. Desligue ambas antes da sobrecarga.',zone:'sun',limit:100,
  steps:[1,2].map(i=>({type:'fight',name:'Vença a cópia '+i,pos:[0,24,-40*i]}))}
]
