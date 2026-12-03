// Volumes do jogador na API (user_settings), sem deixar o servidor atrapalhar a
// tela. Quem manda enquanto o jogador mexe é o valor LOCAL (state/audio.js):
// a mudança vale na hora, o envio espera ele parar de mexer e um pedido só sai
// depois que o anterior voltou. O que ainda não chegou ao servidor fica guardado
// (por conta) e é reenviado na próxima abertura das opções; até lá, uma leitura
// do servidor nunca passa por cima desse valor.

import { apiFetch, getAuthData } from "./api.js";
import { getSfxVolume, getMusicVolume, setSfxVolume, setMusicVolume } from "./audio.js";

const DEBOUNCE_MS = 500;
const FIELDS = ["music_volume", "sfx_volume"];

const storageKey = () => `reprogrammed.pendingSettings.${getAuthData()?.user?.id ?? "anon"}`;

let timer = null;
let sending = null;      // envio em andamento (promessa), um por vez
let revision = 0;        // sobe a cada mudança local
const changedAt = {};    // campo -> revisão da última mudança

function readPending() {
    try {
        return JSON.parse(localStorage.getItem(storageKey())) || {};
    } catch (error) {
        return {};
    }
}

function writePending(pending) {
    try {
        if (Object.keys(pending).length) {
            localStorage.setItem(storageKey(), JSON.stringify(pending));
        } else {
            localStorage.removeItem(storageKey());
        }
    } catch (error) {
        // Sem localStorage: o volume ainda vale nesta sessão.
    }
}

function applyVolume(field, value) {
    (field === "music_volume" ? setMusicVolume : setSfxVolume)(value);
}

// Síncrono: é o que a tela mostra ao abrir, sem esperar a rede.
export function localSettings() {
    return {
        music_volume: Math.round(getMusicVolume() * 100),
        sfx_volume: Math.round(getSfxVolume() * 100)
    };
}

// Muda na hora e agenda o envio. `onResult(ok)` roda quando o envio termina.
export function changeSetting(field, value, onResult) {
    revision += 1;
    changedAt[field] = revision;
    applyVolume(field, value);
    writePending({ ...readPending(), [field]: value });
    clearTimeout(timer);
    timer = setTimeout(() => flushSettings().then((ok) => onResult?.(ok)), DEBOUNCE_MS);
}

// Envia o que falta. Devolve false se o servidor não recebeu (fica guardado).
export async function flushSettings() {
    clearTimeout(timer);
    if (sending) {
        await sending;
    }
    const batch = readPending();
    if (!Object.keys(batch).length) {
        return true;
    }
    // Outra chamada pode ter começado a enviar enquanto esta esperava.
    if (sending) {
        return flushSettings();
    }
    sending = apiFetch("/game/settings", { method: "PATCH", body: batch })
        .then(() => {
            // Só sai da fila o que não mudou durante o envio.
            const rest = readPending();
            Object.keys(batch).forEach((field) => {
                if (rest[field] === batch[field]) delete rest[field];
            });
            writePending(rest);
            return true;
        })
        .catch(() => false)
        .finally(() => { sending = null; });
    return sending;
}

// Busca no servidor (o jogador pode ter mexido em outro computador). Campo
// mexido aqui durante a espera, ou ainda não enviado, fica como está.
export async function syncSettings() {
    const startedAt = revision;
    if (!(await flushSettings())) {
        return false;
    }
    let remote;
    try {
        remote = (await apiFetch("/game/settings"))?.settings;
    } catch (error) {
        return false;
    }
    const pending = readPending();
    FIELDS.forEach((field) => {
        const value = Number(remote?.[field]);
        const touched = field in pending || (changedAt[field] ?? 0) > startedAt;
        if (!touched && value >= 1 && value <= 100) {
            applyVolume(field, value);
        }
    });
    return true;
}
