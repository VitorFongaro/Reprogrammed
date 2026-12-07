import Phaser from "phaser";
import PlayerCharacter from "../../characters/PlayerCharacter";
import CosmoCompanion from "../../characters/CosmoCompanion";
import DialogueBox from "../../ui/DialogueBox";
import Music from "../../ui/Music";
import { enterScene, save as saveProgress } from "../../state/progress";
// Cartão da artista da animação do menu, no tamanho da tela (ver OptionsScene).
import creditSusane from "../../assets/images/creditos/susane_ramos_jogo.png";

// Fim do jogo — o OBSERVATÓRIO no alto da Elysium, logo depois da ADA. Cutscene
// curta, no papel do saguão (cap. 1) e do elevador (cap. 2): a Artemis vai até a
// janela panorâmica e vê a cidade. As janelas dos prédios começam acesas em
// VERMELHO e piscando todas JUNTAS (o ritmo da ADA); quando os chips desligam,
// cada uma passa a acender e apagar no próprio tempo, em cores quentes. Depois,
// o cartão "FIM DO CAPÍTULO 3" e os CRÉDITOS, que voltam ao menu.
//
// Tudo desenhado no código (céu, Lua, prédios, telescópio), sem arte nova.
// Grava o save aqui, para o CONTINUAR de quem terminou o jogo trazer de volta o
// final em vez da luta com a ADA.

const WIDTH = 1280;
const HEIGHT = 720;

// Janela panorâmica: o céu e a cidade ficam dentro dela.
const WIN = { x: 120, y: 56, w: 1040, h: 404 };
const HORIZON = WIN.y + WIN.h;
const FLOOR_Y = 600;              // pés da Artemis
const WINDOW_SPOT_X = 560;        // onde ela para, olhando a cidade

const RED = 0xff2a4a;
const WARM = [0xffd27a, 0xffe9b0, 0xffb347, 0x9be7ff, 0xfff4dc];
const LUA_COLOR = "#51e36b";
const ADA_PULSE_MS = 900;
const CREDITS_SPEED = 48;         // px/s; segurar ESPAÇO acelera

const ARRIVAL_SCRIPT = [
    { speaker: "COSMO", text: "O observatório. Dá para ver a cidade inteira daqui." },
    { speaker: "COSMO", text: "Olha as janelas, Artemis. Todas piscando juntas... no mesmo ritmo." }
];

// A linha do SISTEMA solta a cidade (onEnter): é o fim do laço dela, visto de fora.
const FREEDOM_SCRIPT = (freeCity) => [
    { speaker: "SISTEMA", text: "> chips neurais: desconectados", onEnter: freeCity },
    { speaker: "COSMO", text: "...Agora cada uma acende quando quer." },
    { speaker: "SISTEMA", text: "> bloqueio de sinal: removido" },
    { speaker: "LUA", color: LUA_COLOR, text: "Cosmo? Artemis? O sinal está limpo. Pela primeira vez em anos." },
    { speaker: "LUA", color: LUA_COLOR, text: "As pessoas lá embaixo estão acordando sem ninguém decidindo por elas." },
    { speaker: "LUA", color: LUA_COLOR, text: "Vai ser confuso. Às vezes vai doer. Mas vai ser delas." },
    { speaker: "COSMO", text: "E você, Artemis? Ninguém mais te dá ordem. Nem a ADA... nem a gente." },
    { speaker: "COSMO", text: "O próximo passo é só seu." }
];

const SUMMARY_LINES = [
    "repita vao vezes :  placas = placas + faixas",
    "enquanto temp > 40 :  temp = temp - passo",
    "para cada placa em placas :  energia = energia + placa",
    "enquanto conectados > 0 :  conectados = conectados - lote"
];

// A fonte VCR não tem o travessão longo: separadores com "-".
const CREDITS = [
    { text: "REPROGRAMMED", size: 56, color: "#4ad6ff", gap: 70 },
    { text: "um jogo sobre lógica de programação", size: 18, color: "#9aa0b8", gap: 110 },

    { text: "DESENVOLVIMENTO", size: 22, color: "#ffb347", gap: 40 },
    { text: "Vitor Fongaro", size: 26, gap: 34 },
    { text: "Ryan Ramos", size: 26, gap: 44 },
    { text: "Trabalho de Conclusão de Curso", size: 16, color: "#9aa0b8", gap: 100 },

    // Em destaque, com o cartão dela: a animação da Artemis que abre o jogo.
    { text: "ANIMAÇÃO DO MENU", size: 22, color: "#ffb347", gap: 40 },
    { text: "Susane Ramos", size: 30, color: "#ffffff", gap: 30 },
    { text: "Game Animation / Motion Design / Graphic Design", size: 16, color: "#b48cff", gap: 26 },
    { image: "credit-susane", height: 213, gap: 100 },

    { text: "ARTE DE TERCEIROS", size: 22, color: "#ffb347", gap: 40 },
    { text: "Post Apoc Shelter e Post Apoc Office - 0-mem0ry", gap: 30 },
    { text: "Sci-Fi Facility - Murphy's Dad", gap: 30 },
    { text: "Tiles de parede e piso - Trevor Pupkin", gap: 30 },
    { text: "biped_robot - Silver Ink (CC BY-SA 4.0)", gap: 30 },
    { text: "Free Drones Pack - CraftPix", gap: 30 },
    { text: "SteamRobotsPack, Bot Wheel e RC Car", gap: 30 },
    { text: "Pixel Top-Down Maid Character - TT666_ayaya", gap: 30 },
    { text: "Complete UI Essential Pack - Crusenho Agus Hennihuno (CC BY 4.0)", gap: 30 },
    { text: "Super Pixel Effects Gigapack e Fantasy FX Pack 3", gap: 26 },
    { text: "Will Tice / unTied Games", gap: 90 },

    { text: "SONS E FONTES", size: 22, color: "#ffb347", gap: 40 },
    { text: "Interface Sounds - Kenney (CC0)", gap: 30 },
    { text: "SweetSounds SFX - Coffee \"Valen\" Bat", gap: 30 },
    { text: "m6x11plus - Daniel Linssen", gap: 30 },
    { text: "VCR OSD Mono - Riciery Leal", gap: 90 },

    { text: "FEITO COM APOIO DE IA", size: 22, color: "#ffb347", gap: 40 },
    { text: "Músicas geradas por IA", gap: 30 },
    { text: "ADA - PixelLab  ::  Artemis - sprites gerados por IA", gap: 30 },
    { text: "Puzzles do térreo e do núcleo - Google Gemini", gap: 30 },
    { text: "Arte por script e código - com um agente de IA", gap: 90 },

    { text: "FERRAMENTAS", size: 22, color: "#ffb347", gap: 40 },
    { text: "Phaser  ::  Vite  ::  Node.js  ::  Supabase", gap: 30 },
    { text: "Aseprite  ::  Tiled", gap: 160 },

    { text: "OBRIGADO POR JOGAR", size: 34, color: "#51e36b", gap: 0 }
];

export default class ObservatorioScene extends Phaser.Scene {
    constructor() {
        super("cap3-observatorio");
    }

    preload() {
        PlayerCharacter.preload(this);
        CosmoCompanion.preload(this);
        Music.preload(this, "menu");
        this.load.image("credit-susane", creditSusane);
    }

    create() {
        this.cameras.main.setBackgroundColor("#050505");
        this.cameras.main.fadeIn(900, 0, 0, 0);
        this.freed = false;
        this.windows = [];
        this.credits = null;

        // Checkpoint do fim: o CONTINUAR de quem terminou volta para cá.
        enterScene("cap3-observatorio");
        saveProgress().catch(() => {});

        this.drawSky();
        this.drawCity();
        this.drawRoom();
        this.createAndroid();
        this.cosmo = new CosmoCompanion(this, this.artemis);
        this.dialogue = new DialogueBox(this);

        // O ritmo da ADA: todas as janelas pulsando no mesmo compasso.
        this.adaPulse = this.tweens.addCounter({
            from: 0.35, to: 1, duration: ADA_PULSE_MS, yoyo: true, repeat: -1,
            ease: "Sine.easeInOut",
            onUpdate: (tween) => {
                if (this.freed) return;
                const v = tween.getValue();
                this.windows.forEach((w) => w.setAlpha(v));
            }
        });

        this.walkToWindow(() => {
            this.dialogue.play(ARRIVAL_SCRIPT, () => {
                this.dialogue.play(FREEDOM_SCRIPT(() => this.freeCity()), () => this.finish());
            });
        });
    }

    update(time, delta) {
        this.cosmo?.update(time, delta);
        this.scrollCredits(delta);
    }

    // Troca de tela: apaga a anterior inteira (objetos, tweens e timers).
    clearStage() {
        this.cosmo = null;
        this.tweens.killAll();
        this.time.removeAllEvents();
        this.children.removeAll(true);
    }

    // --- Cenário -------------------------------------------------------------

    drawSky() {
        const g = this.add.graphics().setDepth(-30);
        g.fillGradientStyle(0x05061a, 0x05061a, 0x2a1640, 0x2a1640, 1);
        g.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);

        // Estrelas piscando devagar.
        for (let i = 0; i < 90; i += 1) {
            const x = Phaser.Math.Between(WIN.x + 4, WIN.x + WIN.w - 4);
            const y = Phaser.Math.Between(WIN.y + 4, HORIZON - 150);
            const size = Math.random() < 0.15 ? 3 : 2;
            const star = this.add.rectangle(x, y, size, size, 0xe8e6ff, Phaser.Math.FloatBetween(0.3, 0.9)).setDepth(-29);
            this.tweens.add({
                targets: star, alpha: 0.1, duration: Phaser.Math.Between(900, 2600),
                yoyo: true, repeat: -1, delay: Phaser.Math.Between(0, 2000)
            });
        }

        // A Lua, com a colônia rebelde: um ponto verde que pisca na borda escura.
        const moon = { x: 940, y: 150, r: 58 };
        this.add.circle(moon.x, moon.y, moon.r + 18, 0xe8e6d8, 0.06).setDepth(-28);
        this.add.circle(moon.x, moon.y, moon.r, 0xe2dfcf).setDepth(-28);
        this.add.circle(moon.x + 16, moon.y - 6, moon.r - 4, 0x05061a, 0.18).setDepth(-28);
        [[-22, -18, 11], [14, 20, 8], [-6, 26, 6], [24, -24, 5]].forEach(([dx, dy, r]) => {
            this.add.circle(moon.x + dx, moon.y + dy, r, 0xbfbba8).setDepth(-27);
        });
        const colony = this.add.rectangle(moon.x + 30, moon.y + 30, 4, 4, 0x51e36b).setDepth(-27);
        this.tweens.add({ targets: colony, alpha: 0.15, duration: 700, yoyo: true, repeat: -1 });
    }

    // Três camadas de prédios; só as duas da frente têm janelas acesas.
    drawCity() {
        const layers = [
            { color: 0x1a1230, minH: 120, maxH: 230, minW: 50, maxW: 90, lit: false, depth: -26 },
            { color: 0x120c22, minH: 80, maxH: 190, minW: 60, maxW: 110, lit: true, depth: -25 },
            { color: 0x0a0714, minH: 40, maxH: 140, minW: 70, maxW: 130, lit: true, depth: -24 }
        ];
        layers.forEach((layer) => {
            const g = this.add.graphics().setDepth(layer.depth);
            let x = WIN.x - Phaser.Math.Between(0, 40);
            while (x < WIN.x + WIN.w) {
                const w = Phaser.Math.Between(layer.minW, layer.maxW);
                const h = Phaser.Math.Between(layer.minH, layer.maxH);
                const left = Math.max(x, WIN.x);
                const right = Math.min(x + w, WIN.x + WIN.w);
                g.fillStyle(layer.color, 1).fillRect(left, HORIZON - h, right - left, h);
                // Antena com luz em alguns prédios altos.
                if (h > layer.maxH - 30 && right - left > 20) {
                    g.fillRect(left + (right - left) / 2 - 1, HORIZON - h - 18, 2, 18);
                }
                if (layer.lit) this.addWindows(left, right, HORIZON - h, layer.depth + 0.5);
                x += w + Phaser.Math.Between(4, 18);
            }
        });
    }

    addWindows(left, right, top, depth) {
        for (let y = top + 10; y < HORIZON - 8; y += 14) {
            for (let x = left + 8; x < right - 8; x += 12) {
                if (Math.random() < 0.45) continue;
                const w = this.add.rectangle(x, y, 5, 6, RED).setDepth(depth);
                this.windows.push(w);
            }
        }
    }

    // A sala: moldura da janela, parapeito, chão com o reflexo e o telescópio.
    drawRoom() {
        const g = this.add.graphics().setDepth(-20);
        // Parede em volta da janela.
        g.fillStyle(0x0c0d14, 1);
        g.fillRect(0, 0, WIDTH, WIN.y);
        g.fillRect(0, 0, WIN.x, HORIZON + 40);
        g.fillRect(WIN.x + WIN.w, 0, WIDTH - WIN.x - WIN.w, HORIZON + 40);
        // Moldura e montantes.
        g.lineStyle(10, 0x2a2e40, 1).strokeRect(WIN.x, WIN.y, WIN.w, WIN.h);
        g.fillStyle(0x2a2e40, 1);
        for (let i = 1; i < 4; i += 1) g.fillRect(WIN.x + (WIN.w / 4) * i - 4, WIN.y, 8, WIN.h);
        g.fillRect(WIN.x, WIN.y + 130, WIN.w, 6);
        g.lineStyle(2, 0x4ad6ff, 0.25).strokeRect(WIN.x - 8, WIN.y - 8, WIN.w + 16, WIN.h + 16);
        // Parapeito.
        g.fillStyle(0x1c1f2c, 1).fillRect(WIN.x - 20, HORIZON, WIN.w + 40, 22);
        g.fillStyle(0x3a3f55, 1).fillRect(WIN.x - 20, HORIZON, WIN.w + 40, 4);
        // Chão.
        g.fillStyle(0x08090f, 1).fillRect(0, HORIZON + 22, WIDTH, HEIGHT - HORIZON - 22);
        g.fillStyle(0x4ad6ff, 0.05).fillRect(WIN.x, HORIZON + 30, WIN.w, 90);
        g.lineStyle(1, 0x1c1f2c, 1);
        for (let x = 0; x < WIDTH; x += 80) g.lineBetween(x, HORIZON + 22, x - 40, HEIGHT);

        // Telescópio à direita, apontado para a Lua.
        const t = this.add.graphics().setDepth(FLOOR_Y - 10);
        const base = { x: 1010, y: FLOOR_Y };
        t.lineStyle(5, 0x3a3f55, 1);
        t.lineBetween(base.x, base.y - 90, base.x - 34, base.y);
        t.lineBetween(base.x, base.y - 90, base.x + 34, base.y);
        t.lineBetween(base.x, base.y - 90, base.x, base.y);
        t.fillStyle(0x2a2e40, 1).fillCircle(base.x, base.y - 92, 8);
        const tube = this.add.rectangle(base.x - 6, base.y - 112, 150, 24, 0x3a3f55)
            .setAngle(-32).setDepth(FLOOR_Y - 9);
        tube.setStrokeStyle(2, 0x5b6178);
        this.add.rectangle(base.x + 54, base.y - 150, 22, 32, 0x4ad6ff, 0.5).setAngle(-32).setDepth(FLOOR_Y - 9);

        // Scanlines.
        const scan = this.add.graphics().setDepth(5);
        scan.lineStyle(1, 0x000000, 0.35);
        for (let y = 0; y < HEIGHT; y += 4) scan.lineBetween(0, y, WIDTH, y);
    }

    // --- Cutscene -------------------------------------------------------------

    createAndroid() {
        PlayerCharacter.createAnimations(this);
        const sprite = this.add.sprite(-60, FLOOR_Y - 48, PlayerCharacter.idleTexture("east"), 0)
            .setScale(3).setDepth(FLOOR_Y);
        // O Cosmo segue `sprite` e olha para `lastDirection`.
        this.artemis = { sprite, lastDirection: "east" };
    }

    walkToWindow(onArrive) {
        const { sprite } = this.artemis;
        sprite.play(PlayerCharacter.idleTexture("east"));
        this.tweens.add({
            targets: sprite, x: WINDOW_SPOT_X, duration: 3200, delay: 500,
            onComplete: () => {
                sprite.stop();
                sprite.setTexture(PlayerCharacter.idleTexture("north"), 0);
                this.artemis.lastDirection = "north";
                this.time.delayedCall(500, onArrive);
            }
        });
    }

    // Os chips desligam: as janelas apagam em onda e voltam cada uma no seu tempo.
    freeCity() {
        if (this.freed) return;
        this.freed = true;
        this.adaPulse?.stop();
        this.cameras.main.flash(300, 255, 255, 255, false);
        this.windows.forEach((w) => {
            w.setAlpha(0);
            this.time.delayedCall(Phaser.Math.Between(300, 4200), () => {
                w.setFillStyle(Phaser.Utils.Array.GetRandom(WARM));
                w.setAlpha(Phaser.Math.FloatBetween(0.55, 1));
            });
        });
        // Daqui em diante, de vez em quando alguém acende ou apaga a própria luz.
        this.time.addEvent({
            delay: 140, loop: true, startAt: -4500,
            callback: () => {
                const w = Phaser.Utils.Array.GetRandom(this.windows);
                if (!w) return;
                if (w.alpha > 0.1) w.setAlpha(0);
                else w.setFillStyle(Phaser.Utils.Array.GetRandom(WARM)).setAlpha(Phaser.Math.FloatBetween(0.55, 1));
            }
        });
    }

    finish() {
        this.time.delayedCall(1200, () => {
            this.cameras.main.fadeOut(1200, 0, 0, 0);
            this.cameras.main.once("camerafadeoutcomplete", () => this.showEndCard());
        });
    }

    // --- Fim do capítulo e créditos ---------------------------------------------

    showEndCard() {
        this.clearStage();
        this.cameras.main.resetFX();
        this.cameras.main.fadeIn(600, 0, 0, 0);
        const overlay = this.add.container(0, 0).setDepth(950);

        overlay.add(this.add.text(WIDTH / 2, 170, "FIM DO CAPÍTULO 3", {
            fontFamily: "VCR", fontSize: "48px", color: "#f7f7f7"
        }).setOrigin(0.5));
        overlay.add(this.add.text(WIDTH / 2, 230, "REPETIÇÕES :: CONCLUÍDO", {
            fontFamily: "VCR", fontSize: "22px", color: "#51e36b"
        }).setOrigin(0.5));
        SUMMARY_LINES.forEach((line, index) => {
            const text = this.add.text(WIDTH / 2, 310 + index * 40, line, {
                fontFamily: "VCR", fontSize: "22px", color: "#4ad6ff"
            }).setOrigin(0.5).setAlpha(0);
            overlay.add(text);
            this.tweens.add({ targets: text, alpha: 1, duration: 400, delay: 600 + index * 350 });
        });
        const hint = this.add.text(WIDTH / 2, HEIGHT - 80, "[ESPAÇO] CONTINUAR", {
            fontFamily: "VCR", fontSize: "20px", color: "#5b6178"
        }).setOrigin(0.5);
        overlay.add(hint);
        this.tweens.add({ targets: hint, alpha: { from: 1, to: 0.25 }, duration: 700, yoyo: true, repeat: -1 });

        this.time.delayedCall(800, () => {
            this.input.keyboard.once("keydown-SPACE", () => {
                this.cameras.main.fadeOut(700, 0, 0, 0);
                this.cameras.main.once("camerafadeoutcomplete", () => this.rollCredits());
            });
        });
    }

    rollCredits() {
        this.clearStage();
        this.cameras.main.resetFX();
        this.cameras.main.fadeIn(700, 0, 0, 0);
        // O tema do menu fecha o jogo (troca a faixa do capítulo).
        Music.play(this, "menu");

        const roll = this.add.container(0, HEIGHT + 40);
        let y = 0;
        CREDITS.forEach((line) => {
            if (line.image) {
                // Cartão com a moldura dos módulos do menu (borda ciano).
                roll.add(this.add.rectangle(WIDTH / 2, y + line.height / 2, 416, line.height + 16, 0x0c0c12, 1)
                    .setStrokeStyle(3, 0x4ad6ff, 1));
                roll.add(this.add.image(WIDTH / 2, y + line.height / 2, line.image));
                y += line.height + (line.gap ?? 30);
                return;
            }
            roll.add(this.add.text(WIDTH / 2, y, line.text, {
                fontFamily: "VCR",
                fontSize: `${line.size ?? 20}px`,
                color: line.color ?? "#e8e8f0"
            }).setOrigin(0.5, 0));
            y += (line.size ?? 20) + (line.gap ?? 30);
        });
        // Para quando o "OBRIGADO POR JOGAR" chega ao meio da tela.
        this.credits = {
            roll,
            stopAt: HEIGHT / 2 - y + 10,
            space: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE)
        };
    }

    scrollCredits(delta) {
        const c = this.credits;
        if (!c || c.done) return;
        const fast = c.space.isDown ? 5 : 1;
        c.roll.y = Math.max(c.stopAt, c.roll.y - (CREDITS_SPEED * fast * delta) / 1000);
        if (c.roll.y === c.stopAt) {
            c.done = true;
            this.showBackToMenu();
        }
    }

    showBackToMenu() {
        const hint = this.add.text(WIDTH / 2, HEIGHT - 80, "[ESPAÇO] VOLTAR AO MENU", {
            fontFamily: "VCR", fontSize: "20px", color: "#5b6178"
        }).setOrigin(0.5);
        this.tweens.add({ targets: hint, alpha: { from: 1, to: 0.25 }, duration: 700, yoyo: true, repeat: -1 });
        // Espera soltar o ESPAÇO de acelerar antes de aceitar o próximo.
        this.time.delayedCall(900, () => {
            this.input.keyboard.once("keydown-SPACE", () => {
                this.cameras.main.fadeOut(800, 0, 0, 0);
                this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start("game-scene"));
            });
        });
    }
}
