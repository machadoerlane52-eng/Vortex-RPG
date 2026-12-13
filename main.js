// =================================
// VORTEX RPG - PRINCIPAL
// =================================

import { world, system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason } from "@minecraft/server-ui";

import {
    ATTRIBUTES,
    getAttributes,
    upgradeAttribute,
    applyAttributeEffects,
    applyHungerResistance
} from "./attributes.js";

import {
    ACHIEVEMENTS,
    getCompletedAchievements,
    checkAchievements,
    registerKill
} from "./achievements.js";

const BOOK_KEY = "vortex:book_given";

// =================================
// UTILIDADES
// =================================

// Mostra um formulário e tenta de novo se o jogador estiver com o chat/HUD aberto
async function showForm(form, player) {
    for (let attempt = 0; attempt < 10; attempt++) {
        const response = await form.show(player);

        if (
            response.canceled &&
            response.cancelationReason === FormCancelationReason.UserBusy
        ) {
            await system.waitTicks(10);
            continue;
        }

        return response;
    }

    return { canceled: true };
}

// =================================
// TELAS DO MENU
// Cada tela devolve o nome da próxima tela (ou null para fechar)
// =================================

async function screenMain(player) {
    const stats = getAttributes(player);

    const form = new ActionFormData()
        .title("§l§6VORTEX RPG")
        .body(
            `§fPontos disponíveis: §a${stats.points}\n\n` +
            "§7Bem-vindo ao seu sistema de evolução!"
        )
        .button("§l§bMeu Perfil\n§r§7Consultar atributos")
        .button("§l§aAtributos\n§r§7Distribuir pontos")
        .button("§l§eConquistas\n§r§7Consultar progresso");

    const response = await showForm(form, player);

    if (response.canceled) return null;

    if (response.selection === 0) return "profile";
    if (response.selection === 1) return "attributes";
    if (response.selection === 2) return "achievements";

    return null;
}

async function screenProfile(player) {
    const stats = getAttributes(player);
    const completed = getCompletedAchievements(player);

    let body =
        `§fPontos disponíveis: §a${stats.points}\n` +
        `§fConquistas: §e${completed.length}§7/${ACHIEVEMENTS.length}\n\n`;

    for (const attribute of ATTRIBUTES) {
        body += `${attribute.color}${attribute.name}: §f${stats[attribute.id]}§7/${attribute.max}\n`;
    }

    const form = new ActionFormData()
        .title("§l§bSEU PERFIL")
        .body(body)
        .button("Voltar");

    const response = await showForm(form, player);

    if (response.canceled) return null;

    return "main";
}

async function screenAttributes(player) {
    const stats = getAttributes(player);

    const form = new ActionFormData()
        .title("§l§aATRIBUTOS")
        .body(
            `§fPontos disponíveis: §a${stats.points}\n\n` +
            "§7Selecione um atributo para investir 1 ponto."
        );

    for (const attribute of ATTRIBUTES) {
        form.button(
            `${attribute.color}§l${attribute.name} §r§7Nv ${stats[attribute.id]}/${attribute.max}\n` +
            `§8${attribute.desc}`
        );
    }

    form.button("Voltar");

    const response = await showForm(form, player);

    if (response.canceled) return null;

    if (response.selection === ATTRIBUTES.length) return "main";

    const selected = ATTRIBUTES[response.selection];

    if (!selected) return null;

    const result = upgradeAttribute(player, selected.id);

    if (result === "ok") {
        player.sendMessage(`§aVocê aumentou ${selected.color}${selected.name}§a em 1 ponto!`);
    } else if (result === "no_points") {
        player.sendMessage("§cVocê não possui pontos disponíveis!");
    } else if (result === "max") {
        player.sendMessage(`§e${selected.name} já está no nível máximo!`);
    }

    return "attributes";
}

async function screenAchievements(player) {
    const completed = getCompletedAchievements(player);

    let body = "";

    for (const achievement of ACHIEVEMENTS) {
        const unlocked = completed.includes(achievement.id);

        body +=
            `${unlocked ? "§a✔" : "§7✘"} ${achievement.name} §6(+${achievement.points})\n` +
            `§8${achievement.description}\n\n`;
    }

    const form = new ActionFormData()
        .title("§l§eCONQUISTAS")
        .body(body || "Nenhuma conquista cadastrada.")
        .button("Voltar");

    const response = await showForm(form, player);

    if (response.canceled) return null;

    return "main";
}

const SCREENS = {
    main: screenMain,
    profile: screenProfile,
    attributes: screenAttributes,
    achievements: screenAchievements
};

// Evita abrir dois menus ao mesmo tempo para o mesmo jogador
const openMenus = new Set();

async function openVortexMenu(player) {
    if (openMenus.has(player.id)) return;

    openMenus.add(player.id);

    try {
        let screen = "main";

        while (screen) {
            screen = await SCREENS[screen](player);
        }
    } finally {
        openMenus.delete(player.id);
    }
}

// =================================
// ABRIR COM LIVRO
// =================================

world.afterEvents.itemUse.subscribe((event) => {
    if (event.itemStack.typeId !== "minecraft:book") return;

    openVortexMenu(event.source).catch((error) => {
        console.warn(`Erro no livro Vortex: ${error}`);
    });
});

// =================================
// ABATES (conquistas de combate)
// =================================

world.afterEvents.entityDie.subscribe((event) => {
    try {
        const killer = event.damageSource.damagingEntity;

        if (killer?.typeId !== "minecraft:player") return;

        const player = world.getAllPlayers().find((item) => item.id === killer.id);

        if (!player) return;

        registerKill(player, event.deadEntity.typeId);
    } catch (error) {
        console.warn(`Erro ao registrar abate: ${error}`);
    }
});

// =================================
// ENTRADA NO MUNDO / RENASCIMENTO
// =================================

world.afterEvents.playerSpawn.subscribe((event) => {
    const player = event.player;

    applyAttributeEffects(player);

    if (!event.initialSpawn) return;

    player.sendMessage("§6§l[VORTEX RPG]");
    player.sendMessage("§eSeu sistema de evolução está preparado!");
    player.sendMessage("§bUse um livro normal para abrir o menu de evolução!");

    // O livro é entregue apenas uma vez por jogador
    if (!player.getDynamicProperty(BOOK_KEY)) {
        player.runCommand("give @s minecraft:book 1");
        player.setDynamicProperty(BOOK_KEY, true);
    }
});

// =================================
// LOOP PRINCIPAL (a cada 1 segundo)
// =================================

let seconds = 0;

system.runInterval(() => {
    seconds++;

    for (const player of world.getAllPlayers()) {
        try {
            checkAchievements(player);

            // Efeitos dos atributos: a cada 3 segundos
            if (seconds % 3 === 0) {
                applyAttributeEffects(player);
            }

            // Resistência à fome: a cada 20 segundos
            if (seconds % 20 === 0) {
                applyHungerResistance(player);
            }
        } catch (error) {
            console.warn(`Erro no loop Vortex: ${error}`);
        }
    }
}, 20);

console.warn("Vortex RPG iniciado!");
