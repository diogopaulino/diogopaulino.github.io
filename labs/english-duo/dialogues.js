import { LANGUAGES } from './lessons.js';

/*
 * Falas dos quatro encontros da história, com a mesma estrutura em todo idioma:
 * três rodadas de [fala do personagem, resposta certa, resposta fora de contexto ×2]
 * e a fala final. MEANINGS traz o português; LINES, a mesma ordem em cada idioma, uma
 * fala por linha. Em japonês, coreano e mandarim a leitura vem depois de " / ".
 */
export const MEANINGS = [
    // Nina, na plataforma
    ['Oi! Tudo bem?', 'Tudo bem, obrigado. E você?', 'A conta, por favor.', 'O trem sai às oito.',
        'Tudo ótimo! De onde você é?', 'Eu sou do Brasil.', 'É muito grande.', 'São oito horas.',
        'Que legal! Você fala nossa língua?', 'Sim, só um pouco.', 'Boa noite!', 'Com leite, por favor.',
        'Você fala muito bem!'],
    // Theo, no café
    ['Bom dia! O que você deseja?', 'Um café, por favor.', 'Eu sou do Brasil.', 'O hotel fica nesta rua.',
        'Mais alguma coisa?', 'Sim, um pão com manteiga.', 'Meu cachorro é pequeno.', 'São oito horas.',
        'Aqui está. Bom apetite!', 'Obrigado! A conta, por favor.', 'Boa noite, durma bem.', 'Onde fica a escola?',
        'Claro, já trago!'],
    // Iris, na rua
    ['Olá! Precisa de ajuda?', 'Sim, onde fica a estação?', 'Não tenho cachorro.', 'Um café, por favor.',
        'Siga em frente e vire à direita.', 'É longe?', 'É vermelho?', 'Você está feliz?',
        'Não, cinco minutos a pé.', 'Muito obrigado pela ajuda!', 'Eu adoro música.', 'O livro é grande.',
        'De nada. Boa viagem!'],
    // Leo, na praça
    ['Boa noite! Esse caderno… é meu!', 'Sim, eu encontrei no trem.', 'Sim, com leite, por favor.', 'A estação fica à direita.',
        'Muito obrigado! Você também faz música?', 'Não, mas eu adoro música.', 'Não, cinco minutos a pé.', 'A conta, por favor.',
        'Quer ouvir a última canção?', 'Sim, quero muito!', 'De nada. Boa viagem!', 'Meu cachorro é pequeno.',
        'Esta canção é para você.']
];

const LINES = {
    en: [`Hi! How are you?
I'm fine, thanks. And you?
The bill, please.
The train leaves at eight.
I'm great! Where are you from?
I'm from Brazil.
It's very big.
It's eight o'clock.
How nice! Do you speak English?
Yes, just a little.
Good night!
With milk, please.
You speak very well!`, `Good morning! What would you like?
A coffee, please.
I'm from Brazil.
The hotel is on this street.
Anything else?
Yes, some bread and butter.
My dog is small.
It's eight o'clock.
Here you are. Enjoy!
Thank you! The bill, please.
Good night, sleep well.
Where is the school?
Sure, I'll bring it right away!`, `Hello! Do you need help?
Yes, where is the station?
I don't have a dog.
A coffee, please.
Go straight and turn right.
Is it far?
Is it red?
Are you happy?
No, five minutes on foot.
Thank you very much for your help!
I love music.
The book is big.
You're welcome. Have a good trip!`, `Good evening! That notebook… it's mine!
Yes, I found it on the train.
Yes, with milk, please.
The station is on the right.
Thank you so much! Do you make music too?
No, but I love music.
No, five minutes on foot.
The bill, please.
Do you want to hear the last song?
Yes, I'd love to!
You're welcome. Have a good trip!
My dog is small.
This song is for you.`],
    es: [`¡Hola! ¿Qué tal?
Muy bien, gracias. ¿Y tú?
La cuenta, por favor.
El tren sale a las ocho.
¡Muy bien! ¿De dónde eres?
Soy de Brasil.
Es muy grande.
Son las ocho.
¡Qué bien! ¿Hablas español?
Sí, solo un poco.
¡Buenas noches!
Con leche, por favor.
¡Hablas muy bien!`, `¡Buenos días! ¿Qué desea?
Un café, por favor.
Soy de Brasil.
El hotel está en esta calle.
¿Algo más?
Sí, pan con mantequilla.
Mi perro es pequeño.
Son las ocho.
Aquí tiene. ¡Buen provecho!
¡Gracias! La cuenta, por favor.
Buenas noches, duerme bien.
¿Dónde está la escuela?
¡Claro, ahora mismo la traigo!`, `¡Hola! ¿Necesita ayuda?
Sí, ¿dónde está la estación?
No tengo perro.
Un café, por favor.
Siga recto y gire a la derecha.
¿Está lejos?
¿Es rojo?
¿Estás feliz?
No, a cinco minutos a pie.
¡Muchas gracias por su ayuda!
Me encanta la música.
El libro es grande.
De nada. ¡Buen viaje!`, `¡Buenas noches! Ese cuaderno… ¡es mío!
Sí, lo encontré en el tren.
Sí, con leche, por favor.
La estación está a la derecha.
¡Muchas gracias! ¿Tú también haces música?
No, pero me encanta la música.
No, a cinco minutos a pie.
La cuenta, por favor.
¿Quieres escuchar la última canción?
¡Sí, me encantaría!
De nada. ¡Buen viaje!
Mi perro es pequeño.
Esta canción es para ti.`],
    fr: [`Salut ! Ça va ?
Ça va bien, merci. Et toi ?
L'addition, s'il vous plaît.
Le train part à huit heures.
Très bien ! Tu viens d'où ?
Je viens du Brésil.
C'est très grand.
Il est huit heures.
Super ! Tu parles français ?
Oui, juste un peu.
Bonne nuit !
Avec du lait, s'il vous plaît.
Tu parles très bien !`, `Bonjour ! Vous désirez ?
Un café, s'il vous plaît.
Je viens du Brésil.
L'hôtel est dans cette rue.
Autre chose ?
Oui, du pain et du beurre.
Mon chien est petit.
Il est huit heures.
Voilà. Bon appétit !
Merci ! L'addition, s'il vous plaît.
Bonne nuit, dors bien.
Où est l'école ?
Bien sûr, je l'apporte tout de suite !`, `Bonjour ! Vous avez besoin d'aide ?
Oui, où est la gare ?
Je n'ai pas de chien.
Un café, s'il vous plaît.
Allez tout droit et tournez à droite.
C'est loin ?
C'est rouge ?
Tu es heureux ?
Non, cinq minutes à pied.
Merci beaucoup pour votre aide !
J'adore la musique.
Le livre est grand.
De rien. Bon voyage !`, `Bonsoir ! Ce carnet… il est à moi !
Oui, je l'ai trouvé dans le train.
Oui, avec du lait, s'il vous plaît.
La gare est à droite.
Merci beaucoup ! Tu fais aussi de la musique ?
Non, mais j'adore la musique.
Non, cinq minutes à pied.
L'addition, s'il vous plaît.
Tu veux écouter la dernière chanson ?
Oui, avec plaisir !
De rien. Bon voyage !
Mon chien est petit.
Cette chanson est pour toi.`],
    de: [`Hallo! Wie geht's?
Gut, danke. Und dir?
Die Rechnung, bitte.
Der Zug fährt um acht Uhr.
Sehr gut! Woher kommst du?
Ich komme aus Brasilien.
Es ist sehr groß.
Es ist acht Uhr.
Wie schön! Sprichst du Deutsch?
Ja, nur ein bisschen.
Gute Nacht!
Mit Milch, bitte.
Du sprichst sehr gut!`, `Guten Morgen! Was möchten Sie?
Einen Kaffee, bitte.
Ich komme aus Brasilien.
Das Hotel ist in dieser Straße.
Noch etwas?
Ja, Brot mit Butter.
Mein Hund ist klein.
Es ist acht Uhr.
Bitte schön. Guten Appetit!
Danke! Die Rechnung, bitte.
Gute Nacht, schlaf gut.
Wo ist die Schule?
Natürlich, ich bringe sie sofort!`, `Hallo! Brauchen Sie Hilfe?
Ja, wo ist der Bahnhof?
Ich habe keinen Hund.
Einen Kaffee, bitte.
Gehen Sie geradeaus und dann rechts.
Ist es weit?
Ist es rot?
Bist du glücklich?
Nein, fünf Minuten zu Fuß.
Vielen Dank für Ihre Hilfe!
Ich liebe Musik.
Das Buch ist groß.
Gern geschehen. Gute Reise!`, `Guten Abend! Das Notizbuch… das ist meins!
Ja, ich habe es im Zug gefunden.
Ja, mit Milch, bitte.
Der Bahnhof ist rechts.
Vielen Dank! Machst du auch Musik?
Nein, aber ich liebe Musik.
Nein, fünf Minuten zu Fuß.
Die Rechnung, bitte.
Möchtest du das letzte Lied hören?
Ja, sehr gern!
Gern geschehen. Gute Reise!
Mein Hund ist klein.
Dieses Lied ist für dich.`],
    it: [`Ciao! Come va?
Bene, grazie. E tu?
Il conto, per favore.
Il treno parte alle otto.
Benissimo! Di dove sei?
Sono brasiliano.
È molto grande.
Sono le otto.
Che bello! Parli italiano?
Sì, solo un po'.
Buonanotte!
Con latte, per favore.
Parli molto bene!`, `Buongiorno! Cosa desidera?
Un caffè, per favore.
Sono brasiliano.
L'albergo è in questa strada.
Qualcos'altro?
Sì, pane e burro.
Il mio cane è piccolo.
Sono le otto.
Ecco a Lei. Buon appetito!
Grazie! Il conto, per favore.
Buonanotte, dormi bene.
Dov'è la scuola?
Certo, lo porto subito!`, `Buongiorno! Ha bisogno di aiuto?
Sì, dov'è la stazione?
Non ho un cane.
Un caffè, per favore.
Vada dritto e giri a destra.
È lontano?
È rosso?
Sei felice?
No, cinque minuti a piedi.
Grazie mille per l'aiuto!
Adoro la musica.
Il libro è grande.
Prego. Buon viaggio!`, `Buonasera! Quel quaderno… è mio!
Sì, l'ho trovato sul treno.
Sì, con latte, per favore.
La stazione è a destra.
Grazie mille! Anche tu fai musica?
No, ma adoro la musica.
No, cinque minuti a piedi.
Il conto, per favore.
Vuoi ascoltare l'ultima canzone?
Sì, molto volentieri!
Prego. Buon viaggio!
Il mio cane è piccolo.
Questa canzone è per te.`],
    ja: [`こんにちは！お元気ですか？ / konnichiwa! o-genki desu ka?
元気です。あなたは？ / genki desu. anata wa?
お会計をお願いします。 / o-kaikei o onegaishimasu.
電車は八時に出ます。 / densha wa hachi-ji ni demasu.
元気です！ご出身はどちらですか？ / genki desu! go-shusshin wa dochira desu ka?
ブラジルから来ました。 / burajiru kara kimashita.
とても大きいです。 / totemo ōkii desu.
八時です。 / hachi-ji desu.
いいですね！日本語を話しますか？ / ii desu ne! nihongo o hanashimasu ka?
はい、少しだけ。 / hai, sukoshi dake.
おやすみなさい！ / oyasuminasai!
ミルクをお願いします。 / miruku o onegaishimasu.
とても上手ですね！ / totemo jōzu desu ne!`, `おはようございます！ご注文は？ / ohayō gozaimasu! go-chūmon wa?
コーヒーをお願いします。 / kōhī o onegaishimasu.
ブラジルから来ました。 / burajiru kara kimashita.
ホテルはこの通りにあります。 / hoteru wa kono tōri ni arimasu.
ほかに何かいりますか？ / hoka ni nani ka irimasu ka?
はい、パンとバターをください。 / hai, pan to batā o kudasai.
私の犬は小さいです。 / watashi no inu wa chiisai desu.
八時です。 / hachi-ji desu.
どうぞ。ごゆっくり！ / dōzo. go-yukkuri!
ありがとう！お会計をお願いします。 / arigatō! o-kaikei o onegaishimasu.
おやすみなさい。 / oyasuminasai.
学校はどこですか？ / gakkō wa doko desu ka?
はい、すぐお持ちします！ / hai, sugu o-mochi shimasu!`, `こんにちは！お困りですか？ / konnichiwa! o-komari desu ka?
はい、駅はどこですか？ / hai, eki wa doko desu ka?
犬は飼っていません。 / inu wa katte imasen.
コーヒーをお願いします。 / kōhī o onegaishimasu.
まっすぐ行って、右に曲がってください。 / massugu itte, migi ni magatte kudasai.
遠いですか？ / tōi desu ka?
赤いですか？ / akai desu ka?
幸せですか？ / shiawase desu ka?
いいえ、歩いて五分です。 / iie, aruite go-fun desu.
どうもありがとうございます！ / dōmo arigatō gozaimasu!
音楽が大好きです。 / ongaku ga daisuki desu.
本は大きいです。 / hon wa ōkii desu.
どういたしまして。良い旅を！ / dō itashimashite. yoi tabi o!`, `こんばんは！そのノートは…私のです！ / konbanwa! sono nōto wa… watashi no desu!
はい、電車で見つけました。 / hai, densha de mitsukemashita.
はい、ミルクをお願いします。 / hai, miruku o onegaishimasu.
駅は右にあります。 / eki wa migi ni arimasu.
どうもありがとう！あなたも音楽をしますか？ / dōmo arigatō! anata mo ongaku o shimasu ka?
いいえ、でも音楽が大好きです。 / iie, demo ongaku ga daisuki desu.
いいえ、歩いて五分です。 / iie, aruite go-fun desu.
お会計をお願いします。 / o-kaikei o onegaishimasu.
最後の歌を聞きたいですか？ / saigo no uta o kikitai desu ka?
はい、ぜひ！ / hai, zehi!
どういたしまして。良い旅を！ / dō itashimashite. yoi tabi o!
私の犬は小さいです。 / watashi no inu wa chiisai desu.
この歌はあなたのためです。 / kono uta wa anata no tame desu.`],
    ko: [`안녕하세요! 잘 지내세요? / annyeonghaseyo! jal jinaeseyo?
네, 잘 지내요. 당신은요? / ne, jal jinaeyo. dangsineunyo?
계산서 주세요. / gyesanseo juseyo.
기차는 여덟 시에 떠나요. / gichaneun yeodeol sie tteonayo.
아주 좋아요! 어디에서 왔어요? / aju joayo! eodieseo wasseoyo?
브라질에서 왔어요. / beurajireseo wasseoyo.
정말 커요. / jeongmal keoyo.
여덟 시예요. / yeodeol siyeyo.
멋져요! 한국어 할 줄 알아요? / meotjyeoyo! hangugeo hal jul arayo?
네, 조금만요. / ne, jogeummanyo.
안녕히 주무세요! / annyeonghi jumuseyo!
우유 넣어 주세요. / uyu neoeo juseyo.
정말 잘하시네요! / jeongmal jalhasineyo!`, `안녕하세요! 뭐 드릴까요? / annyeonghaseyo! mwo deurilkkayo?
커피 한 잔 주세요. / keopi han jan juseyo.
브라질에서 왔어요. / beurajireseo wasseoyo.
호텔은 이 거리에 있어요. / hotereun i georie isseoyo.
더 필요한 거 있으세요? / deo piryohan geo isseuseyo?
네, 빵하고 버터 주세요. / ne, ppanghago beoteo juseyo.
제 강아지는 작아요. / je gangajineun jagayo.
여덟 시예요. / yeodeol siyeyo.
여기 있어요. 맛있게 드세요! / yeogi isseoyo. masitge deuseyo!
감사합니다! 계산서 주세요. / gamsahamnida! gyesanseo juseyo.
안녕히 주무세요. / annyeonghi jumuseyo.
학교가 어디예요? / hakgyoga eodiyeyo?
네, 바로 가져올게요! / ne, baro gajyeoolgeyo!`, `안녕하세요! 도움이 필요하세요? / annyeonghaseyo! doumi piryohaseyo?
네, 역이 어디예요? / ne, yeogi eodiyeyo?
저는 강아지가 없어요. / jeoneun gangajiga eopseoyo.
커피 한 잔 주세요. / keopi han jan juseyo.
쭉 가서 오른쪽으로 도세요. / jjuk gaseo oreunjjogeuro doseyo.
멀어요? / meoreoyo?
빨간색이에요? / ppalgansaegieyo?
행복해요? / haengbokaeyo?
아니요, 걸어서 오 분이에요. / aniyo, georeoseo o bunieyo.
도와주셔서 정말 감사합니다! / dowajusyeoseo jeongmal gamsahamnida!
저는 음악을 정말 좋아해요. / jeoneun eumageul jeongmal joahaeyo.
책이 커요. / chaegi keoyo.
천만에요. 좋은 여행 되세요! / cheonmaneyo. joeun yeohaeng doeseyo!`, `안녕하세요! 그 공책… 제 거예요! / annyeonghaseyo! geu gongchaek… je geoyeyo!
네, 기차에서 찾았어요. / ne, gichaeseo chajasseoyo.
네, 우유 넣어 주세요. / ne, uyu neoeo juseyo.
역은 오른쪽에 있어요. / yeogeun oreunjjoge isseoyo.
정말 감사합니다! 음악도 하세요? / jeongmal gamsahamnida! eumakdo haseyo?
아니요, 하지만 음악을 정말 좋아해요. / aniyo, hajiman eumageul jeongmal joahaeyo.
아니요, 걸어서 오 분이에요. / aniyo, georeoseo o bunieyo.
계산서 주세요. / gyesanseo juseyo.
마지막 노래 들어 볼래요? / majimak norae deureo bollaeyo?
네, 정말 듣고 싶어요! / ne, jeongmal deutgo sipeoyo!
천만에요. 좋은 여행 되세요! / cheonmaneyo. joeun yeohaeng doeseyo!
제 강아지는 작아요. / je gangajineun jagayo.
이 노래는 당신을 위한 거예요. / i noraeneun dangsineul wihan geoyeyo.`],
    zh: [`你好！你好吗？ / nǐ hǎo! nǐ hǎo ma?
我很好，谢谢。你呢？ / wǒ hěn hǎo, xièxie. nǐ ne?
请给我账单。 / qǐng gěi wǒ zhàngdān.
火车八点出发。 / huǒchē bā diǎn chūfā.
很好！你是哪里人？ / hěn hǎo! nǐ shì nǎlǐ rén?
我是巴西人。 / wǒ shì bāxī rén.
很大。 / hěn dà.
现在八点。 / xiànzài bā diǎn.
太好了！你会说中文吗？ / tài hǎo le! nǐ huì shuō zhōngwén ma?
会一点。 / huì yìdiǎn.
晚安！ / wǎn'ān!
请加牛奶。 / qǐng jiā niúnǎi.
你说得很好！ / nǐ shuō de hěn hǎo!`, `早上好！你想要什么？ / zǎoshang hǎo! nǐ xiǎng yào shénme?
请给我一杯咖啡。 / qǐng gěi wǒ yì bēi kāfēi.
我是巴西人。 / wǒ shì bāxī rén.
酒店在这条街上。 / jiǔdiàn zài zhè tiáo jiē shang.
还要别的吗？ / hái yào bié de ma?
要，面包和黄油。 / yào, miànbāo hé huángyóu.
我的狗很小。 / wǒ de gǒu hěn xiǎo.
现在八点。 / xiànzài bā diǎn.
给你。请慢用！ / gěi nǐ. qǐng màn yòng!
谢谢！请给我账单。 / xièxie! qǐng gěi wǒ zhàngdān.
晚安，好好睡觉。 / wǎn'ān, hǎohǎo shuìjiào.
学校在哪里？ / xuéxiào zài nǎlǐ?
好的，马上来！ / hǎo de, mǎshàng lái!`, `你好！你需要帮助吗？ / nǐ hǎo! nǐ xūyào bāngzhù ma?
是的，火车站在哪里？ / shì de, huǒchēzhàn zài nǎlǐ?
我没有狗。 / wǒ méiyǒu gǒu.
请给我一杯咖啡。 / qǐng gěi wǒ yì bēi kāfēi.
一直走，然后右转。 / yìzhí zǒu, ránhòu yòu zhuǎn.
远吗？ / yuǎn ma?
是红色的吗？ / shì hóngsè de ma?
你开心吗？ / nǐ kāixīn ma?
不远，走路五分钟。 / bù yuǎn, zǒulù wǔ fēnzhōng.
非常谢谢你的帮助！ / fēicháng xièxie nǐ de bāngzhù!
我很喜欢音乐。 / wǒ hěn xǐhuan yīnyuè.
书很大。 / shū hěn dà.
不客气。一路平安！ / bú kèqi. yílù píng'ān!`, `晚上好！这个笔记本……是我的！ / wǎnshang hǎo! zhège bǐjìběn… shì wǒ de!
是的，我在火车上找到的。 / shì de, wǒ zài huǒchē shang zhǎodào de.
好的，请加牛奶。 / hǎo de, qǐng jiā niúnǎi.
火车站在右边。 / huǒchēzhàn zài yòubian.
非常感谢！你也做音乐吗？ / fēicháng gǎnxiè! nǐ yě zuò yīnyuè ma?
不，但是我很喜欢音乐。 / bù, dànshì wǒ hěn xǐhuan yīnyuè.
不远，走路五分钟。 / bù yuǎn, zǒulù wǔ fēnzhōng.
请给我账单。 / qǐng gěi wǒ zhàngdān.
你想听最后一首歌吗？ / nǐ xiǎng tīng zuìhòu yì shǒu gē ma?
想，我很想听！ / xiǎng, wǒ hěn xiǎng tīng!
不客气。一路平安！ / bú kèqi. yílù píng'ān!
我的狗很小。 / wǒ de gǒu hěn xiǎo.
这首歌送给你。 / zhè shǒu gē sòng gěi nǐ.`]
};

/** Encontro pronto para a cena: rodadas com opções marcadas e a fala final. */
export function dialogue(lang, index) {
    const local = (text) => (lang === 'en' && LANGUAGES.en.accent === 'us' ? text.replace('The bill', 'The check') : text);
    const lines = LINES[lang][index].split('\n').map((line, i) => {
        const [text, roman = ''] = line.split(' / ');
        return { text: local(text), roman, pt: MEANINGS[index][i] };
    });
    const turns = [0, 4, 8].map((at) => ({ ask: lines[at], answer: lines[at + 1], options: lines.slice(at + 1, at + 4) }));
    return { turns, end: lines[12] };
}
