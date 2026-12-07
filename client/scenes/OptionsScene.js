import Phaser from "phaser";
import { localSettings, changeSetting, flushSettings, syncSettings } from "../state/settings";
import Sfx from "../ui/Sfx";
import Music from "../ui/Music";
import { showMenuVideo, hideMenuVideo, syncMenuVideo } from "../ui/MenuVideo";
import {
    SUBTITLE_SPEEDS, SUBTITLE_SIZES,
    getSubtitleSpeed, getSubtitleSize, setSubtitleSpeed, setSubtitleSize
} from "../state/subtitles";
import { HUD_SIZES, getHudSize, setHudSize } from "../state/hud";
import keyboardLetters from "../assets/icons/keys/keyboard-letters.png";
import keyboardExtras from "../assets/icons/keys/keyboard-extras.png";
// Cartão da artista da animação do menu, reduzido para 400x213 (1:1 na tela;
// o original, para o site, é o susane_ramos.jpg).
import creditSusane from "../assets/images/creditos/susane_ramos_jogo.png";

const WIDTH = 1280;
const HEIGHT = 720;
const TABS = ["Tela", "Controles", "Áudio", "Legenda", "Créditos"];

// Sheet "Keyboard Letters and Symbols": grid 8 colunas x 14 linhas de 16x16px.
// Linhas 0-6 = glifo branco, linhas 7-13 repetem em azul-claro (não usadas aqui).
// Frame = linha * 8 + coluna.
const KEY_SHEET_COLS = 8;
const KEY_FRAME = {
    A: 2 * KEY_SHEET_COLS + 0,
    D: 2 * KEY_SHEET_COLS + 3,
    E: 2 * KEY_SHEET_COLS + 4,
    F: 2 * KEY_SHEET_COLS + 5,
    I: 3 * KEY_SHEET_COLS + 0,
    P: 3 * KEY_SHEET_COLS + 7,
    R: 4 * KEY_SHEET_COLS + 1,
    S: 4 * KEY_SHEET_COLS + 2,
    W: 4 * KEY_SHEET_COLS + 6
};

// Sheet "Keyboard Extras": grid 4 colunas x 8 linhas de 32x16px (teclas largas:
// TAB, ESC, SHIFT, ENTER, SPACE, etc). Linhas 0-3 = glifo branco (usadas aqui).
const EXTRA_SHEET_COLS = 4;
const EXTRA_FRAME = {
    SHIFT: 1 * EXTRA_SHEET_COLS + 0
};
const MIN_VOLUME = 1;
const MAX_VOLUME = 100;
const POINTER_CURSOR = "url('../assets/cursors/pointer.png'), pointer";
const DEFAULT_CURSOR = "url('../assets/cursors/default.png'), auto";
const VOLUME_TRACK_X = 92;
const VOLUME_TRACK_WIDTH = 366;
const SUBTITLE_PREVIEW = "Assim vão aparecer as falas. Ajuste até ficar confortável de ler.";

export default class OptionsScene extends Phaser.Scene {
    constructor() {
        super("options-scene");
    }

    preload() {
        this.load.spritesheet("key-letters", keyboardLetters, { frameWidth: 16, frameHeight: 16 });
        this.load.spritesheet("key-extras", keyboardExtras, { frameWidth: 32, frameHeight: 16 });
        this.load.image("credit-susane", creditSusane);
        // Carrega os SFX para tocar uma amostra ao mexer no slider de efeitos.
        Sfx.preload(this);
    }

    create(data) {
        // `returnTo` é a cena que reabre no VOLTAR (o menu de pausa, quando as
        // opções são abertas durante o jogo). Sem ele, volta ao menu principal.
        this.returnTo = data?.returnTo ?? null;
        this.activeTab = "Tela";
        this.tabButtons = [];
        // O volume que já está valendo, sem esperar o servidor.
        this.settings = localSettings();
        this.volumeDrag = null;
        this.settingsMessage = "";

        // Aberta por cima de uma sala pausada (via pausa), esta cena precisa
        // renderizar acima dela — as salas vêm depois na lista do main.js.
        this.scene.bringToTop();

        this.drawBackground();
        this.drawHeader();
        this.drawTabs();
        this.drawPanel();
        this.renderTabContent();
        this.loadSettings();
        this.wireVolumeDrag();
        // Saiu antes de o envio agendado sair: manda já.
        this.events.once("shutdown", () => flushSettings());

        const onEnterFullscreen = () => {
            this.lockEscapeKey();
            refreshDisplayTab();
        };
        const onLeaveFullscreen = () => {
            this.unlockEscapeKey();
            refreshDisplayTab();
        };
        const refreshDisplayTab = () => {
            if (this.sys.isActive() && this.activeTab === "Tela") {
                this.renderTabContent();
            }
        };
        this.scale.on("enterfullscreen", onEnterFullscreen);
        this.scale.on("leavefullscreen", onLeaveFullscreen);
        this.events.once("shutdown", () => {
            this.scale.off("enterfullscreen", onEnterFullscreen);
            this.scale.off("leavefullscreen", onLeaveFullscreen);
        });
    }

    // Impede que um toque em ESC saia da tela cheia (Chrome/Edge).
    // O navegador passa a entregar o ESC ao jogo; para sair, segure ESC.
    lockEscapeKey() {
        if (navigator.keyboard?.lock) {
            navigator.keyboard.lock(["Escape"]).catch(() => {});
        }
    }

    unlockEscapeKey() {
        navigator.keyboard?.unlock?.();
    }

    update() {
        if (this.overMenuVideo) syncMenuVideo(this.game.canvas);
    }

    drawBackground() {
        // Aberta pelo menu principal: a animação do menu continua atrás,
        // desfocada (ui/MenuVideo), como na seleção de capítulos. Aberta pela
        // pausa, durante o jogo, fica o fundo preto de sempre.
        this.overMenuVideo = !this.returnTo;
        if (this.overMenuVideo) {
            this.cameras.main.setBackgroundColor("rgba(0,0,0,0)");
            showMenuVideo(this.game.canvas, { dim: true });
            this.events.once("shutdown", () => hideMenuVideo());
            // Mesma plaqueta escura do status do menu atrás do título.
            this.add.rectangle(WIDTH / 2, 45, 300, 54, 0x0b0b0b, 0.82).setStrokeStyle(2, 0x7a7a7a, 0.7);
            return;
        }
        this.cameras.main.setBackgroundColor("#050505");

        const background = this.add.graphics();
        background.fillStyle(0x050505, 1);
        background.fillRect(0, 0, WIDTH, HEIGHT);

        background.lineStyle(2, 0xf7f7f7, 0.45);
        background.lineBetween(0, 88, WIDTH, 88);
        background.lineBetween(0, 630, WIDTH, 630);
    }

    drawHeader() {
        this.add.text(WIDTH / 2, 45, "- OPÇÕES -", {
            fontFamily: "VCR",
            fontSize: "34px",
            color: "#f7f7f7"
        }).setOrigin(0.5);

        const backButton = this.add.container(112, 45);
        const backBox = this.add.rectangle(0, 0, 158, 46, 0x0b0b0b, 0.92)
            .setStrokeStyle(2, 0x7a7a7a, 0.9);
        const backText = this.add.text(0, 0, "VOLTAR", {
            fontFamily: "VCR",
            fontSize: "20px",
            color: "#f7f7f7"
        }).setOrigin(0.5);
        const hitArea = this.add.rectangle(0, 0, 158, 46, 0xffffff, 0.001).setOrigin(0.5);

        backButton.add([backBox, backText, hitArea]);
        backButton.setSize(158, 46);
        hitArea.setInteractive();
        hitArea.on("pointerover", () => backBox.setFillStyle(0x2a2a2a, 1));
        hitArea.on("pointerout", () => backBox.setFillStyle(0x0b0b0b, 0.92));
        hitArea.on("pointerdown", () => this.goBack());
    }

    goBack() {
        // Aberta pelo menu de pausa (que ficou dormindo com a sala pausada por
        // baixo): acorda a pausa em vez de largar o jogador no menu principal.
        if (this.returnTo && this.scene.isSleeping(this.returnTo)) {
            this.scene.stop();
            this.scene.wake(this.returnTo);
            return;
        }

        this.scene.start("game-scene");
    }

    drawTabs() {
        // Cinco abas centradas no painel (largura 164, passo 180).
        const startX = WIDTH / 2 - 180 * (TABS.length - 1) / 2;
        const spacing = 180;

        TABS.forEach((tabName, index) => {
            const button = this.add.container(startX + spacing * index, 138);
            const box = this.add.rectangle(0, 0, 164, 52, 0x0b0b0b, 0.9)
                .setStrokeStyle(2, 0x7a7a7a, 1);
            const label = this.add.text(0, 1, tabName.toUpperCase(), {
                fontFamily: "VCR",
                fontSize: "19px",
                color: "#f7f7f7"
            }).setOrigin(0.5);
            const hitArea = this.add.rectangle(0, 0, 164, 52, 0xffffff, 0.001).setOrigin(0.5);

            button.tabName = tabName;
            button.box = box;
            button.add([box, label, hitArea]);
            button.setSize(164, 52);
            hitArea.setInteractive();
            hitArea.on("pointerdown", () => {
                this.activeTab = tabName;
                this.updateTabButtons();
                this.renderTabContent();
            });

            this.tabButtons.push(button);
        });

        this.updateTabButtons();
    }

    drawPanel() {
        this.panel = this.add.container(WIDTH / 2, 380);
        const outer = this.add.rectangle(0, 0, 820, 386, 0x7a7a7a, 0.14)
            .setStrokeStyle(3, 0x7a7a7a, 0.78);
        const inner = this.add.rectangle(0, 0, 784, 350, 0x0b0b0b, 0.84)
            .setStrokeStyle(2, 0x000000, 0.95);

        this.panel.add([outer, inner]);
        this.panelContent = this.add.container(0, 0);
        this.panel.add(this.panelContent);
    }

    updateTabButtons() {
        this.tabButtons.forEach((button) => {
            const isActive = button.tabName === this.activeTab;
            button.box.setFillStyle(isActive ? 0x2a2a2a : 0x0b0b0b, isActive ? 1 : 0.9);
            button.box.setStrokeStyle(2, isActive ? 0xf7f7f7 : 0x7a7a7a, 1);
        });
    }

    renderTabContent() {
        this.previewTimer?.remove();
        this.previewTimer = null;
        this.panelContent.removeAll(true);

        if (this.activeTab === "Tela") {
            this.renderDisplayTab();
            return;
        }

        if (this.activeTab === "Áudio") {
            this.renderAudioTab();
            return;
        }

        if (this.activeTab === "Controles") {
            this.renderControlsTab();
            return;
        }

        if (this.activeTab === "Legenda") {
            this.renderSubtitleTab();
            return;
        }

        if (this.activeTab === "Créditos") {
            this.renderCreditsTab();
        }
    }

    // CRÉDITOS: em destaque, a artista da animação da Artemis que abre o jogo
    // (o cartão dela, como ela enviou), e embaixo a autoria do jogo. O cartão
    // vem no tamanho exato da tela para não borrar com o pixelArt.
    renderCreditsTab() {
        const c = this.panelContent;
        const cardX = -170;
        const cardY = -12;

        // Moldura de módulo: sombra dura deslocada, borda ciano e cantos rosa.
        c.add(this.add.rectangle(cardX + 8, cardY + 8, 416, 229, 0x000000, 0.6));
        c.add(this.add.rectangle(cardX, cardY, 416, 229, 0x0c0c12, 1).setStrokeStyle(3, 0x4ad6ff, 1));
        c.add(this.add.image(cardX, cardY, "credit-susane"));
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => {
            c.add(this.add.rectangle(cardX + sx * 208, cardY + sy * 114, 8, 8, 0xff6fb5, 1));
        });

        const col = 70;
        const text = (y, value, size, color) => c.add(this.add.text(col, y, value, {
            fontFamily: "VCR",
            fontSize: `${size}px`,
            color,
            wordWrap: { width: 300 }
        }).setOrigin(0, 0.5));

        text(-118, "ANIMAÇÃO DO MENU", 16, "#4ad6ff");
        c.add(this.add.rectangle(col, -100, 46, 2, 0x8a63d2, 1).setOrigin(0, 0.5));
        c.add(this.add.rectangle(col + 50, -100, 10, 2, 0xff6fb5, 1).setOrigin(0, 0.5));
        text(-70, "SUSANE RAMOS", 30, "#f7f7f7");
        text(-38, "GAME ANIMATION / MOTION DESIGN", 14, "#b48cff");
        text(-18, "GRAPHIC DESIGN", 14, "#b48cff");
        text(30, "A Artemis segurando o cubo na tela inicial, e a mesma animação no site do jogo.", 15, "#c9cede");
        text(86, "susane.ramos.profissional@gmail.com", 14, "#4ad6ff");

        c.add(this.add.rectangle(0, 128, 720, 2, 0x5b6178, 0.8));
        c.add(this.add.text(0, 150, "JOGO :: VITOR FONGARO E RYAN RAMOS  -  TCC", {
            fontFamily: "VCR",
            fontSize: "15px",
            color: "#d9d9d9"
        }).setOrigin(0.5));
    }

    // Velocidade e tamanho das falas (DialogueBox), salvos no navegador
    // (state/subtitles.js). A prévia embaixo digita uma fala com o ajuste atual.
    renderSubtitleTab() {
        this.renderChoiceRow("VELOCIDADE", -122, SUBTITLE_SPEEDS, getSubtitleSpeed().id, (id) => {
            setSubtitleSpeed(id);
            this.renderTabContent();
        });
        this.renderChoiceRow("TAMANHO", -30, SUBTITLE_SIZES, getSubtitleSize().id, (id) => {
            setSubtitleSize(id);
            this.renderTabContent();
        });
        this.renderSubtitlePreview();
    }

    renderChoiceRow(labelText, y, options, selectedId, onPick) {
        this.panelContent.add(this.add.text(-350, y - 26, labelText, {
            fontFamily: "VCR",
            fontSize: "18px",
            color: "#d9d9d9"
        }).setOrigin(0, 0.5));

        const gap = 12;
        const width = (700 - gap * (options.length - 1)) / options.length;
        options.forEach((option, index) => {
            const x = -350 + width / 2 + index * (width + gap);
            const selected = option.id === selectedId;
            const box = this.add.rectangle(x, y + 14, width, 44, selected ? 0xf7f7f7 : 0x111111, 1)
                .setStrokeStyle(2, selected ? 0xf7f7f7 : 0x7a7a7a, 1);
            const label = this.add.text(x, y + 15, option.label, {
                fontFamily: "VCR",
                fontSize: "18px",
                color: selected ? "#111111" : "#f7f7f7"
            }).setOrigin(0.5);
            const hitArea = this.add.rectangle(x, y + 14, width, 44, 0xffffff, 0.001)
                .setInteractive({ cursor: POINTER_CURSOR });
            if (!selected) {
                hitArea.on("pointerover", () => box.setFillStyle(0x2a2a2a, 1));
                hitArea.on("pointerout", () => box.setFillStyle(0x111111, 1));
            }
            hitArea.on("pointerdown", () => {
                Sfx.play(this, "select");
                onPick(option.id);
            });
            this.panelContent.add([box, label, hitArea]);
        });
    }

    renderSubtitlePreview() {
        const size = getSubtitleSize();
        const delay = getSubtitleSpeed().delay;
        const top = 46;
        const height = 112;

        const box = this.add.graphics();
        box.fillStyle(0x05060a, 0.92).fillRect(-350, top, 700, height);
        box.lineStyle(2, 0x4ad6ff, 0.8).strokeRect(-350, top, 700, height);
        const speaker = this.add.text(-334, top + 8, "COSMO", {
            fontFamily: "VCR",
            fontSize: `${size.speaker}px`,
            color: "#4ad6ff"
        });
        const body = this.add.text(-334, top + 14 + size.speaker, "", {
            fontFamily: "VCR",
            fontSize: `${size.body}px`,
            color: "#e7e9f2",
            wordWrap: { width: 668 }
        });
        this.panelContent.add([box, speaker, body]);

        if (delay <= 0) {
            body.setText(SUBTITLE_PREVIEW);
            return;
        }
        // Digita a prévia e recomeça depois de uma pausa, para dar tempo de comparar.
        let i = 0;
        const pauseTicks = Math.ceil(1400 / delay);
        this.previewTimer = this.time.addEvent({
            delay,
            loop: true,
            callback: () => {
                i += 1;
                if (i > SUBTITLE_PREVIEW.length + pauseTicks) {
                    i = 0;
                }
                body.setText(SUBTITLE_PREVIEW.slice(0, i));
            }
        });
    }

    renderDisplayTab() {
        this.panelContent.add(this.add.text(0, -128, "MODO DE EXIBIÇÃO", {
            fontFamily: "VCR",
            fontSize: "20px",
            color: "#d9d9d9"
        }).setOrigin(0.5));

        const isFullscreen = this.scale.isFullscreen;
        const fullscreenButton = this.add.container(0, -66);
        const box = this.add.rectangle(0, 0, 330, 70, isFullscreen ? 0xf7f7f7 : 0x111111, 1)
            .setStrokeStyle(3, 0xf7f7f7, 0.95);
        const label = this.add.text(0, 1, "TELA CHEIA", {
            fontFamily: "VCR",
            fontSize: "26px",
            color: isFullscreen ? "#111111" : "#f7f7f7"
        }).setOrigin(0.5);
        const hitArea = this.add.rectangle(0, 0, 330, 70, 0xffffff, 0.001).setOrigin(0.5);

        fullscreenButton.add([box, label, hitArea]);
        fullscreenButton.setSize(330, 70);
        hitArea.setInteractive();
        hitArea.on("pointerover", () => box.setFillStyle(isFullscreen ? 0xd9d9d9 : 0x2a2a2a, 1));
        hitArea.on("pointerout", () => box.setFillStyle(isFullscreen ? 0xf7f7f7 : 0x111111, 1));
        hitArea.on("pointerdown", () => this.toggleFullscreen());

        this.panelContent.add(fullscreenButton);

        // HP, avisos, prompts [E] e o HUD da batalha (state/hud.js). As falas
        // têm o próprio tamanho, na aba LEGENDA.
        this.renderChoiceRow("TAMANHO DO HUD", 58, HUD_SIZES, getHudSize().id, (id) => {
            setHudSize(id);
            this.renderTabContent();
        });
        this.panelContent.add(this.add.text(0, 132, "vale a partir da próxima sala ou batalha", {
            fontFamily: "VCR",
            fontSize: "15px",
            color: "#7a8099"
        }).setOrigin(0.5));
    }

    renderControlsTab() {
        // Duas colunas: movimento à esquerda, ações à direita — usa a largura
        // toda do painel em vez de empilhar tudo colado na borda esquerda.
        // CORRER fica com o movimento (é movimento), o que também deixa as duas
        // colunas com 5 linhas — com 6 de um lado a última passava do painel.
        const movementBindings = [
            { texture: "key-letters", frame: KEY_FRAME.W, action: "CIMA" },
            { texture: "key-letters", frame: KEY_FRAME.A, action: "ESQUERDA" },
            { texture: "key-letters", frame: KEY_FRAME.S, action: "BAIXO" },
            { texture: "key-letters", frame: KEY_FRAME.D, action: "DIREITA" },
            { texture: "key-extras", frame: EXTRA_FRAME.SHIFT, action: "CORRER", wide: true }
        ];

        const actionBindings = [
            { texture: "key-letters", frame: KEY_FRAME.E, action: "INTERAGIR" },
            { texture: "key-letters", frame: KEY_FRAME.R, action: "REPROGRAMAR REMOTO" },
            { texture: "key-letters", frame: KEY_FRAME.F, action: "GOLPEAR" },
            { texture: "key-letters", frame: KEY_FRAME.I, action: "INVENTÁRIO" },
            { texture: "key-letters", frame: KEY_FRAME.P, action: "PULAR DIÁLOGO" }
        ];

        // As linhas das duas colunas se alinham: o startY sai da coluna MAIS
        // LONGA, então a mais curta só termina antes. Espaçamento de 62 para as
        // 5 ações caberem nos 350px de altura do painel.
        const rowSpacing = 62;
        const linhas = Math.max(movementBindings.length, actionBindings.length);
        const startY = -((linhas - 1) * rowSpacing) / 2 + 8;

        // -312/-250: o SHIFT tem o dobro da largura e encostava no rótulo no
        // offset antigo (-300/-256).
        this.renderBindingColumn(movementBindings, -312, -250, startY, rowSpacing);
        this.renderBindingColumn(actionBindings, 70, 145, startY, rowSpacing);
    }

    renderBindingColumn(bindings, iconX, labelX, startY, rowSpacing) {
        bindings.forEach((binding, index) => {
            const y = startY + rowSpacing * index;
            this.panelContent.add(this.createKeyCap(iconX, y, binding.texture, binding.frame, binding.wide));
            this.panelContent.add(this.add.text(labelX, y, binding.action, {
                fontFamily: "VCR",
                fontSize: "22px",
                color: "#d9d9d9"
            }).setOrigin(0, 0.5));
        });
    }

    // Teclas normais (key-letters) são quadradas; teclas largas (key-extras,
    // ex. SHIFT) mantêm a mesma altura mas ficam com o dobro da largura.
    createKeyCap(x, y, texture, frame, wide = false) {
        const height = 48;
        const width = wide ? height * 2 : height;
        return this.add.image(x, y, texture, frame).setDisplaySize(width, height);
    }

    renderAudioTab() {
        this.createVolumeControl("MÚSICA", "music_volume", -50);
        this.createVolumeControl("EFEITOS SONOROS", "sfx_volume", 55);

        this.settingsText = this.add.text(0, 128, this.settingsMessage, {
            fontFamily: "VCR",
            fontSize: "16px",
            color: "#d9d9d9"
        }).setOrigin(0.5);
        this.panelContent.add(this.settingsText);
    }

    // O arraste é da CENA, não da faixa do slider: o ponteiro pode sair dela
    // sem o volume travar.
    wireVolumeDrag() {
        const stop = () => {
            if (!this.volumeDrag) return;
            this.volumeDrag = null;
            this.game.canvas.style.cursor = DEFAULT_CURSOR;
        };
        this.input.on("pointermove", (pointer) => {
            if (!this.volumeDrag) return;
            if (pointer.isDown) this.volumeDrag(pointer);
            else stop();
        });
        this.input.on("pointerup", stop);
        this.input.on("pointerupoutside", stop);
    }

    createVolumeControl(labelText, field, y) {
        const control = this.add.container(0, y);
        const label = this.add.text(-350, 0, labelText, {
            fontFamily: "VCR",
            fontSize: "18px",
            color: "#d9d9d9"
        }).setOrigin(0, 0.5);
        const minusButton = this.createVolumeButton(-120, 0, "−", () => {
            this.setVolume(field, this.settings[field] - 1);
        });
        const track = this.add.rectangle(
            VOLUME_TRACK_X,
            0,
            VOLUME_TRACK_WIDTH,
            18,
            0x111111,
            1
        ).setStrokeStyle(2, 0x7a7a7a, 1);
        const fill = this.add.rectangle(
            VOLUME_TRACK_X - VOLUME_TRACK_WIDTH / 2,
            0,
            0,
            12,
            0xf7f7f7,
            1
        ).setOrigin(0, 0.5);
        const hitArea = this.add.rectangle(
            VOLUME_TRACK_X,
            0,
            VOLUME_TRACK_WIDTH,
            42,
            0xffffff,
            0.001
        ).setInteractive({ cursor: POINTER_CURSOR });
        const valueText = this.add.text(305, 0, String(this.settings[field]), {
            fontFamily: "VCR",
            fontSize: "20px",
            color: "#f7f7f7"
        }).setOrigin(0.5);
        const plusButton = this.createVolumeButton(350, 0, "+", () => {
            this.setVolume(field, this.settings[field] + 1);
        });

        control.add([label, minusButton, track, fill, hitArea, valueText, plusButton]);
        control.valueText = valueText;
        control.fill = fill;
        control.field = field;
        this.panelContent.add(control);
        this.updateVolumeControl(control);

        const updateFromPointer = (pointer) => {
            const trackStartX = WIDTH / 2 + VOLUME_TRACK_X - VOLUME_TRACK_WIDTH / 2;
            const localX = Phaser.Math.Clamp(
                pointer.x - trackStartX,
                0,
                VOLUME_TRACK_WIDTH
            );
            const volume = Math.round(
                MIN_VOLUME +
                (localX / VOLUME_TRACK_WIDTH) * (MAX_VOLUME - MIN_VOLUME)
            );
            this.setVolume(field, volume);
        };

        hitArea.on("pointerdown", (pointer) => {
            this.game.canvas.style.cursor = POINTER_CURSOR;
            this.volumeDrag = updateFromPointer;
            updateFromPointer(pointer);
        });
    }

    createVolumeButton(x, y, text, onClick) {
        const button = this.add.container(x, y);
        const box = this.add.rectangle(0, 0, 42, 42, 0x111111, 1)
            .setStrokeStyle(2, 0x7a7a7a, 1);
        const label = this.add.text(0, -1, text, {
            fontFamily: "VCR",
            fontSize: "24px",
            color: "#f7f7f7"
        }).setOrigin(0.5);
        const hitArea = this.add.rectangle(0, 0, 42, 42, 0xffffff, 0.001)
            .setInteractive({ cursor: POINTER_CURSOR });

        hitArea.on("pointerover", () => box.setFillStyle(0x2a2a2a, 1));
        hitArea.on("pointerout", () => box.setFillStyle(0x111111, 1));
        hitArea.on("pointerdown", onClick);
        button.add([box, label, hitArea]);
        return button;
    }

    setVolume(field, value) {
        this.settings[field] = Phaser.Math.Clamp(
            Math.round(value),
            MIN_VOLUME,
            MAX_VOLUME
        );

        this.refreshVolumeControls();
        // Vale na hora; o envio ao servidor vem depois (state/settings.js).
        changeSetting(field, this.settings[field], (ok) => this.showSettingsResult(ok));

        // Reflete o volume dos efeitos no player de SFX na hora (o slider passa a
        // controlar de verdade os sons do jogo) e toca uma AMOSTRA no volume novo,
        // para o usuário OUVIR o ajuste (com throttle, para não empilhar sons no
        // arraste).
        if (field === "sfx_volume") {
            if (this.time.now - (this.lastSfxPreviewAt ?? 0) > 140) {
                this.lastSfxPreviewAt = this.time.now;
                Sfx.play(this, "select");
            }
        }

        // Música não precisa de amostra: se estiver tocando, o ajuste já é ouvido
        // na hora na própria faixa.
        if (field === "music_volume") {
            Music.applyVolume();
        }
    }

    updateVolumeControl(control) {
        const value = this.settings[control.field];
        const progress = (value - MIN_VOLUME) / (MAX_VOLUME - MIN_VOLUME);
        control.valueText.setText(String(value));
        control.fill.width = VOLUME_TRACK_WIDTH * progress;
    }

    refreshVolumeControls() {
        this.panelContent.list
            .filter((item) => item.field)
            .forEach((control) => this.updateVolumeControl(control));
    }

    // A resposta do servidor só atualiza os controles que já estão na tela:
    // recriá-los no meio de um arraste soltava o slider da mão do jogador.
    async loadSettings() {
        const ok = await syncSettings();
        Music.applyVolume();
        if (!this.sys.isActive()) return;
        this.settings = localSettings();
        this.refreshVolumeControls();
        this.showSettingsResult(ok);
    }

    showSettingsResult(ok) {
        if (!this.sys.isActive()) return;
        this.settingsMessage = ok ? "" : "SEM CONEXÃO: VOLUME SALVO SÓ NESTE NAVEGADOR";
        if (this.activeTab === "Áudio" && this.settingsText?.active) {
            this.settingsText.setText(this.settingsMessage);
        }
    }

    toggleFullscreen() {
        if (this.scale.isFullscreen) {
            this.scale.stopFullscreen();
        } else {
            this.scale.startFullscreen();
        }
    }
}
