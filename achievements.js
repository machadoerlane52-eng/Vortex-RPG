// =================================
// VORTEX RPG - SISTEMA DE CONQUISTAS
// =================================

import { addPoints } from "./attributes.js";

const COMPLETED_KEY = "vortex:achievements";
const KILLS_KEY = "vortex:kills";

const isLog = (id) => /_(log|wood|stem|hyphae)$/.test(id);
const isOneOf = (...ids) => (id) => ids.includes(id);

// LISTA DE CONQUISTAS
// type "item"      -> ganha ao ter o item no inventário (test recebe o id do item)
// type "dimension" -> ganha ao entrar na dimensão
// type "level"     -> ganha ao chegar no nível de XP
// type "kill"      -> ganha por abates (tratado em registerKill)
// points           -> pontos de atributo concedidos
export const ACHIEVEMENTS = [
    {
        id: "first_wood",
        name: "Primeira Madeira",
        description: "Consiga madeira pela primeira vez.",
        points: 1,
        type: "item",
        test: isLog
    },
    {
        id: "first_stone",
        name: "Idade da Pedra",
        description: "Consiga pedra lascada.",
        points: 1,
        type: "item",
        test: isOneOf("minecraft:cobblestone", "minecraft:cobbled_deepslate")
    },
    {
        id: "first_iron",
        name: "Primeiro Ferro",
        description: "Consiga ferro pela primeira vez.",
        points: 1,
        type: "item",
        test: isOneOf("minecraft:raw_iron", "minecraft:iron_ingot")
    },
    {
        id: "first_gold",
        name: "Corrida do Ouro",
        description: "Consiga ouro pela primeira vez.",
        points: 1,
        type: "item",
        test: isOneOf("minecraft:raw_gold", "minecraft:gold_ingot")
    },
    {
        id: "first_diamond",
        name: "O Brilho Azul",
        description: "Consiga seu primeiro diamante.",
        points: 2,
        type: "item",
        test: isOneOf("minecraft:diamond")
    },
    {
        id: "first_netherite",
        name: "Forjado no Inferno",
        description: "Consiga um lingote de netherita.",
        points: 3,
        type: "item",
        test: isOneOf("minecraft:netherite_ingot")
    },
    {
        id: "first_mob",
        name: "Primeira Caçada",
        description: "Derrote sua primeira criatura.",
        points: 1,
        type: "kill"
    },
    {
        id: "mob_hunter",
        name: "Caçador",
        description: "Derrote 25 criaturas.",
        points: 2,
        type: "kill"
    },
    {
        id: "first_nether",
        name: "Bem-vindo ao Nether",
        description: "Entre no Nether.",
        points: 2,
        type: "dimension",
        dimension: "minecraft:the_nether"
    },
    {
        id: "first_end",
        name: "O Fim?",
        description: "Entre no End.",
        points: 3,
        type: "dimension",
        dimension: "minecraft:the_end"
    },
    {
        id: "dragon_slayer",
        name: "Matador de Dragões",
        description: "Derrote o Ender Dragon.",
        points: 5,
        type: "kill"
    },
    {
        id: "level_10",
        name: "Aprendiz",
        description: "Chegue ao nível 10 de experiência.",
        points: 1,
        type: "level",
        level: 10
    },
    {
        id: "level_30",
        name: "Mestre",
        description: "Chegue ao nível 30 de experiência.",
        points: 2,
        type: "level",
        level: 30
    }
];

// Consulta as conquistas concluídas
export function getCompletedAchievements(player) {
    const saved = player.getDynamicProperty(COMPLETED_KEY);

    if (typeof saved !== "string") {
        return [];
    }

    try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

// Conclui uma conquista e entrega os pontos
export function completeAchievement(player, achievementId) {
    const achievement = ACHIEVEMENTS.find((item) => item.id === achievementId);

    if (!achievement) {
        return false;
    }

    const completed = getCompletedAchievements(player);

    // Impede receber a mesma recompensa duas vezes
    if (completed.includes(achievementId)) {
        return false;
    }

    completed.push(achievementId);
    player.setDynamicProperty(COMPLETED_KEY, JSON.stringify(completed));

    addPoints(player, achievement.points);

    player.sendMessage("§6§lCONQUISTA DESBLOQUEADA!");
    player.sendMessage(`§e${achievement.name}`);
    player.sendMessage(`§7${achievement.description}`);
    player.sendMessage(`§a+${achievement.points} ponto(s) de atributo!`);

    try {
        player.playSound("random.levelup");
    } catch {
        // som é opcional
    }

    return true;
}

// Verifica conquistas por inventário, dimensão e nível (chamado a cada ~1 s)
export function checkAchievements(player) {
    const completed = getCompletedAchievements(player);
    const pending = ACHIEVEMENTS.filter((item) => !completed.includes(item.id));

    if (pending.length === 0) return;

    // Dimensão
    const dimensionId = player.dimension.id;

    for (const achievement of pending) {
        if (achievement.type === "dimension" && achievement.dimension === dimensionId) {
            completeAchievement(player, achievement.id);
        }
    }

    // Nível de experiência
    const level = player.level;

    if (typeof level === "number") {
        for (const achievement of pending) {
            if (achievement.type === "level" && level >= achievement.level) {
                completeAchievement(player, achievement.id);
            }
        }
    }

    // Itens no inventário
    const itemAchievements = pending.filter((item) => item.type === "item");

    if (itemAchievements.length === 0) return;

    const container = player.getComponent("minecraft:inventory")?.container;

    if (!container) return;

    for (let slot = 0; slot < container.size; slot++) {
        const item = container.getItem(slot);

        if (!item) continue;

        for (const achievement of itemAchievements) {
            if (achievement.test(item.typeId)) {
                completeAchievement(player, achievement.id);
            }
        }
    }
}

// Registra um abate feito pelo jogador
export function registerKill(player, deadTypeId) {
    if (deadTypeId === "minecraft:player") return;

    const kills = (Number(player.getDynamicProperty(KILLS_KEY)) || 0) + 1;
    player.setDynamicProperty(KILLS_KEY, kills);

    completeAchievement(player, "first_mob");

    if (kills >= 25) {
        completeAchievement(player, "mob_hunter");
    }

    if (deadTypeId === "minecraft:ender_dragon") {
        completeAchievement(player, "dragon_slayer");
    }
}
