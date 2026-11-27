import Phaser from "phaser";
import wordmark from "../assets/images/reprogrammed-wordmark.png";
import { hasLocalSave, loadLocal, localSaveScene, startNewGame, startFromChapter, save as saveProgress, FIRST_SCENE } from "../state/progress";
import { backfillFromScene, completedChapters, syncChapters } from "../state/chapters";
import { startInventory } from "../data/chapters";
import ChapterSelect from "../ui/ChapterSelect";
import Sfx from "../ui/Sfx";
import Music from "../ui/Music";
import { showMenuVideo, hideMenuVideo, syncMenuVideo } from "../ui/MenuVideo";

const WIDTH = 1280;
const HEIGHT = 720;
// Proporção original do wordmark (1518x183) preservada na largura exibida.
// Ele tem fundo preto próprio: vira uma plaqueta no canto de cima.
const WORDMARK_HEIGHT = 40;
const WORDMARK_WIDTH = WORDMARK_HEIGHT * (1518 / 183);
const WORDMARK_POS = { x: 36 + WORDMARK_WIDTH / 2, y: 48 };
const CARD_WIDTH = 178;
const CARD_HEIGHT = 220;
const CARD_SCALE = 0.86;
// O fundo é a animação da Artemis (ui/MenuVideo) e o espaço EXECUTAR é o CUBO
// que ela segura: o retângulo dele no vídeo, medido quadro a quadro em
// 1280x720 (ele fica parado; varia 1 a 5 px). Mudou o vídeo, meça de novo.
const DROP_ZONE = {
    x: 628,
    y: 347,
    width: 262,
    height: 250
};
// Os cards ficam nas laterais para não cobrir a Artemis: à esquerda os de
// jogo (iniciar/continuar e capítulos), à direita os de sistema.
const COLUMNS = { left: 168, right: WIDTH - 168 };
const COLUMN_YS = { 1: [400], 2: [292, 534] };
const STATUS_POS = { x: WIDTH - 36 - 210, y: 48, w: 420 };

// INICIAR e CONTINUAR são excludentes: sem save (o jogador nunca começou), só
// INICIAR aparece; com save, só CONTINUAR.
const MENU_ITEMS = [
    {
        id: "continue",
        label: "CONTINUAR",
        icon: "disk",
        accent: 0x4ad6ff,
        executeText: "LENDO NÓ DE ARQUIVO...",
        requiresSave: true
    },
    {
        id: "start",
        label: "INICIAR",
        icon: "play",
        accent: 0xf7f7f7,
        executeText: "CARREGANDO JOGO...",
        requiresNoSave: true
    },
    {
        // Só aparece depois do primeiro capítulo concluído (state/chapters.js).
        id: "chapters",
        label: "CAPÍTULOS",
        icon: "list",
        accent: 0xffb347,
        executeText: "LENDO CAPÍTULOS...",
        requiresChapters: true
    },
    {
        id: "options",
        label: "OPÇÕES",
        icon: "gear",
        accent: 0x7a7a7a,
        executeText: "ABRINDO OPÇÕES..."
    },
    {
        id: "exit",
        label: "SAIR",
        icon: "exit",
        accent: 0xff4545,
        executeText: "ENCERRANDO SESSAO..."
    }
];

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
        this.activeCard = null;
        this.chapterSelect = null;     // a instância da cena volta a cada ida ao menu
        backfillFromScene(localSaveScene());

        // O canvas fica transparente por cima do <video> (ver ui/MenuVideo).
        showMenuVideo(this.game.canvas);
        this.events.once("shutdown", () => hideMenuVideo());

        this.drawBackground();
        this.drawDropZone();
        this.drawMenuCards();
        this.drawStatusPanel();
        this.registerDragEvents();

        // Os capítulos concluídos vêm do espelho local na hora; o servidor pode
        // saber de mais algum (outro computador). Se o card CAPÍTULOS precisar
        // aparecer, a fileira é redesenhada.
        const before = completedChapters().length;
        syncChapters().then((list) => {
            if (this.sys.isActive() && !this.chapterSelect && (list.length > 0) !== (before > 0)) {
                this.cards.forEach((card) => card.destroy());
                this.cards = [];
                this.drawMenuCards();
            }
        });
    }

    update() {
        syncMenuVideo(this.game.canvas);
    }

    drawBackground() {
        // Transparente: quem pinta o fundo é o vídeo atrás do canvas.
        this.cameras.main.setBackgroundColor("rgba(0,0,0,0)");

        this.add.rectangle(WORDMARK_POS.x, WORDMARK_POS.y, WORDMARK_WIDTH + 16, WORDMARK_HEIGHT + 14, 0x020307, 1)
            .setStrokeStyle(2, 0xf7f7f7, 0.5);
        this.add.image(WORDMARK_POS.x, WORDMARK_POS.y, "menu-wordmark")
            .setDisplaySize(WORDMARK_WIDTH, WORDMARK_HEIGHT);
    }

    // O espaço EXECUTAR é a tela do cubo: o rótulo pisca no meio dela.
    drawDropZone() {
        this.dropZoneGraphic = this.add.graphics();
        this.renderDropZone(false);

        this.dropText = this.add.text(DROP_ZONE.x, DROP_ZONE.y, "EXECUTAR", {
            fontFamily: "VCR",
            fontSize: "24px",
            color: "#d9e9f2"
        }).setOrigin(0.5);
        this.tweens.add({ targets: this.dropText, alpha: 0.35, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    }

    renderDropZone(isArmed) {
        const g = this.dropZoneGraphic;
        const left = DROP_ZONE.x - DROP_ZONE.width / 2;
        const top = DROP_ZONE.y - DROP_ZONE.height / 2;
        const right = left + DROP_ZONE.width;
        const bottom = top + DROP_ZONE.height;
        g.clear();
        if (isArmed) {
            // Card em cima do cubo: a tela acende.
            g.fillStyle(0x4ad6ff, 0.16).fillRect(left, top, DROP_ZONE.width, DROP_ZONE.height);
            g.lineStyle(3, 0xf7f7f7, 1).strokeRect(left - 3, top - 3, DROP_ZONE.width + 6, DROP_ZONE.height + 6);
            return;
        }
        // Parado: só os cantos, em ciano, marcando onde soltar.
        const c = 26;
        g.lineStyle(3, 0x4ad6ff, 0.85);
        [[left, top, 1, 1], [right, top, -1, 1], [left, bottom, 1, -1], [right, bottom, -1, -1]].forEach(([x, y, dx, dy]) => {
            g.lineBetween(x - dx * 6, y - dy * 6, x + dx * c, y - dy * 6);
            g.lineBetween(x - dx * 6, y - dy * 6, x - dx * 6, y + dy * c);
        });
    }

    drawMenuCards() {
        const temSave = hasLocalSave();
        const temCapitulo = completedChapters().length > 0;
        const items = MENU_ITEMS.filter((item) => (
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

    createCard(x, y, item) {
        const card = this.add.container(x, y).setScale(CARD_SCALE);
        card.setSize(CARD_WIDTH, CARD_HEIGHT);
        card.originalX = x;
        card.originalY = y;
        card.floatDelay = Phaser.Math.Between(0, 700);
        card.floatX = Phaser.Math.Between(-8, 8);
        card.floatY = Phaser.Math.Between(-8, 8);
        card.item = item;

        const shadow = this.add.rectangle(10, 12, CARD_WIDTH, CARD_HEIGHT, 0x000000, 0.7).setOrigin(0.5);
        const outer = this.add.rectangle(0, 0, CARD_WIDTH, CARD_HEIGHT, item.accent, 1).setOrigin(0.5);
        const inner = this.add.rectangle(0, 0, CARD_WIDTH - 14, CARD_HEIGHT - 14, 0x111111, 1).setOrigin(0.5);
        const face = this.add.rectangle(0, -16, CARD_WIDTH - 36, CARD_HEIGHT - 72, 0x050505, 1).setOrigin(0.5);

        const label = this.add.text(0, 82, item.label, {
            fontFamily: "VCR",
            fontSize: "25px",
            color: "#f7f7f7",
            align: "center"
        }).setOrigin(0.5);

        card.add([shadow, outer, inner, face]);
        this.drawCardIcon(card, item);
        card.add(label);

        const dragArea = this.add.rectangle(0, 0, CARD_WIDTH, CARD_HEIGHT, 0xffffff, 0.001).setOrigin(0.5);
        dragArea.cardOwner = card;
        card.add(dragArea);

        dragArea.setInteractive();
        this.input.setDraggable(dragArea);
        this.startCardFloat(card);

        return card;
    }

    drawCardIcon(card, item) {
        const icon = this.add.graphics();
        icon.lineStyle(8, item.accent, 1);
        icon.fillStyle(item.accent, 1);

        if (item.icon === "play") {
            icon.fillTriangle(-32, -54, -32, 28, 42, -12);
            icon.lineStyle(4, 0x000000, 1);
            icon.strokeTriangle(-32, -54, -32, 28, 42, -12);
        }

        if (item.icon === "gear") {
            icon.strokeCircle(0, -16, 34);
            icon.strokeCircle(0, -16, 11);
            for (let i = 0; i < 8; i += 1) {
                const angle = Phaser.Math.DegToRad(i * 45);
                const x = Math.cos(angle) * 44;
                const y = -16 + Math.sin(angle) * 44;
                icon.fillRect(x - 6, y - 6, 12, 12);
            }
        }

        if (item.icon === "disk") {
            // Disquete: o ícone do save.
            icon.lineStyle(6, item.accent, 1);
            icon.strokeRect(-38, -50, 76, 76);
            icon.fillRect(-20, -50, 40, 26);
            icon.lineStyle(4, 0x000000, 1);
            icon.strokeRect(-8, -46, 12, 18);
            icon.lineStyle(6, item.accent, 1);
            icon.strokeRect(-26, -4, 52, 30);
        }

        if (item.icon === "list") {
            // Lista de capítulos: três linhas com o marcador na frente.
            [-40, -14, 12].forEach((y) => {
                icon.fillRect(-38, y - 6, 12, 12);
                icon.fillRect(-16, y - 4, 54, 8);
            });
        }

        if (item.icon === "exit") {
            icon.strokeRect(-44, -58, 62, 86);
            icon.lineBetween(-4, -14, 50, -14);
            icon.lineBetween(28, -38, 52, -14);
            icon.lineBetween(28, 10, 52, -14);
            icon.fillRect(-30, -20, 8, 8);
        }

        card.add(icon);
    }

    drawStatusPanel() {
        this.statusBox = this.add.rectangle(STATUS_POS.x, STATUS_POS.y, STATUS_POS.w, 54, 0x0b0b0b, 0.82)
            .setStrokeStyle(2, 0x7a7a7a, 0.7);

        this.statusText = this.add.text(STATUS_POS.x, STATUS_POS.y, "SELECIONE UM BLOCO", {
            fontFamily: "VCR",
            fontSize: "20px",
            color: "#f7f7f7",
            align: "center",
            wordWrap: { width: STATUS_POS.w - 24 }
        }).setOrigin(0.5);
    }

    registerDragEvents() {
        this.input.on("dragstart", (pointer, target) => {
            const card = target.cardOwner;
            this.activeCard = card;
            this.stopCardFloat(card);
            this.children.bringToTop(card);
            card.setScale(CARD_SCALE * 1.06);
            card.setAlpha(0.94);
            this.statusText.setText(`BLOCO: ${card.item.label}`);
        });

        this.input.on("drag", (pointer, target, dragX, dragY) => {
            const card = target.cardOwner;
            const localPoint = card.parentContainer
                ? card.parentContainer.getLocalPoint(pointer.x, pointer.y)
                : pointer;
            card.x = Phaser.Math.Clamp(localPoint.x, (CARD_WIDTH * CARD_SCALE) / 2, WIDTH - (CARD_WIDTH * CARD_SCALE) / 2);
            card.y = Phaser.Math.Clamp(localPoint.y, (CARD_HEIGHT * CARD_SCALE) / 2, HEIGHT - (CARD_HEIGHT * CARD_SCALE) / 2);
            this.renderDropZone(this.isInsideDropZone(card.x, card.y));
        });

        this.input.on("dragend", (pointer, target) => {
            const card = target.cardOwner;
            const shouldExecute = this.isInsideDropZone(card.x, card.y);
            card.setScale(CARD_SCALE);
            card.setAlpha(1);
            this.renderDropZone(false);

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

    executeCard(card) {
        // Bloco iniciar/continuar encaixado no espaço EXECUTAR (menu inicial).
        if (card.item.id === "start" || card.item.id === "continue") {
            Sfx.play(this, "crunch");
        }
        this.stopCardFloat(card);
        const dragArea = card.list.find((child) => child.cardOwner === card);
        dragArea.disableInteractive();
        this.input.setDraggable(dragArea, false);

        this.dropText.setVisible(false);
        this.tweens.add({
            targets: card,
            x: DROP_ZONE.x,
            y: DROP_ZONE.y - 2,
            scale: 0.88,
            duration: 180,
            ease: "Power2",
            onComplete: () => {
                this.statusText.setText(card.item.executeText);
                this.flashDropZone(card.item.accent);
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
            this.statusText.setText("JOGO INICIADO");
            // Jogo novo começa do zero: sem isso, um save carregado antes nesta
            // mesma sessão deixaria os puzzles marcados como resolvidos. O
            // startNewGame também zera HP e inventário.
            startNewGame();
            this.time.delayedCall(350, () => {
                this.scene.start("intro-scene");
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

    flashDropZone(color) {
        this.tweens.add({
            targets: this.dropZoneGraphic,
            alpha: 0.35,
            yoyo: true,
            repeat: 3,
            duration: 80,
            onComplete: () => {
                this.dropZoneGraphic.setAlpha(1);
                this.renderDropZone(false);
            }
        });

        this.statusBox.setStrokeStyle(2, color, 1);
        this.time.delayedCall(600, () => {
            this.statusBox.setStrokeStyle(2, 0x7a7a7a, 0.7);
        });
    }

    returnCard(card, shouldResetStatus = true) {
        this.tweens.add({
            targets: card,
            x: card.originalX,
            y: card.originalY,
            scale: CARD_SCALE,
            duration: 220,
            ease: "Back.easeOut",
            onComplete: () => {
                this.dropText.setVisible(true);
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
            duration: Phaser.Math.Between(1200, 1700),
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
