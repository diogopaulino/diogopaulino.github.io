/**
 * O que se vende na orla e por quanto, em reais inteiros.
 *
 * FONTES
 *   - Quiosque de lanches: itens e preços publicados por um quiosque da orla (canal 5, dez. 2026):
 *     chopp 10 / 17 / 14, smash 32, smash com cheddar e bacon 40, isca de frango com fritas 89.
 *     Os itens que só aparecem na tabela de réveillon foram trazidos para o preço normal pela
 *     mesma razão dos que têm os dois preços (÷ 1,3) — ESTIMATIVA.
 *   - Carrinhos de Santos, faixa publicada pela imprensa da região: pastel 12 a 18, água de coco
 *     8 a 12, drinque 18 a 30. Aqui fica o meio da faixa.
 * ESTIMATIVA: milho, sorvete, churros, mate, sucos do ambulante, açaí, porções do carrinho e cerveja em lata.
 *
 * `use`   gesto e o que aparece na mão · `energy` fôlego de volta (0–1) e vida (%)
 * `power` minutos de treino rendendo mais · `drunk` quanto a bebida sobe
 */
const item = (name, price, use, energy, extra = {}) => ({ name, price, use, energy, ...extra });

const coconut = item('Água de coco', 10, 'coco', 0.35);
const water = item('Água', 5, 'garrafa', 0.2);
const soda = item('Refrigerante lata', 8, 'lata', 0.15);
const beer = item('Cerveja lata', 10, 'lata', 0.05, { drunk: 0.22 });

export const MENUS = {
    quiosque: { name: 'Lanches e porções', items: [
        item('Smash burger', 32, 'lanche', 0.6, { power: 3 }), item('Smash cheddar bacon', 40, 'lanche', 0.75, { power: 4 }),
        item('Smash salada', 36, 'lanche', 0.7, { power: 4 }), item('Chicken burger', 40, 'lanche', 0.7, { power: 4 }),
        item('Batata frita', 45, 'porcao', 0.55, { power: 2 }), item('Isca de frango com fritas', 89, 'porcao', 1, { power: 6 }),
        item('Isca de peixe', 70, 'porcao', 0.95, { power: 6 }), item('Camarão empanado', 78, 'porcao', 1, { power: 6 }),
        item('Chopp lager', 10, 'chopp', 0.05, { drunk: 0.25 }), item('Chopp de vinho', 14, 'chopp', 0.05, { drunk: 0.3 }),
        item('Caipirinha', 27, 'copo', 0.05, { drunk: 0.4 }), coconut, item('Suco', 10, 'copo', 0.25), soda, water
    ] },
    cocos: { name: 'Coco e sucos', items: [
        coconut, item('Coco para levar 500 ml', 14, 'garrafa', 0.45), item('Suco de laranja', 12, 'copo', 0.3), item('Vitamina de frutas', 16, 'copo', 0.4, { power: 2 }),
        item('Açaí 300 ml', 20, 'tigela', 0.55, { power: 3 }), water, soda
    ] },
    coco: { name: 'Coco gelado', items: [coconut, item('Coco para levar 500 ml', 14, 'garrafa', 0.45), water] },
    milho: { name: 'Milho verde', items: [
        item('Milho na espiga', 12, 'espiga', 0.35, { power: 2 }), item('Milho no prato', 15, 'prato', 0.4, { power: 2 }), item('Pamonha doce', 14, 'pamonha', 0.45, { power: 2 }), item('Curau', 12, 'tigela', 0.35, { power: 1 })
    ] },
    pastel: { name: 'Pastel e porções', items: [
        item('Pastel de queijo', 15, 'pastel', 0.45, { power: 2 }), item('Pastel de carne', 15, 'pastel', 0.45, { power: 2 }), item('Pastel de camarão', 18, 'pastel', 0.5, { power: 3 }),
        item('Pastel de palmito', 16, 'pastel', 0.45, { power: 2 }), item('Porção de fritas', 38, 'porcao', 0.6, { power: 2 }), item('Caldo de cana', 12, 'copo', 0.3), beer, soda, water
    ] },
    bebida: { name: 'Batidas e drinques', items: [
        item('Caipirinha de limão', 25, 'copo', 0.05, { drunk: 0.4 }), item('Caipirinha de morango', 28, 'copo', 0.05, { drunk: 0.4 }), item('Batida de coco', 25, 'copo', 0.08, { drunk: 0.35 }),
        item('Batida de maracujá', 25, 'copo', 0.08, { drunk: 0.35 }), beer, coconut, soda, water
    ] },
    sorvete: { name: 'Sorvetes', items: [
        item('Picolé de limão', 7, 'picole', 0.15), item('Picolé de chocolate', 9, 'picole', 0.18), item('Casquinha', 12, 'casquinha', 0.25), item('Geladinho', 5, 'geladinho', 0.12)
    ] },
    churros: { name: 'Churros', items: [
        item('Churro de doce de leite', 10, 'churro', 0.3, { power: 1 }), item('Churro de chocolate', 10, 'churro', 0.3, { power: 1 }), item('Porção de mini churros', 22, 'porcao', 0.5, { power: 2 })
    ] },
    mate: { name: 'Mate e sucos', items: [
        item('Mate com limão', 8, 'copo', 0.25), item('Suco de abacaxi com hortelã', 12, 'copo', 0.3), item('Suco de limão', 9, 'copo', 0.25), water
    ] }
};
