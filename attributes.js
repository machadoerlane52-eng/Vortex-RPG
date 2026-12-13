// =================================
// VORTEX RPG - SISTEMA DE ATRIBUTOS
// =================================

const DATA_KEY = "vortex:attributes";

// Duração (em ticks) de cada aplicação dos efeitos. Eles são renovados
// periodicamente pelo main.js, então nunca chegam a acabar.
const EFFECT_DURATION = 120;

// LISTA DE ATRIBUTOS
// max  = nível máximo
// desc = texto mostrado no menu
export const ATTRIBUTES = [
    { id: "health",     name: "Vida",        color: "§c", max: 5, desc: "+2 corações por nível" },
    { id: "strength",   name: "Força",       color: "§6", max: 2, desc: "Mais dano corpo a corpo" },
    { id: "speed",      name: "Velocidade",  color: "§b", max: 3, desc: "+20% de velocidade por nível" },
    { id: "mining",     name: "Mineração",   color: "§e", max: 5, desc: "+20% ao quebrar blocos por nível" },
    { id: "defense",    name: "Defesa",      color: "§7", max: 3, desc: "-20% de dano recebido por nível" },
    { id: "resistance", name: "Resistência", color: "§d", max: 5, desc: "Resiste à fome com o tempo" }
];

function defaultAttributes() {
    const base = { points: 0 };
    for (const attribute of ATTRIBUTES) {
        base[attribute.id] = 0;
    }
    return base;
}

// Nível do atributo, respeitando o máximo
function levelOf(stats, id) {
    const attribute = ATTRIBUTES.find((item) => item.id === id);
    if (!attribute) return 0;
    return Math.min(stats[id] ?? 0, attribute.max);
}

// Carrega os atributos salvos do jogador
export function getAttributes(player) {
    const base = defaultAttributes();
    const saved = player.getDynamicProperty(DATA_KEY);

    if (typeof saved !== "string") {
        return base;
    }

    try {
        const parsed = JSON.parse(saved);

        for (const key of Object.keys(base)) {
            const value = Number(parsed[key]);
            base[key] = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
        }

        return base;
    } catch {
        return base;
    }
}

// Salva os atributos
export function saveAttributes(player, attributes) {
    player.setDynamicProperty(DATA_KEY, JSON.stringify(attributes));
}

// Adiciona pontos disponíveis ao jogador
export function addPoints(player, amount = 1) {
    const attributes = getAttributes(player);
    attributes.points += amount;
    saveAttributes(player, attributes);
    return attributes;
}

// Investe 1 ponto em um atributo.
// Retorna: "ok" | "no_points" | "max" | "invalid"
export function upgradeAttribute(player, id) {
    const definition = ATTRIBUTES.find((item) => item.id === id);
    if (!definition) return "invalid";

    const attributes = getAttributes(player);

    if (attributes.points <= 0) return "no_points";
    if (attributes[id] >= definition.max) return "max";

    attributes[id] += 1;
    attributes.points -= 1;

    saveAttributes(player, attributes);
    applyAttributeEffects(player);

    return "ok";
}

// =================================
// EFEITOS DOS ATRIBUTOS NO JOGO
// =================================

function giveEffect(player, effect, level) {
    if (level <= 0) return;

    try {
        player.addEffect(effect, EFFECT_DURATION, {
            amplifier: level - 1,
            showParticles: false
        });
    } catch (error) {
        console.warn(`Vortex: falha ao aplicar ${effect}: ${error}`);
    }
}

// Aplica os efeitos contínuos (chamado a cada ~3 segundos)
export function applyAttributeEffects(player) {
    const stats = getAttributes(player);

    giveEffect(player, "health_boost", levelOf(stats, "health"));
    giveEffect(player, "strength",     levelOf(stats, "strength"));
    giveEffect(player, "speed",        levelOf(stats, "speed"));
    giveEffect(player, "haste",        levelOf(stats, "mining"));
    giveEffect(player, "resistance",   levelOf(stats, "defense"));
}

// Resistência: devolve um pouco de fome periodicamente (chamado a cada ~20 s)
export function applyHungerResistance(player) {
    const stats = getAttributes(player);
    const level = levelOf(stats, "resistance");

    if (level <= 0) return;

    try {
        player.addEffect("saturation", 1, {
            amplifier: level - 1,
            showParticles: false
        });
    } catch (error) {
        console.warn(`Vortex: falha ao aplicar saturation: ${error}`);
    }
}
