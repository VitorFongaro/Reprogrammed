import Phaser from "phaser";
import wordmark from "../assets/images/reprogrammed-wordmark.png";
import { hasLocalSave, loadLocal, syncRemoteSave, localSaveScene, startNewGame, startFromChapter, save as saveProgress, FIRST_SCENE } from "../state/progress";
import { backfillFromScene, completedChapters, syncChapters } from "../state/chapters";
import { startInventory } from "../data/chapters";
import ChapterSelect from "../ui/ChapterSelect";
import Sfx from "../ui/Sfx";
import Music from "../ui/Music";
import { syncSettings } from "../state/settings";
import { showMenuVideo, hideMenuVideo, syncMenuVideo } from "../ui/MenuVideo";

// MENU PRINCIPAL.
//
// O QUE É ANIMAÇÃO E O QUE É INTERFACE — a regra desta tela:
//   Animação (ui/MenuVideo, intocável): o fundo, a Artemis, o cenário e o
//   ESPAÇO CENTRAL DE ENCAIXE (o cubo que ela segura). Nada é desenhado em cima
//   do cubo: nem moldura, nem brilho, nem rótulo, nem efeito de encaixe. Ele é
//   só a área onde o bloco é solto (DROP_ZONE, medida no vídeo).
//   Interface (daqui): os BLOCOS (módulos eletrônicos que se arrastam), a
//   etiqueta EXECUTAR logo ABAIXO do cubo e as duas plaquetas do alto
//   (wordmark e status). Todo o retorno de passar, arrastar e encaixar acontece
//   nos blocos e na etiqueta.

const WIDTH = 1280;
const HEIGHT = 720;

// Paleta dos módulos: corpo quase preto, bordas cinza e ciano, detalhes em
// rosa e roxo (as cores da animação).
const UI = {
    body: 0x0c0c12,
    screen: 0x05050a,
    plate: 0x15151e,
    grey: 0x5b6178,
    greyDark: 0x2a2e3a,
    teeth: 0x8a8fa0,
    cyan: 0x4ad6ff,
    white: 0xf7f7f7,
    pink: 0xff6fb5,
    purple: 0x8a63d2,
    green: 0x51e36b
};

// Wordmark (1518x183, com fundo preto próprio) numa plaqueta no canto.
const WORDMARK_HEIGHT = 36;
const WORDMARK_WIDTH = WORDMARK_HEIGHT * (1518 / 183);
const WORDMARK_POS = { x: 40 + WORDMARK_WIDTH / 2 + 14, y: 50 };
const STATUS_POS = { x: WIDTH - 40 - 214, y: 50, w: 428, h: 60 };

// O cubo da animação, medido quadro a quadro em 1280x720 (ele fica parado;
// varia 1 a 5 px). Trocou o vídeo, meça de novo. É só a área de soltar.
const DROP_ZONE = { x: 628, y: 347, width: 262, height: 250 };
// Etiqueta EXECUTAR: logo abaixo do cubo, sem encostar nele.
const EXEC_TAG = { x: 628, y: 497, w: 136, h: 30 };

// Bloco (módulo): medidas na escala 1, exibido em CARD_SCALE.
const CARD_W = 178;
const CARD_H = 220;
const CARD_SCALE = 0.86;
const SNAP_SCALE = 0.88;          // encaixado no cubo (cabe dentro dele)
// Os blocos ficam nas laterais para não cobrir a Artemis: à esquerda os de
// jogo (iniciar/continuar e capítulos), à direita os de sistema.
const COLUMNS = { left: 168, right: WIDTH - 168 };
const COLUMN_YS = { 1: [400], 2: [292, 534] };

// Elevação do bloco por estado: quanto o corpo sobe e onde cai a sombra.
const LIFT = {
    idle: { y: 0, dx: 8, dy: 10, alpha: 0.55 },
    hover: { y: 7, dx: 13, dy: 17, alpha: 0.45 },
    drag: { y: 13, dx: 18, dy: 25, alpha: 0.32 },
    snap: { y: 0, dx: 3, dy: 3, alpha: 0.6 }
};
const MAX_TILT = 9;               // graus: o bloco inclina no sentido do arraste

// Ícones em pixel art (X = cor do bloco, o = brilho).
const ICONS = {
    play: [
        "XX...........",
        "XXXX.........",
        "XXoXXX.......",
        "XXooXXXX.....",
        "XXoooXXXXX...",
        "XXooooXXXXXX.",
        "XXoooooXXXXXX",
        "XXooooXXXXXX.",
        "XXoooXXXXX...",
        "XXooXXXX.....",
        "XXoXXX.......",
        "XXXX.........",
        "XX..........."
    ],
    disk: [
        "XXXXXXXXXXXX..",
        "XX.oooooo.XXX.",
        "XX.oooo.o.XXXX",
        "XX.oooo.o.XXXX",
        "XX.oooooo.XXXX",
        "XX........XXXX",
        "XXXXXXXXXXXXXX",
        "XX..........XX",
        "XX.oooooooo.XX",
        "XX..........XX",
        "XX.oooooooo.XX",
        "XX..........XX",
        "XXXXXXXXXXXXXX"
    ],
    list: [
        "oo..XXXXXXXXXX",
        "oo..XXXXXXXXXX",
        "..............",
        "..............",
        "oo..XXXXXXXXXX",
        "oo..XXXXXXXXXX",
        "..............",
        "..............",
        "oo..XXXXXXXXXX",
        "oo..XXXXXXXXXX"
    ],
    gear: [
        ".....XXX.....",
        ".XX..XXX..XX.",
        ".XXXXXXXXXXX.",
        "..XXXXXXXXX..",
        ".XXXX...XXXX.",
        "XXXX..o..XXXX",
        "XXXX.ooo.XXXX",
        "XXXX..o..XXXX",
        ".XXXX...XXXX.",
        "..XXXXXXXXX..",
        ".XXXXXXXXXXX.",
        ".XX..XXX..XX.",
        ".....XXX....."
    ],
    exit: [
        "XXXXXXXXX.....",
        "X.......X.....",
        "X.......X..o..",
        "X.......X..oo.",
        "X..ooooooooooo",
        "X..ooooooooooo",
        "X.......X..oo.",
        "X.......X..o..",
        "X.......X.....",
        "X.......X.....",
        "XXXXXXXXX....."
    ],
    arrowUp: [
        "..X..",
        ".XXX.",
        "XXXXX",
        ".XXX.",
        ".XXX."
    ]
};

// Quanto o menu espera o save do servidor antes de mostrar o INICIAR mesmo assim.
const SAVE_CHECK_MS = 6000;

// INICIAR e CONTINUAR são excludentes: sem save (o jogador nunca começou), só
// INICIAR aparece; com save, só CONTINUAR. `iconColor` é a cor do ícone; as
// bordas são as mesmas em todos.
const MENU_ITEMS = [
    {
        id: "continue",
        label: "CONTINUAR",
        icon: "disk",
        iconColor: 0x4ad6ff,
        accent: 0x4ad6ff,
        executeText: "LENDO NÓ DE ARQUIVO...",
        requiresSave: true
    },
    {
        id: "start",
        label: "INICIAR",
        icon: "play",
        iconColor: 0x4ad6ff,
        accent: 0x4ad6ff,
        executeText: "CARREGANDO JOGO...",
        requiresNoSave: true
    },
    {
        // Só aparece depois do primeiro capítulo concluído (state/chapters.js).
        id: "chapters",
        label: "CAPÍTULOS",
        icon: "list",
        iconColor: 0xb48cff,
        accent: 0xb48cff,
        executeText: "LENDO CAPÍTULOS...",
        requiresChapters: true
    },
    {
        id: "options",
        label: "OPÇÕES",
        icon: "gear",
        iconColor: 0xc9cede,
        accent: 0xc9cede,
        executeText: "ABRINDO OPÇÕES..."
    },
    {
        id: "exit",
        label: "SAIR",
        icon: "exit",
        iconColor: 0xff6f9a,
        accent: 0xff6f9a,
        executeText: "ENCERRANDO SESSAO..."
    }
];

// Retângulo com cantos em degrau (pixel art), centrado em (cx, cy).
function stepPoints(cx, cy, w, h, n) {
    const l = cx - w / 2;
    const r = cx + w / 2;
    const t = cy - h / 2;
    const b = cy + h / 2;
    return [
        [l + 2 * n, t], [r - 2 * n, t], [r - 2 * n, t + n], [r - n, t + n], [r - n, t + 2 * n], [r, t + 2 * n],
        [r, b - 2 * n], [r - n, b - 2 * n], [r - n, b - n], [r - 2 * n, b - n], [r - 2 * n, b],
        [l + 2 * n, b], [l + 2 * n, b - n], [l + n, b - n], [l + n, b - 2 * n], [l, b - 2 * n],
        [l, t + 2 * n], [l + n, t + 2 * n], [l + n, t + n], [l + 2 * n, t + n]
    ].map(([x, y]) => ({ x, y }));
}

// Módulo: borda externa, miolo e uma linha interna fina, com o mesmo degrau.
function drawModule(g, cx, cy, w, h, { border, inner, fill, n = 4, b = 4 }) {
    g.fillStyle(border, 1).fillPoints(stepPoints(cx, cy, w, h, n), true);
    g.fillStyle(fill, 1).fillPoints(stepPoints(cx, cy, w - b * 2, h - b * 2, n), true);
    if (inner !== undefined) {
        g.lineStyle(1, inner, 0.6).strokePoints(stepPoints(cx, cy, w - b * 2 - 6, h - b * 2 - 6, n), true);
    }
}

// Ícone em pixel art: uma sombra deslocada e o desenho por cima.
function drawPixelIcon(g, grid, cx, cy, px, color, glow = 0xffffff) {
    const rows = grid.length;
    const cols = grid[0].length;
    const x0 = Math.round(cx - (cols * px) / 2);
    const y0 = Math.round(cy - (rows * px) / 2);
    const cells = (fn) => grid.forEach((line, r) => [...line].forEach((ch, c) => {
        if (ch !== ".") fn(ch, x0 + c * px, y0 + r * px);
    }));
    g.fillStyle(0x000000, 0.7);
    cells((_, x, y) => g.fillRect(x + px / 2, y + px / 2, px, px));
    cells((ch, x, y) => {
        g.fillStyle(ch === "o" ? glow : color, ch === "o" ? 0.85 : 1).fillRect(x, y, px, px);
    });
}

export default class GameScene extends Phaser.Scene {
    constructor() {
        super("game-scene");
    }

    preload() {
        this.load.image("menu-wordmark", wordmark);
        Sfx.preload(this);   // som "crunch" ao encaixar iniciar/continuar
        Music.preload(this, "menu");
    }

    create() {
        // Tema do menu. Troca a faixa do capítulo quando o jogador volta pelo
        // "sair" da pausa, e é idempotente ao voltar das opções (não reinicia).
        Music.play(this, "menu");

        this.cards = [];
        this.pendingRedraw = false;
        this.activeCard = null;
        this.execTagLit = null;
        this.chapterSelect = null;     // a instância da cena volta a cada ida ao menu
        backfillFromScene(localSaveScene());

        // O canvas fica transparente por cima do <video> (ver ui/MenuVideo).
        showMenuVideo(this.game.canvas);
        this.events.once("shutdown", () => hideMenuVideo());

        this.drawTopBar();
        this.drawExecTag();
        this.drawMenuCards();
        this.registerDragEvents();

        // Os capítulos concluídos vêm do espelho local na hora; o servidor pode
        // saber de mais algum (outro computador). Se o card CAPÍTULOS precisar
        // aparecer, a fileira é redesenhada.
        const before = completedChapters().length;

        // Volumes: o espelho local pode estar vazio (aba anônima, outro computador)
        // e o jogo tocaria no padrão até alguém abrir as opções. Busca uma vez
        // por sessão; a OptionsScene continua conferindo ao abrir.
        if (!GameScene.settingsSynced) {
            GameScene.settingsSynced = true;
            syncSettings().then(() => Music.applyVolume());
        }

        // O save pode existir só no servidor (aba anônima, outro computador): o
        // INICIAR espera esta conferência antes de apagar tudo (ver finishExecution).
        // Sem save local, o bloco nem aparece até ela voltar, para não mostrar
        // INICIAR e trocar por CONTINUAR segundos depois. Com a API dormindo, ele
        // aparece depois de SAVE_CHECK_MS (e, clicado, ainda espera a conferência).
        this.saveSync = syncRemoteSave().then((changed) => {
            if (changed && this.sys.isActive()) {
                backfillFromScene(localSaveScene());
            }
            return changed;
        });
        const revealSaveCard = () => {
            if (GameScene.saveChecked) return;
            GameScene.saveChecked = true;
            if (this.sys.isActive()) {
                if (this.statusText.text === "PROCURANDO SAVE...") this.statusText.setText("SELECIONE UM BLOCO");
                this.redrawCards();
            }
        };
        if (!GameScene.saveChecked) {
            if (!hasLocalSave()) this.statusText.setText("PROCURANDO SAVE...");
            this.time.delayedCall(SAVE_CHECK_MS, revealSaveCard);
        }
        // Chegou depois do tempo de espera (ou já conferido antes): redesenha se mudou.
        this.saveSync.then((changed) => {
            if (!GameScene.saveChecked) revealSaveCard();
            else if (changed && this.sys.isActive()) this.redrawCards();
        });
        syncChapters().then((list) => {
            if (this.sys.isActive() && (list.length > 0) !== (before > 0)) {
                this.redrawCards();
            }
        });
    }

    // Redesenha a fileira de blocos (save ou capítulos chegaram do servidor).
    // Com um bloco em uso ou a seleção de capítulos aberta, espera a volta.
    redrawCards() {
        if (this.activeCard || this.chapterSelect || this.cards.some((card) => card.busy)) {
            this.pendingRedraw = true;
            return;
        }
        this.pendingRedraw = false;
        this.cards.forEach((card) => card.destroy());
        this.cards = [];
        this.drawMenuCards();
    }

    update() {
        syncMenuVideo(this.game.canvas);
        // Parado no meio do arraste, o bloco volta a ficar reto aos poucos.
        const card = this.activeCard;
        if (card && card.dragging) {
            card.tilt *= 0.86;
            card.setAngle(card.tilt);
            card.lift.dx = LIFT.drag.dx - card.tilt;
            this.paintLift(card);
        }
    }

    // --- Barra superior: duas plaquetas, wordmark e status -----------------

    drawTopBar() {
        // Transparente: quem pinta o fundo é o vídeo atrás do canvas.
        this.cameras.main.setBackgroundColor("rgba(0,0,0,0)");

        const plateW = WORDMARK_WIDTH + 28;
        const plateH = WORDMARK_HEIGHT + 22;
        const g = this.add.graphics();
        g.fillStyle(0x000000, 0.5).fillPoints(stepPoints(WORDMARK_POS.x + 6, WORDMARK_POS.y + 7, plateW, plateH, 3), true);
        drawModule(g, WORDMARK_POS.x, WORDMARK_POS.y, plateW, plateH, { border: UI.grey, inner: UI.cyan, fill: 0x020307, n: 3 });
        // Detalhe: friso roxo e um traço rosa na base da plaqueta.
        g.fillStyle(UI.purple, 0.9).fillRect(WORDMARK_POS.x - plateW / 2 + 14, WORDMARK_POS.y + plateH / 2 - 8, 40, 2);
        g.fillStyle(UI.pink, 0.8).fillRect(WORDMARK_POS.x - plateW / 2 + 58, WORDMARK_POS.y + plateH / 2 - 8, 10, 2);
        this.add.image(WORDMARK_POS.x, WORDMARK_POS.y - 2, "menu-wordmark")
            .setDisplaySize(WORDMARK_WIDTH, WORDMARK_HEIGHT);

        this.statusFrame = this.add.graphics();
        this.statusAccent = UI.grey;
        this.paintStatus();
        this.add.text(STATUS_POS.x - STATUS_POS.w / 2 + 30, STATUS_POS.y - STATUS_POS.h / 2 + 13, "STATUS", {
            fontFamily: "VCR", fontSize: "11px", color: "#b48cff"
        }).setOrigin(0, 0.5);
        const led = this.add.rectangle(STATUS_POS.x - STATUS_POS.w / 2 + 19, STATUS_POS.y - STATUS_POS.h / 2 + 13, 6, 6, UI.pink);
        this.tweens.add({ targets: led, alpha: 0.25, duration: 650, yoyo: true, repeat: -1 });
        this.statusText = this.add.text(STATUS_POS.x, STATUS_POS.y + 7, "SELECIONE UM BLOCO", {
            fontFamily: "VCR",
            fontSize: "19px",
            color: "#f7f7f7",
            align: "center",
            wordWrap: { width: STATUS_POS.w - 36 }
        }).setOrigin(0.5);
    }

    paintStatus() {
        const g = this.statusFrame;
        g.clear();
        g.fillStyle(0x000000, 0.5).fillPoints(stepPoints(STATUS_POS.x + 6, STATUS_POS.y + 7, STATUS_POS.w, STATUS_POS.h, 3), true);
        drawModule(g, STATUS_POS.x, STATUS_POS.y, STATUS_POS.w, STATUS_POS.h, {
            border: this.statusAccent, inner: UI.cyan, fill: UI.body, n: 3
        });
    }

    // A plaqueta do status acende na cor do bloco executado.
    flashStatus(color) {
        this.statusAccent = color;
        this.paintStatus();
        this.time.delayedCall(600, () => {
            this.statusAccent = UI.grey;
            this.paintStatus();
        });
    }

    // --- Etiqueta EXECUTAR (abaixo do cubo; o cubo em si não é tocado) -----

    drawExecTag() {
        this.execTag = this.add.container(EXEC_TAG.x, EXEC_TAG.y);
        this.execTagFrame = this.add.graphics();
        this.execTagArrow = this.add.graphics();
        this.execTagText = this.add.text(9, 0, "EXECUTAR", {
            fontFamily: "VCR", fontSize: "15px", color: "#c9cede"
        }).setOrigin(0.5);
        this.execTag.add([this.execTagFrame, this.execTagArrow, this.execTagText]);
        this.setExecTag(false);
    }

    // Acesa quando um bloco está sobre o cubo (ou acabou de encaixar).
    setExecTag(lit) {
        if (this.execTagLit === lit) return;
        this.execTagLit = lit;
        const g = this.execTagFrame;
        g.clear();
        g.fillStyle(0x000000, 0.5).fillPoints(stepPoints(4, 5, EXEC_TAG.w, EXEC_TAG.h, 2), true);
        drawModule(g, 0, 0, EXEC_TAG.w, EXEC_TAG.h, {
            border: lit ? UI.cyan : UI.grey, fill: UI.body, n: 2, b: 3
        });
        this.execTagArrow.clear();
        drawPixelIcon(this.execTagArrow, ICONS.arrowUp, -EXEC_TAG.w / 2 + 18, 0, 3, lit ? UI.cyan : UI.pink);
        this.execTagText.setColor(lit ? "#ffffff" : "#c9cede");
        this.tweens.killTweensOf(this.execTag);
        this.execTag.setScale(1);
        if (lit) {
            this.tweens.add({ targets: this.execTag, scale: 1.08, duration: 90, yoyo: true });
        }
    }

    // --- Blocos -------------------------------------------------------------

    drawMenuCards() {
        const temSave = hasLocalSave();
        const temCapitulo = completedChapters().length > 0;
        // Ainda conferindo o save no servidor: nem INICIAR nem CONTINUAR.
        const conferindo = !temSave && !GameScene.saveChecked;
        const items = MENU_ITEMS.filter((item) => (
            !(conferindo && item.requiresNoSave) &&
            (!item.requiresSave || temSave) && (!item.requiresNoSave || !temSave)
            && (!item.requiresChapters || temCapitulo)
        ));
        // Jogo à esquerda, sistema à direita; cada coluna centraliza o que tiver.
        const system = new Set(["options", "exit"]);
        const columns = {
            left: items.filter((item) => !system.has(item.id)),
            right: items.filter((item) => system.has(item.id))
        };
        Object.entries(columns).forEach(([side, list]) => {
            const ys = COLUMN_YS[list.length] ?? COLUMN_YS[2];
            list.forEach((item, index) => {
                this.cards.push(this.createCard(COLUMNS[side], ys[index], item));
            });
        });
    }

    // Um bloco é um MÓDULO: a sombra fica no chão e o corpo (`lifted`) sobe
    // quando o cursor passa ou quando ele é arrastado.
    createCard(x, y, item) {
        const card = this.add.container(x, y).setScale(CARD_SCALE);
        card.setSize(CARD_W, CARD_H);
        card.originalX = x;
        card.originalY = y;
        card.floatDelay = Phaser.Math.Between(0, 700);
        card.floatX = Phaser.Math.Between(-5, 5);
        card.floatY = Phaser.Math.Between(-5, 5);
        card.item = item;
        card.mode = "idle";
        card.tilt = 0;
        card.lift = { ...LIFT.idle };

        card.shadow = this.add.graphics();
        card.lifted = this.add.container(0, 0);
        card.frame = this.add.graphics();
        const details = this.add.graphics();
        this.drawCardDetails(details, item);
        const label = this.add.text(0, 50, item.label, {
            fontFamily: "VCR",
            fontSize: "22px",
            color: "#eef1f8",
            align: "center"
        }).setOrigin(0.5);
        card.led = this.add.rectangle(56, -80, 6, 6, UI.pink);
        card.lifted.add([card.frame, details, label, card.led]);
        card.add([card.shadow, card.lifted]);
        card.ledPulse = this.tweens.add({
            targets: card.led, alpha: 0.3, duration: Phaser.Math.Between(600, 900),
            delay: Phaser.Math.Between(0, 600), yoyo: true, repeat: -1
        });
        this.paintFrame(card);
        this.paintLift(card);

        const dragArea = this.add.rectangle(0, 0, CARD_W, CARD_H + 12, 0xffffff, 0.001).setOrigin(0.5);
        dragArea.cardOwner = card;
        card.add(dragArea);
        dragArea.setInteractive();
        this.input.setDraggable(dragArea);
        dragArea.on("pointerover", () => this.hoverCard(card, true));
        dragArea.on("pointerout", () => this.hoverCard(card, false));
        this.startCardFloat(card);

        return card;
    }

    // O que não muda com o estado: tela do ícone com scanlines, friso roxo,
    // parafusos, plaqueta do nome e o ícone.
    drawCardDetails(g, item) {
        g.fillStyle(UI.purple, 0.85).fillRect(-CARD_W / 2 + 14, -CARD_H / 2 + 10, 46, 2);
        g.fillStyle(UI.pink, 0.7).fillRect(-CARD_W / 2 + 64, -CARD_H / 2 + 10, 10, 2);
        g.fillStyle(UI.greyDark, 1).fillRect(-68, -94, 136, 116);
        g.fillStyle(UI.screen, 1).fillRect(-66, -92, 132, 112);
        g.fillStyle(0x161a26, 0.6);
        for (let y = -90; y < 20; y += 4) g.fillRect(-66, y, 132, 1);
        drawPixelIcon(g, ICONS[item.icon], 0, -36, 6, item.iconColor);
        g.fillStyle(UI.plate, 1).fillRect(-74, 34, 148, 32);
        g.fillStyle(UI.greyDark, 1).fillRect(-74, 34, 148, 2);
        g.fillStyle(0x3a3e4c, 1);
        [[-80, -101], [77, -101], [-80, 98], [77, 98]].forEach(([x, y]) => g.fillRect(x, y, 4, 4));
    }

    // Borda pelo estado: cinza parado, ciano em uso, branca no instante do encaixe.
    paintFrame(card) {
        const m = card.mode;
        const border = m === "snap" ? UI.white : m === "idle" ? UI.grey : UI.cyan;
        const inner = m === "armed" ? UI.white : UI.cyan;
        const g = card.frame;
        g.clear();
        // Conector na base: os dentes que "entram" no encaixe.
        const teeth = m === "armed" || m === "snap" ? UI.cyan : UI.teeth;
        for (let i = 0; i < 8; i += 1) {
            g.fillStyle(teeth, 1).fillRect(-52 + i * 14, CARD_H / 2 - 2, 8, 8);
        }
        drawModule(g, 0, 0, CARD_W, CARD_H, { border, inner, fill: UI.body });
    }

    // Corpo levantado e sombra deslocada (dura, sem desfoque: é pixel art).
    paintLift(card) {
        const l = card.lift;
        card.lifted.y = -l.y;
        card.shadow.clear()
            .fillStyle(0x000000, l.alpha)
            .fillPoints(stepPoints(l.dx, l.dy, CARD_W, CARD_H + 8, 4), true);
    }

    tweenLift(card, target, duration, ease = "Sine.easeOut") {
        this.tweens.killTweensOf(card.lift);
        this.tweens.add({
            targets: card.lift, ...target, duration, ease,
            onUpdate: () => this.paintLift(card)
        });
    }

    setMode(card, mode) {
        if (card.mode === mode) return;
        card.mode = mode;
        this.paintFrame(card);
    }

    // Cursor em cima: o módulo sobe e a sombra se afasta.
    hoverCard(card, on) {
        if (card.dragging || card.busy) return;
        this.setMode(card, on ? "hover" : "idle");
        this.tweenLift(card, on ? LIFT.hover : LIFT.idle, 140);
    }

    registerDragEvents() {
        this.input.on("dragstart", (pointer, target) => {
            const card = target.cardOwner;
            this.activeCard = card;
            card.dragging = true;
            card.lastX = card.x;
            this.stopCardFloat(card);
            this.children.bringToTop(card);
            // Pegou: um "tranco" de escala, o LED acende ciano e o corpo sobe.
            this.tweens.killTweensOf(card);
            this.tweens.add({
                targets: card, scale: CARD_SCALE * 1.1, duration: 80, ease: "Quad.easeOut",
                onComplete: () => this.tweens.add({ targets: card, scale: CARD_SCALE * 1.05, duration: 120 })
            });
            card.ledPulse.pause();
            card.led.setFillStyle(UI.cyan).setAlpha(1);
            this.setMode(card, "drag");
            this.tweenLift(card, LIFT.drag, 140);
            Sfx.play(this, "select", 0.35, { detune: 200 });
            this.statusText.setText(`BLOCO: ${card.item.label}`);
        });

        this.input.on("drag", (pointer, target) => {
            const card = target.cardOwner;
            const localPoint = card.parentContainer
                ? card.parentContainer.getLocalPoint(pointer.x, pointer.y)
                : pointer;
            const halfW = (CARD_W * CARD_SCALE) / 2;
            const halfH = (CARD_H * CARD_SCALE) / 2;
            card.x = Phaser.Math.Clamp(localPoint.x, halfW, WIDTH - halfW);
            card.y = Phaser.Math.Clamp(localPoint.y, halfH, HEIGHT - halfH);
            // Inclina no sentido do movimento; a sombra corre para o outro lado.
            const dx = card.x - card.lastX;
            card.lastX = card.x;
            card.tilt = Phaser.Math.Linear(card.tilt, Phaser.Math.Clamp(dx * 0.9, -MAX_TILT, MAX_TILT), 0.3);
            card.setAngle(card.tilt);
            card.lift.dx = LIFT.drag.dx - card.tilt;
            this.paintLift(card);

            const armed = this.isInsideDropZone(card.x, card.y);
            this.setMode(card, armed ? "armed" : "drag");
            this.setExecTag(armed);
        });

        this.input.on("dragend", (pointer, target) => {
            const card = target.cardOwner;
            card.dragging = false;
            this.activeCard = null;
            const shouldExecute = this.isInsideDropZone(card.x, card.y);

            if (shouldExecute) {
                this.executeCard(card);
                return;
            }

            this.returnCard(card);
            this.statusText.setText("SOLTE NO CUBO PARA EXECUTAR");
        });
    }

    isInsideDropZone(x, y) {
        return (
            x >= DROP_ZONE.x - DROP_ZONE.width / 2 &&
            x <= DROP_ZONE.x + DROP_ZONE.width / 2 &&
            y >= DROP_ZONE.y - DROP_ZONE.height / 2 &&
            y <= DROP_ZONE.y + DROP_ZONE.height / 2
        );
    }

    // Encaixe: o bloco desce reto no cubo, assenta (amassa e volta), a borda
    // pisca branca e o LED fica verde. Tudo no bloco; o cubo não muda.
    executeCard(card) {
        // Bloco iniciar/continuar encaixado no espaço EXECUTAR (menu inicial).
        if (card.item.id === "start" || card.item.id === "continue") {
            Sfx.play(this, "crunch");
        }
        card.busy = true;
        this.stopCardFloat(card);
        const dragArea = card.list.find((child) => child.cardOwner === card);
        dragArea.disableInteractive();
        this.input.setDraggable(dragArea, false);
        this.setExecTag(true);
        this.tweenLift(card, LIFT.snap, 180);

        this.tweens.killTweensOf(card);
        this.tweens.add({
            targets: card,
            x: DROP_ZONE.x,
            y: DROP_ZONE.y - 2,
            angle: 0,
            scale: SNAP_SCALE,
            duration: 180,
            ease: "Power2",
            onComplete: () => {
                this.setMode(card, "snap");
                card.led.setFillStyle(UI.green);
                this.tweens.add({
                    targets: card, scaleX: SNAP_SCALE * 1.07, scaleY: SNAP_SCALE * 0.93,
                    duration: 70, yoyo: true, ease: "Quad.easeOut",
                    onComplete: () => this.setMode(card, "armed")
                });
                this.statusText.setText(card.item.executeText);
                this.flashStatus(card.item.accent);
                this.time.delayedCall(700, () => this.finishExecution(card));
            }
        });
    }

    finishExecution(card) {
        if (card.item.id === "continue") {
            this.loadSavedGame(card);
            return;
        }

        if (card.item.id === "start") {
            this.statusText.setText("PROCURANDO SAVE...");
            // Só apaga tudo depois de confirmar que não há save no servidor.
            this.saveSync.then(() => {
                if (!this.sys.isActive()) return;
                if (hasLocalSave()) {
                    this.statusText.setText("SAVE ENCONTRADO :: USE CONTINUAR");
                    this.returnCard(card, false);
                    return;
                }
                this.startFreshGame();
            });
            return;
        }

        if (card.item.id === "chapters") {
            this.openChapterSelect(card);
            return;
        }

        if (card.item.id === "options") {
            this.statusText.setText("ABRINDO CONFIGURAÇÕES");
            this.time.delayedCall(350, () => {
                // Data explícito: sem ele o Phaser retém o data do start
                // anterior e o VOLTAR tentaria acordar o menu de pausa.
                this.scene.start("options-scene", { returnTo: null });
            });
            return;
        }

        if (card.item.id === "exit") {
            this.statusText.setText("VOLTANDO AO INICIO");
            this.time.delayedCall(500, () => {
                window.location.href = "../index.html";
            });
        }

        if (card.item.id !== "exit") {
            this.time.delayedCall(800, () => this.returnCard(card, false));
        }
    }

    startFreshGame() {
        this.statusText.setText("JOGO INICIADO");
        // Jogo novo começa do zero: sem isso, um save carregado antes nesta
        // mesma sessão deixaria os puzzles marcados como resolvidos. O
        // startNewGame também zera HP e inventário.
        startNewGame();
        this.time.delayedCall(350, () => {
            this.scene.start("intro-scene");
        });
    }

    // CONTINUAR: lê o save do espelho LOCAL (instantâneo) e retoma direto na sala
    // gravada, sem passar pela intro. Não espera a API (que dorme no Render e
    // travava o CONTINUAR aqui); o menu só mostra CONTINUAR quando há save local.
    loadSavedGame(card) {
        const progress = loadLocal();
        if (!progress) {
            this.statusText.setText("NENHUM SAVE ENCONTRADO");
            this.returnCard(card, false);
            return;
        }
        // Save antigo apontando para uma sala que não existe mais: cai no começo.
        const target = this.scene.get(progress.scene) ? progress.scene : FIRST_SCENE;
        this.statusText.setText("SAVE CARREGADO");
        this.time.delayedCall(350, () => this.scene.start(target));
    }

    // CAPÍTULOS: escolher um capítulo SUBSTITUI o save, como um jogo novo a
    // partir dele (a seleção pede confirmação quando há save). O registro dos
    // concluídos não é tocado: ele é monotônico e fica fora do save.
    openChapterSelect(card) {
        this.statusText.setText("ESCOLHA UM CAPÍTULO");
        this.chapterSelect = new ChapterSelect(this, {
            completed: completedChapters(),
            hasSave: hasLocalSave(),
            onClose: () => {
                this.chapterSelect = null;
                this.returnCard(card);
            },
            onChoose: (chapter) => {
                this.chapterSelect = null;
                Sfx.play(this, "crunch");
                this.statusText.setText(`CAPÍTULO ${chapter.number} :: ${chapter.title}`);
                startFromChapter(chapter.start, startInventory(chapter.number));
                // Grava já: o CONTINUAR passa a apontar para o começo do capítulo
                // mesmo se o jogador sair antes da primeira sala.
                saveProgress().catch(() => {});
                this.time.delayedCall(450, () => this.scene.start(chapter.intro ?? chapter.start));
            }
        });
    }

    // Volta suave para o lugar, reto, com a sombra assentando.
    returnCard(card, shouldResetStatus = true) {
        this.setExecTag(false);
        this.setMode(card, "idle");
        card.led.setFillStyle(UI.pink);
        card.ledPulse.resume();
        this.tweenLift(card, LIFT.idle, 320);
        this.tweens.killTweensOf(card);
        this.tweens.add({
            targets: card,
            x: card.originalX,
            y: card.originalY,
            scale: CARD_SCALE,
            angle: 0,
            duration: 360,
            ease: "Back.easeOut",
            onComplete: () => {
                card.busy = false;
                card.tilt = 0;
                if (this.pendingRedraw) {
                    this.redrawCards();
                    return;
                }
                const dragArea = card.list.find((child) => child.cardOwner === card);
                dragArea.setInteractive();
                this.input.setDraggable(dragArea);
                this.startCardFloat(card);
                if (shouldResetStatus && card.item.id !== "exit") {
                    this.statusText.setText("SELECIONE UM BLOCO");
                }
            }
        });
    }

    startCardFloat(card) {
        this.stopCardFloat(card);
        card.floatTween = this.tweens.add({
            targets: card,
            x: card.originalX + card.floatX,
            y: card.originalY + card.floatY,
            duration: Phaser.Math.Between(1400, 1900),
            delay: card.floatDelay,
            ease: "Sine.easeInOut",
            yoyo: true,
            repeat: -1
        });
    }

    stopCardFloat(card) {
        if (!card.floatTween) {
            return;
        }

        card.floatTween.stop();
        card.floatTween = null;
    }
}
