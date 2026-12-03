// Música de fundo. Uso:
//   - no `preload` da cena: `Music.preload(scene)`;
//   - onde a faixa deve tocar: `Music.play(scene, "cap1")`.
//
// O SoundManager do Phaser é GLOBAL (criado pelo Game, não pela cena), então a
// faixa atravessa as trocas de cena sozinha — é por isso que a música começa na
// `IntroScene` e continua pelas salas do capítulo sem reiniciar. O `play` é
// IDEMPOTENTE: chamar de novo com a mesma faixa não recomeça a música (o
// `BaseRoomScene` chama a cada sala justamente para cobrir quem entrou pelo
// CONTINUAR, sem passar pela intro).
//
// O volume vem do slider de MÚSICA da OptionsScene (state/audio.js).

import { getMusicVolume } from "../state/audio";
import menuUrl from "../assets/audio/music/menu.mp3";
import cap1Url from "../assets/audio/music/cap1_subsolo.mp3";
import cap2Url from "../assets/audio/music/cap2_terreo.mp3";
import cap3Url from "../assets/audio/music/cap3_nucleo.mp3";
import bossUrl from "../assets/audio/music/boss.mp3";
import adaUrl from "../assets/audio/music/ada.mp3";

const TRACKS = {
    menu: { key: "music-menu", url: menuUrl },   // menu principal
    cap1: { key: "music-cap1", url: cap1Url },   // capítulo 1 (subsolo)
    cap2: { key: "music-cap2", url: cap2Url },   // capítulo 2 (térreo)
    cap3: { key: "music-cap3", url: cap3Url },   // capítulo 3 (núcleo)
    boss: { key: "music-boss", url: bossUrl },   // embate com o boss de capítulo
    // Luta final. O começo (calmo) toca uma vez só e o fim baixinho nunca toca:
    // chegando em `loop.end`, volta para `loop.start` (segundos, medidos onde a
    // música se repete). Trocou o arquivo, meça de novo.
    ada: { key: "music-ada", url: adaUrl, loop: { start: 72.435, end: 148.747 } }
};

const LOOP_MARKER = "loop";

// Volta para o MEIO da faixa em vez do começo. O Phaser agenda a próxima volta
// com antecedência e conta o tempo a partir do zero do marcador; por isso o
// `loopTime` é recuado pelo tanto que a volta pula. Sem Web Audio, a faixa
// só repete inteira.
function loopFromMiddle(sound, { start, end }) {
    sound.addMarker({ name: LOOP_MARKER, start: 0, duration: end, config: { loop: true, volume: getMusicVolume() } });
    if (!sound.createAndStartLoopBufferSource) {
        return;
    }
    sound.createAndStartLoopBufferSource = function () {
        const when = this.getLoopTime();
        this.loopTime = when - start;
        this.loopSource = this.createBufferSource();
        this.loopSource.playbackRate.setValueAtTime(this.totalRate, 0);
        this.loopSource.start(Math.max(0, when), start, end - start);
    };
}

let current = null;       // Phaser.Sound em execução (ou pausada).
let currentName = null;
let previousName = null;  // faixa trocada por um tema temporário (ver playTheme).

const Music = {
    // Carrega UMA faixa (as músicas têm alguns MB — o menu não deve baixar a do
    // capítulo antes de abrir, nem vice-versa).
    preload(scene, name) {
        const track = TRACKS[name];
        if (track && !scene.cache.audio.exists(track.key)) {
            scene.load.audio(track.key, track.url);
        }
    },

    play(scene, name) {
        const track = TRACKS[name];
        if (!track || !scene?.sound || !scene.cache.audio.exists(track.key)) {
            return;
        }

        // Mesma faixa já no ar: não reinicia (só destrava se estava pausada).
        if (currentName === name && current) {
            if (current.isPaused) {
                current.resume();
            }
            return;
        }

        Music.stop();
        current = scene.sound.add(track.key, { loop: true, volume: getMusicVolume() });
        currentName = name;
        const marker = track.loop ? LOOP_MARKER : "";
        if (track.loop) {
            loopFromMiddle(current, track.loop);
        }

        // O navegador só libera áudio depois da PRIMEIRA interação do usuário, e o
        // menu é a primeira tela — o contexto costuma estar travado ali. Em vez de
        // perder o play, espera o Phaser destravar (no 1º clique/tecla) e só então
        // toca. O guard `current === pending` evita que uma faixa já trocada (ex.:
        // clicou INICIAR antes de destravar) volte a tocar por cima da nova.
        if (scene.sound.locked) {
            const pending = current;
            scene.sound.once("unlocked", () => {
                if (current === pending) {
                    pending.play(marker);
                }
            });
            return;
        }

        current.play(marker);
    },

    // Tema TEMPORÁRIO (o do boss): toca por cima, lembrando qual faixa estava no
    // ar para o `restore` devolver depois. Assim a BattleScene não precisa saber
    // em que capítulo está — no capítulo 2 volta para a faixa do capítulo 2.
    playTheme(scene, name) {
        if (currentName !== name) {
            previousName = currentName;
        }
        Music.play(scene, name);
    },

    // Fim do tema temporário: devolve a faixa anterior (recomeçando do zero — o
    // embate é longo demais para valer guardar a posição). Sem faixa anterior,
    // apenas silencia, para o tema do boss não vazar para fora do combate.
    restore(scene) {
        const back = previousName;
        previousName = null;

        if (back) {
            Music.play(scene, back);
        } else {
            Music.stop();
        }
    },

    stop() {
        if (!current) {
            return;
        }
        current.stop();
        current.destroy();
        current = null;
        currentName = null;
    },

    // Chamada pela OptionsScene quando o slider de MÚSICA muda, para o ajuste
    // valer na faixa que já está tocando.
    applyVolume() {
        current?.setVolume(getMusicVolume());
    }
};

export default Music;
