// Progresso do jogador — o estado que sobrevive ao fechar o jogo.
//
// Modelo estilo Resident Evil: o que vale é o último SAVE. O jogador resolve
// puzzles à vontade, mas se sair sem passar pelo computador de salvamento, os
// puzzles resolvidos depois do último save voltam a ser pedidos.
//
// O save carrega tudo que é estado de JOGO: a sala, os puzzles resolvidos, o HP
// da Artemis e o inventário. Os dois últimos moram em state/vitals.js e
// state/inventory.js — aqui só entram e saem do snapshot, para não haver dois
// donos da mesma verdade.
//
// O que NÃO passa por aqui: tentativas, acertos e a dificuldade adaptativa da
// IA. Isso é registro de aprendizagem, é gravado no momento em que acontece e
// nunca é revertido por um load — senão o jogador zeraria a dificuldade só
// saindo e voltando do jogo.
//
// Grava em dois lugares: na API (fonte da verdade, por usuário) e no
// localStorage (espelho, para o jogo continuar salvando se o backend cair).

import { apiFetch, getAuthData } from "./api.js";
import { getHp, applySavedHp, adoptChapter, resetVitals } from "./vitals.js";
import { snapshotInventory, applyInventory, resetInventory } from "./inventory.js";

// Um espelho POR CONTA: compartilhado, quem entrasse com outra conta no mesmo
// navegador veria o CONTINUAR (e o save) da conta anterior.
const LEGACY_SAVE_KEY = "reprogrammed.save";
const saveKey = () => `reprogrammed.save.${getAuthData()?.user?.id ?? "anon"}`;

// Onde um jogo novo começa (a intro leva para cá).
export const FIRST_SCENE = "cap1-porao";

// --- Estado da sessão (some ao dar F5; só o save é durável) ---
let currentScene = FIRST_SCENE;
let solved = new Set();

// Jogo novo: zera TUDO que é estado de jogo. Vida e itens inclusive — senão a
// partida nova começaria com o HP e a mochila da anterior.
export function startNewGame() {
    currentScene = FIRST_SCENE;
    solved = new Set();
    resetVitals();
    resetInventory();
}

// Começar um CAPÍTULO pela seleção do menu: o save passa a ser o começo dele.
// Zera como um jogo novo (puzzles, HP) e entra com o inventário de quem chega
// ali (as melhorias dos capítulos anteriores, ver data/chapters.js). Quem
// chama grava em seguida, para o CONTINUAR já apontar para cá.
export function startFromChapter(sceneKey, inventory) {
    currentScene = sceneKey;
    solved = new Set();
    resetVitals();
    applyInventory(inventory);
}

export function enterScene(sceneKey) {
    if (sceneKey) {
        currentScene = sceneKey;
    }
}

export function markSolved(puzzleId) {
    if (puzzleId) {
        solved.add(puzzleId);
    }
}

export function isSolved(puzzleId) {
    return Boolean(puzzleId) && solved.has(puzzleId);
}

export function snapshot() {
    return {
        scene: currentScene,
        solvedPuzzles: [...solved],
        hp: getHp(),
        inventory: snapshotInventory()
    };
}

// Retrato da sala na ENTRADA (puzzles resolvidos e inventário), para a morte
// reiniciar a sala do jeito que ela estava: o que foi resolvido ou gasto lá
// dentro volta. Não toca na sala atual nem no HP (a derrota cura sozinha), e
// não é save: nada aqui vai para a API.
export function roomEntryState() {
    return { solvedPuzzles: [...solved], inventory: snapshotInventory() };
}

export function restoreRoomEntry(state) {
    if (!state) return;
    solved = new Set(state.solvedPuzzles);
    applyInventory(state.inventory);
}

export function applySnapshot(data) {
    currentScene = data?.scene || FIRST_SCENE;
    solved = new Set(Array.isArray(data?.solvedPuzzles) ? data.solvedPuzzles : []);
    applySavedHp(data?.hp);
    applyInventory(data?.inventory);
    // Retomar não é progredir: o capítulo do save é adotado sem disparar a cura
    // de troca de capítulo, que apagaria o HP recém-restaurado.
    adoptChapter(currentScene);
}

// --- Espelho local ---

function readLocalSave() {
    try {
        // Espelho antigo, de antes de ser por conta: passa para a conta que entrou.
        const legacy = localStorage.getItem(LEGACY_SAVE_KEY);
        if (legacy !== null) {
            if (localStorage.getItem(saveKey()) === null) localStorage.setItem(saveKey(), legacy);
            localStorage.removeItem(LEGACY_SAVE_KEY);
        }
        const raw = JSON.parse(localStorage.getItem(saveKey()));
        return raw?.scene ? raw : null;
    } catch (error) {
        return null;
    }
}

function writeLocalSave(data) {
    try {
        localStorage.setItem(saveKey(), JSON.stringify(data));
    } catch (error) {
        // Sem localStorage (aba anônima, cota cheia): o save remoto ainda vale.
    }
}

// --- API pública do save ---

// Grava o estado atual. O espelho local é escrito primeiro, para o save
// sobreviver mesmo se a API falhar; o retorno diz se o remoto entrou.
export async function save() {
    const data = snapshot();
    writeLocalSave({ ...data, savedAt: new Date().toISOString() });

    try {
        await apiFetch("/game/progress", { method: "PUT", body: data });
        return { ok: true, remote: true };
    } catch (error) {
        return { ok: true, remote: false, error: error.message };
    }
}

// Carrega o save e já aplica na sessão. Prefere o remoto; cai no local se a
// API não responder. Devolve null quando não há save nenhum.
export async function load() {
    let data = null;

    try {
        data = (await apiFetch("/game/progress"))?.progress ?? null;
    } catch (error) {
        data = null;
    }

    if (!data) {
        data = readLocalSave();
    }

    if (!data) {
        return null;
    }

    applySnapshot(data);
    return snapshot();
}

// Só olha o espelho local: é síncrono, e o menu precisa decidir na hora se
// mostra CONTINUAR. Um save remoto sem espelho local aparece assim que o
// jogador tenta continuar.
export function hasLocalSave() {
    return Boolean(readLocalSave());
}

// Traz o save do SERVIDOR para o espelho local. O menu decide CONTINUAR/INICIAR
// pelo espelho (é instantâneo), então sem isto uma aba anônima ou outro
// computador mostrava INICIAR para quem já tem save — e o jogo novo ainda
// sobrescreveria o save remoto no primeiro checkpoint. Só troca o espelho
// quando o remoto é mais novo: um local mais novo é save que não chegou à API.
// Devolve true se o espelho mudou.
export async function syncRemoteSave() {
    let remote = null;
    try {
        remote = (await apiFetch("/game/progress"))?.progress ?? null;
    } catch (error) {
        return false;
    }
    if (!remote?.scene) return false;

    const local = readLocalSave();
    const newer = !local || !local.savedAt || !remote.savedAt
        || new Date(remote.savedAt) > new Date(local.savedAt);
    if (!newer) return false;

    writeLocalSave(remote);
    return true;
}

// Sala do save local, sem aplicar nada (o menu usa para deduzir capítulos já
// vencidos por quem jogou antes da seleção de capítulos existir).
export function localSaveScene() {
    return readLocalSave()?.scene ?? null;
}

// CONTINUAR do menu: carrega SÍNCRONO do espelho local e aplica na sessão. O menu
// só mostra CONTINUAR quando há save local (hasLocalSave), então este é o caminho
// certo — e evita travar esperando a API do Render (que dorme). Devolve o snapshot
// aplicado, ou null se não houver espelho local.
export function loadLocal() {
    const data = readLocalSave();
    if (!data) {
        return null;
    }
    applySnapshot(data);
    return snapshot();
}

// Zera o save: apaga no servidor e no espelho local, e devolve a sessão ao
// começo. NÃO toca no perfil de aprendizado — tentativas e dificuldade
// adaptativa são registro de aprendizagem, não estado de jogo.
export async function reset() {
    clearLocalSave();
    startNewGame();

    try {
        await apiFetch("/game/progress", { method: "DELETE" });
        return { ok: true, remote: true };
    } catch (error) {
        return { ok: true, remote: false, error: error.message };
    }
}

export function clearLocalSave() {
    try {
        localStorage.removeItem(saveKey());
    } catch (error) {
        // Nada a fazer: sem localStorage não havia espelho para limpar.
    }
}
