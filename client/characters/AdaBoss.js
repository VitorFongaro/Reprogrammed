import Phaser from "phaser";
import Effects from "../ui/Effects";
import Sfx from "../ui/Sfx";
import { MovementTracker, sectorRect, planOverwrite, planFragments } from "../utils/adaPatterns";
import idleUrl from "../assets/sprites/boss/ada/idle.png";
import castUrl from "../assets/sprites/boss/ada/cast.png";
import ultimateUrl from "../assets/sprites/boss/ada/ultimate.png";
import hurtUrl from "../assets/sprites/boss/ada/hurt.png";
import defeatUrl from "../assets/sprites/boss/ada/defeat.png";

// ADA — boss final do jogo, FASE 1: a luta NO MAPA, em tempo real (o mesmo
// esquema da WITCH no hall). Depois vem a FASE 2, o combate por turnos da
// BattleScene com o AdaFight (NucleoScene.startFight).
//
// Ela não anda: FLUTUA sobre o anel e, entre um golpe e outro, desliza para
// outro ponto da arena. Cada golpe é uma ROTINA declarada como um "spell card"
// do Touhou (o nome entra pela direita no alto da tela) e é bullet hell de
// verdade: anéis, espirais, balas que param no ar e depois miram. A leitura é
// o que salva, não a velocidade: tudo é avisado e tem brecha.
//
// O núcleo dela é BLINDADO enquanto luta: o [R] entra na câmara lenta (serve
// para desviar) mas não a reprograma. É preciso DESESTABILIZÁ-LA (barra no
// topo), e as duas estratégias valem, como na WITCH:
//   - sobreviver: cada rotina que ela termina custa estabilidade;
//   - bater: depois de cada rotina ela RECALIBRA por um instante (azulada,
//     com faíscas) e o [F] ali custa bem mais. Fora disso, o campo dela apara.
// Na metade ela entra em FÚRIA: cada rotina ganha uma camada e o LAÇO
// INFINITO entra no ciclo. Zerada, fica SOBRECARREGADA por TIRED_MS: é a
// janela do [R], que abre a fase 2.
//
// Rotinas (as quatro da ficha de personagem, e o laço na fúria):
//   JULGAMENTO — anéis se fecham no chão onde a Artemis está; cai o raio e o
//                ponto do impacto solta dois anéis de balas defasados.
//   HEXÁGONOS  — hexágonos orbitam a ADA e cada um cospe uma corrente de
//                balas; as correntes varrem a sala devagar, como ponteiros.
//                No fim, os hexágonos estouram em anéis.
//   FOICE      — meias-luas cortam a sala na mira da Artemis deixando balas
//                PARADAS no rastro; cada uma, pouco depois, mira e dispara.
//   PILARES    — anéis de pilares de energia sobem do chão em volta dela, cada
//                anel com UMA brecha que gira; junto, flores lentas de balas.
//   SOBRESCRITA — uma grade cobre a arena e a ADA reescreve linhas e colunas
//                numa ORDEM que ela mostra de uma vez (1, 2, 3...): ler a ordem
//                é achar a rota. Começa pelo pedaço onde a Artemis mais fica.
//   LAÇO       — (fúria) quatro braços de espiral que giram e, no meio, mudam
//                de sentido; leques mirados de tempos em tempos.
//
// A FÚRIA evolui as rotinas em vez de só acelerar (cada uma ganha uma regra):
//   JULGAMENTO + FRAGMENTAÇÃO — depois dos raios, a arena se parte em setores
//                e dois são APAGADOS por um instante (um deles, o preferido).
//   HEXÁGONOS + HISTÓRICO — um hexágono ECO refaz o caminho da Artemis com
//                1,5 s de atraso (o trecho que ele vai percorrer aparece antes).
//   FOICE + REFERENCIAL — as balas paradas giram em volta da ADA antes de
//                mirar: o "lado seguro" muda de lugar.
//   SOBRESCRITA — mais alvos, mais rápido. PILARES — os anéis voltam.
//
// A ADA OBSERVA a Artemis (utils/adaPatterns: MovementTracker): o setor onde
// ela mais fica entra na mira da sobrescrita e da fragmentação, sempre com uma
// varredura vermelha sobre o setor antes (nunca de surpresa). O resumo vai para
// a fase 2 (movementProfile), que usa o lado preferido.
//
// Se registra como inimigo (registerEnemy) por um colisor nos pés dela: a
// Artemis não atravessa, o [F] da sala chega em takeMeleeHit e o update vem do
// loop da sala. Tudo usa o relógio da cena, então o [R] desacelera ela também.

const IDLE_FRAME = 80;
const BIG_FRAME = 112;
const SCALE = 2;
const FEET_DY = 60;                  // do centro do sprite aos pés (y-sort)
const BODY = { w: 52, h: 34, dy: 47 };
const RED = 0xff2a4a;
const RED_DIM = 0x8a1020;
const RECALIB_TINT = 0x8fd8ff;
const TIRED_TINT = 0x9a9aaa;

const STAMINA_MAX = 100;
const TIRE_PER_SPELL = 20;           // só sobrevivendo: 5 rotinas (fúria a partir da 3ª)
const TIRE_PER_HIT = 16;             // cada [F] na recalibragem
const HIT_COOLDOWN_MS = 350;
const RAGE_AT = 50;
const TIRED_MS = 6500;               // janela do [R]
const RECALIB_MS = 1600;             // guarda aberta depois de cada rotina
const HOVER_MS = 900;
const FIRST_SPELL_MS = 700;
const CAST_HAND_MS = 330;            // quadro da mão erguida no cast
const ULT_HAND_MS = 550;             // quadro dos braços no alto no especial
const LACO_EVERY = 3;                // na fúria, o laço a cada 3 rotinas

const HAZARD_DAMAGE = 4;
const WAVE_DAMAGE = 4;
const WAVE_SPEED = 300;
const WAVE_HALF_W = 44;
const WAVE_HALF_T = 14;

const SPELLS = ["julgamento", "hexagonos", "sobrescrita", "foice", "pilares"];
const SPELL_NAMES = {
    julgamento: "JULGAMENTO",
    hexagonos: "HEXÁGONOS RECURSIVOS",
    sobrescrita: "SOBRESCRITA",
    foice: "FOICE DE ENERGIA",
    pilares: "PILARES DO NÚCLEO",
    laco: "LAÇO INFINITO"
};
// Duração de cada rotina; na fúria, as que ganham uma etapa duram mais.
const SPELL_MS = { julgamento: 3800, hexagonos: 4600, sobrescrita: 4700, foice: 4400, pilares: 4200, laco: 5600 };
const RAGE_SPELL_MS = { julgamento: 4900, sobrescrita: 5100, foice: 5400 };
const BIG = new Set(["julgamento", "pilares", "laco", "sobrescrita"]);

// Leitura do movimento (MovementTracker): grade de setores e cadência.
const TRACK = { cols: 3, rows: 2, everyMs: 250, minShare: 0.4 };
const TRAIL_MS = 3000;               // quanto do caminho da Artemis fica guardado

// SOBRESCRITA: grade, tempo do aviso até o 1º alvo, intervalo e duração.
const GRID = { cols: 5, rows: 3 };
const OVERWRITE_LEAD_MS = 1300;
const OVERWRITE_STEP_MS = 650;
const OVERWRITE_STEP_RAGE_MS = 560;
const OVERWRITE_ACTIVE_MS = 520;

// FRAGMENTAÇÃO (fúria do julgamento): aviso e tempo apagado.
const FRAGMENT_AT_MS = 2250;
const FRAGMENT_WARN_MS = 1100;
const FRAGMENT_ACTIVE_MS = 1300;

// ECO (fúria dos hexágonos): atraso em relação ao caminho dela.
const ECHO_DELAY_MS = 1500;
const ECHO_HIT_R = 22;

// REFERENCIAL (fúria da foice): quanto o campo de balas gira, e em quanto tempo.
const ROTATE_AT_MS = 1250;
const ROTATE_WARN_MS = 450;
const ROTATE_MS = 900;
const ROTATE_DEG = 35;

const HUD = { x: 640, y: 22, w: 300, h: 8 };
const BANNER = { x: 1244, y: 124 };

export default class AdaBoss {
    static preload(scene) {
        [["ada-idle", idleUrl, IDLE_FRAME], ["ada-cast", castUrl, BIG_FRAME], ["ada-ultimate", ultimateUrl, BIG_FRAME],
            ["ada-hurt", hurtUrl, BIG_FRAME], ["ada-defeat", defeatUrl, BIG_FRAME]].forEach(([key, url, size]) => {
            if (!scene.textures.exists(key)) scene.load.spritesheet(key, url, { frameWidth: size, frameHeight: size });
        });
        Effects.preload(scene);
        Sfx.preload(scene);
    }

    static createAnimations(scene) {
        const a = scene.anims;
        const make = (key, sheet, start, end, rate, repeat) => {
            if (!a.exists(key)) a.create({ key, frames: a.generateFrameNumbers(sheet, { start, end }), frameRate: rate, repeat });
        };
        make("ada-idle-s", "ada-idle", 4, 7, 4, -1);
        make("ada-cast-s", "ada-cast", 0, 8, 12, 0);
        make("ada-ultimate-s", "ada-ultimate", 0, 8, 9, 0);
        make("ada-hurt-s", "ada-hurt", 0, 6, 14, 0);
        make("ada-defeat-s", "ada-defeat", 0, 8, 8, 0);
        Effects.createAnimations(scene);
        make("ada-dizzy", "fx-dizzy", 0, 23, 14, -1);
    }

    // `arena`: a elipse do anel ({ cx, cy, rx, ry }), onde ela flutua.
    constructor(scene, x, y, { arena } = {}) {
        this.scene = scene;
        // Interface do registerEnemy / tryMelee da sala.
        this.type = "ada";
        this.def = { name: "ADA", contactDamage: 0 };
        this.disabled = true;               // só entra na luta no start()

        this.home = { x, y };
        this.arena = arena ?? { cx: x, cy: y + 60, rx: 320, ry: 180 };
        this.stamina = STAMINA_MAX;
        this.state = "idle";
        this.enraged = false;
        this.spellCount = 0;
        this.sinceLaco = 0;
        this.token = 0;
        this.nextHitAt = 0;
        this.timers = [];       // delayedCalls da rotina em curso (limpos no clearField)
        this.field = [];        // gráficos e sprites no chão/no ar desta rotina
        this.hazards = [];      // círculos de dano (raios, pilares)
        this.waves = [];        // meias-luas da foice
        this.frozen = [];       // balas paradas da foice, esperando a hora de mirar
        this.tick = null;       // quadro a quadro da rotina (hexágonos, laço)
        this.tracker = new MovementTracker(scene.bounds, { cols: TRACK.cols, rows: TRACK.rows });
        this.nextSample = 0;
        this.trail = [];        // caminho recente dos pés da Artemis (eco)
        this.volleyId = 0;

        AdaBoss.createAnimations(scene);
        this.createTextures();

        this.halo = scene.add.ellipse(x, y + 70, 120, 34, RED, 0.18).setDepth(y - 1);
        scene.tweens.add({ targets: this.halo, alpha: 0.06, duration: 1200, yoyo: true, repeat: -1 });
        this.view = scene.add.sprite(x, y, "ada-idle", 4).setScale(SCALE).setDepth(y + FEET_DY);
        this.view.play("ada-idle-s");
        this.float = scene.tweens.add({ targets: this, bob: { from: 0, to: -6 }, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        this.bob = 0;

        // O colisor (pés dela) é o `sprite` que a sala conhece.
        this.sprite = scene.add.zone(x, y + BODY.dy, BODY.w, BODY.h);
        scene.physics.add.existing(this.sprite);
        this.sprite.body.setImmovable(true);
        this.drawHud();
        scene.registerEnemy(this);
    }

    get x() { return this.view.x; }
    get y() { return this.view.y + 30; }

    // --- Ciclo ------------------------------------------------------------------

    start() {
        this.disabled = false;
        this.state = "hover";
        this.hudGroup.forEach((o) => o.setVisible(true));
        this.updateHud();
        this.later(FIRST_SPELL_MS, () => this.castNext(), true);
    }

    update() {
        const s = this.scene;
        this.view.y = this.baseY() + this.bob;
        this.view.setDepth(this.baseY() + FEET_DY);
        this.halo.setPosition(this.view.x, this.baseY() + 70).setDepth(this.baseY() - 1);
        this.dizzy?.setPosition(this.view.x, this.view.y - 86);
        if (this.sprite.body) {
            this.sprite.body.reset(this.view.x, this.baseY() + BODY.dy);
        }
        if (this.disabled) return;
        const now = s.time.now;
        this.observe(now);
        this.updateHazards(now);
        this.updateWaves(now);
        this.updateFrozen(now);
        if (this.tick) {
            try {
                this.tick(now);
            } catch (error) {
                console.error("[ADA]", error);
                this.tick = null;
            }
        }
        if (this.state === "tired") {
            this.updateHud();
            if (now >= this.tiredUntil) this.recoverFromTired();
        }
    }

    // A posição de verdade (sem o balanço da flutuação).
    baseY() {
        return this.restY ?? this.home.y;
    }

    // delayedCall da rotina: morre junto com ela (clearField) e só roda se a
    // ADA ainda estiver no mesmo golpe.
    later(ms, fn, any = false) {
        const token = this.token;
        const t = this.scene.time.delayedCall(ms, () => {
            if (token !== this.token || this.disabled) return;
            if (!any && this.state !== "cast") return;
            try {
                fn();
            } catch (error) {
                console.error("[ADA]", error);
            }
        });
        this.timers.push(t);
        return t;
    }

    castNext() {
        if (this.disabled || this.state !== "hover") return;
        let kind = SPELLS[this.spellCount % SPELLS.length];
        if (this.enraged && (this.lacoPending || this.sinceLaco >= LACO_EVERY)) {
            kind = "laco";
            this.lacoPending = false;
            this.sinceLaco = 0;
        } else {
            this.spellCount += 1;
            this.sinceLaco += 1;
        }
        this.token += 1;
        this.state = "cast";
        this.banner(kind);
        const big = BIG.has(kind);
        this.view.clearTint();
        this.view.play(big ? "ada-ultimate-s" : "ada-cast-s");
        this.view.once("animationcomplete", () => {
            if (this.state === "cast") this.view.play("ada-idle-s");
        });
        Effects.play(this.scene, "fx-charge", this.view.x, this.view.y - 20, { scale: 0.8, depth: 831 }).setTint(RED);
        Sfx.play(this.scene, "hack", 0.45);
        this.later(big ? ULT_HAND_MS : CAST_HAND_MS, () => this[kind]());
        this.later(this.enraged ? RAGE_SPELL_MS[kind] ?? SPELL_MS[kind] : SPELL_MS[kind], () => this.afterSpell());
    }

    afterSpell() {
        this.clearSpell();
        this.drain(TIRE_PER_SPELL);
        if (this.state === "tired" || this.disabled) return;
        // Recalibra: guarda aberta para o [F].
        this.state = "recalib";
        this.token += 1;
        this.view.play("ada-hurt-s");
        this.view.once("animationcomplete", () => {
            if (this.state === "recalib") this.view.setFrame(3);
        });
        this.view.setTint(RECALIB_TINT);
        this.recalibFx = this.scene.time.addEvent({
            delay: 260, loop: true, callback: () => Effects.play(this.scene, "fx-spark",
                this.view.x + Phaser.Math.Between(-26, 26), this.view.y + Phaser.Math.Between(-40, 30), { scale: 0.3, depth: 831 })
        });
        this.later(RECALIB_MS, () => this.hover(), true);
    }

    // Desliza para outro ponto do anel, longe da Artemis, e declara a próxima.
    hover() {
        this.recalibFx?.remove();
        this.recalibFx = null;
        if (this.disabled || this.state === "tired") return;
        this.state = "hover";
        this.view.clearTint();
        this.view.play("ada-idle-s");
        const p = this.scene.player.sprite;
        const { cx, cy, rx, ry } = this.arena;
        let target = { x: cx, y: cy - 60 };
        for (let i = 0; i < 8; i += 1) {
            const c = { x: cx + Phaser.Math.Between(-rx * 0.6, rx * 0.6), y: cy - ry * 0.55 + Phaser.Math.Between(-20, 40) };
            target = c;
            if (Phaser.Math.Distance.Between(c.x, c.y, p.x, p.y) > 170) break;
        }
        const ghostEvery = this.scene.time.addEvent({
            delay: 70, loop: true, callback: () => {
                const g = this.scene.add.image(this.view.x, this.view.y, this.view.texture.key, this.view.frame.name)
                    .setScale(SCALE).setTint(RED).setAlpha(0.35).setDepth(this.view.depth - 1);
                this.scene.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
            }
        });
        this.restY = this.baseY();
        this.scene.tweens.add({
            targets: this, restY: target.y, duration: HOVER_MS, ease: "Sine.easeInOut"
        });
        this.scene.tweens.add({
            targets: this.view, x: target.x, duration: HOVER_MS, ease: "Sine.easeInOut",
            onComplete: () => {
                ghostEvery.remove();
                this.later(250, () => this.castNext(), true);
            }
        });
    }

    // --- Rotinas ------------------------------------------------------------------

    // JULGAMENTO: anéis se fecham no chão onde a Artemis está; raio; dois anéis
    // de balas saem do impacto, defasados.
    // Na fúria, o último raio mira onde ela VAI estar e, em vez de um quarto
    // raio, a arena se FRAGMENTA (fragmentation).
    julgamento() {
        const strikes = 3;
        for (let k = 0; k < strikes; k += 1) {
            this.later(k * 760, () => this.judgement(this.enraged && k === strikes - 1));
        }
        if (this.enraged) this.later(FRAGMENT_AT_MS, () => this.fragmentation());
    }

    // FRAGMENTAÇÃO: a arena se parte em setores (linhas tracejadas) e dois são
    // apagados por um instante; um deles é o preferido da Artemis, quando ela
    // tem um. Todo setor apagado tem vizinho de pé (utils/adaPatterns).
    fragmentation() {
        const s = this.scene;
        const b = s.bounds;
        const fav = this.favoredSector();
        if (fav) this.scanSector(fav.index);
        const gone = planFragments({ cols: TRACK.cols, rows: TRACK.rows, count: 2, favored: fav });
        const cuts = this.keep(s.add.graphics().setDepth(-2));
        cuts.lineStyle(2, RED, 0.6);
        for (let c = 1; c < TRACK.cols; c += 1) cuts.lineBetween(b.x + (c * b.w) / TRACK.cols, b.y, b.x + (c * b.w) / TRACK.cols, b.y + b.h);
        for (let r = 1; r < TRACK.rows; r += 1) cuts.lineBetween(b.x, b.y + (r * b.h) / TRACK.rows, b.x + b.w, b.y + (r * b.h) / TRACK.rows);
        Sfx.play(s, "hack", 0.5);
        gone.forEach((index) => {
            const r = sectorRect(index, b, TRACK.cols, TRACK.rows);
            const tele = this.keep(s.add.graphics().setDepth(-2));
            tele.fillStyle(RED, 0.1).fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
            this.dashRect(tele, r, RED, 0.8);
            const tag = this.keep(s.add.text((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, "setor = null", {
                fontFamily: "VCR", fontSize: "16px", color: "#ffd6de", backgroundColor: "#2a0710", padding: { x: 6, y: 3 }
            }).setOrigin(0.5).setDepth(905));
            s.tweens.add({ targets: tele, alpha: 0.45, duration: 140, yoyo: true, repeat: -1 });
            this.later(FRAGMENT_WARN_MS, () => {
                s.tweens.killTweensOf(tele);
                tele.destroy();
                tag.destroy();
                // Apagado: um vão escuro com borda acesa, que fere quem está dentro.
                const hole = this.keep(s.add.graphics().setDepth(-1));
                hole.fillStyle(0x12020a, 0.82).fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0)
                    .lineStyle(3, RED, 0.95).strokeRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
                this.overwriteFx(r, 420);
                for (let k = 0; k < 4; k += 1) {
                    this.later(k * 110, () => this.fx("fx-explosion", Phaser.Math.Between(r.x0 + 30, r.x1 - 30),
                        Phaser.Math.Between(r.y0 + 30, r.y1 - 30), { scale: 1.6, depth: 832 }));
                }
                this.hazardRect(r, 0, FRAGMENT_ACTIVE_MS);
                s.tweens.add({ targets: hole, alpha: 0, delay: FRAGMENT_ACTIVE_MS - 250, duration: 250 });
                s.cameras.main.shake(140, 0.004);
                Sfx.play(s, "bump", 0.7);
            });
        });
        this.later(FRAGMENT_WARN_MS + FRAGMENT_ACTIVE_MS, () => cuts.destroy());
    }

    judgement(predict) {
        const s = this.scene;
        const pos = predict ? this.predictPos(700) : { x: s.player.sprite.x, y: s.player.feetY };
        const g = this.keep(s.add.graphics().setDepth(-2));
        const ring = { r: 92 };
        Sfx.play(s, "select", 0.35, { detune: -400 });
        s.tweens.add({
            targets: ring, r: 30, duration: 800, ease: "Quad.easeIn",
            onUpdate: () => {
                g.clear()
                    .lineStyle(3, RED, 0.9).strokeEllipse(pos.x, pos.y, ring.r * 2, ring.r * 0.9)
                    .lineStyle(1, RED_DIM, 0.6).strokeEllipse(pos.x, pos.y, ring.r * 2.5, ring.r * 1.15);
            },
            onComplete: () => {
                g.destroy();
                if (this.state !== "cast") return;
                this.fx("fx-lightning", pos.x, pos.y - 50, { scale: 1.4 });
                this.fx("fx-burst", pos.x, pos.y, { scale: 1.1, depth: pos.y + 1 });
                this.hazard(pos.x, pos.y, 42, 0, 240);
                s.cameras.main.shake(120, 0.004);
                Sfx.play(s, "bump", 0.7);
                const n = this.enraged ? 16 : 12;
                const off = Math.random() * Math.PI * 2;
                for (let i = 0; i < n; i += 1) this.shoot(pos.x, pos.y, off + (i / n) * Math.PI * 2, 105, "ada-orb");
                this.later(220, () => {
                    for (let i = 0; i < n; i += 1) this.shoot(pos.x, pos.y, off + ((i + 0.5) / n) * Math.PI * 2, 75, "ada-rice");
                });
            }
        });
    }

    // HEXÁGONOS: os hexágonos orbitam e cada um cospe uma corrente de balas.
    hexagonos() {
        const s = this.scene;
        const n = this.enraged ? 8 : 6;
        const every = this.enraged ? 190 : 230;
        const hexes = Array.from({ length: n }, (_, k) => ({ a: (k / n) * Math.PI * 2, spr: this.loopFx("fx-portal", 0.42, RED) }));
        const start = s.time.now;
        let nextShot = start + 600;
        Sfx.play(s, "laser", 0.4);
        // Fúria: um hexágono ECO refaz o caminho da Artemis com atraso. O trecho
        // que ele ainda vai percorrer aparece como linha fina: é o aviso.
        const echo = this.enraged ? {
            spr: this.loopFx("fx-portal", 0.45, 0xb48cff),
            path: this.keep(s.add.graphics().setDepth(-2)),
            nextRing: start + 1400
        } : null;
        this.tick = (now) => {
            if (echo && now - start > 900) this.updateEcho(echo, now);
            const t = Math.min(1, (now - start) / 700);
            const r = 40 + t * 85;
            const cx = this.view.x;
            const cy = this.view.y + 10;
            const spin = (now - start) / 1000 * 0.35;
            hexes.forEach((h, k) => {
                const a = h.a + spin;
                h.x = cx + Math.cos(a) * r;
                h.y = cy + Math.sin(a) * r * 0.75;
                h.spr.setPosition(h.x, h.y);
                h.out = a + (k % 2 ? 0.55 : -0.55);
            });
            if (now >= nextShot) {
                nextShot = now + every;
                hexes.forEach((h) => this.shoot(h.x, h.y, h.out, 112, "ada-rice"));
            }
        };
        this.later(3500, () => {
            this.tick = null;
            hexes.forEach((h, i) => this.later(i * 60, () => {
                h.spr.destroy();
                this.fx("fx-explosion", h.x, h.y, { scale: 1.1 });
                for (let k = 0; k < 6; k += 1) this.shoot(h.x, h.y, (k / 6) * Math.PI * 2 + i, 85, "ada-orb");
                Sfx.play(s, "gun", 0.2);
            }));
        });
    }

    // SOBRESCRITA: a grade cobre a arena; os alvos (linha ou coluna) aparecem
    // TODOS de uma vez, numerados e com o "código" que ela vai escrever, e
    // disparam na ordem. Quem lê a ordem acha a rota. O primeiro alvo passa
    // pelo setor onde a Artemis mais fica (com a varredura antes).
    sobrescrita() {
        const s = this.scene;
        const b = s.bounds;
        const cellW = b.w / GRID.cols;
        const cellH = b.h / GRID.rows;
        const fav = this.favoredSector();
        let favored = null;
        if (fav) {
            const r = sectorRect(fav.index, b, TRACK.cols, TRACK.rows);
            favored = {
                col: Math.min(GRID.cols - 1, Math.floor(((r.x0 + r.x1) / 2 - b.x) / cellW)),
                row: Math.min(GRID.rows - 1, Math.floor(((r.y0 + r.y1) / 2 - b.y) / cellH))
            };
            this.scanSector(fav.index);
        }
        const seq = planOverwrite({ rows: GRID.rows, cols: GRID.cols, count: this.enraged ? 5 : 4, favored });
        const step = this.enraged ? OVERWRITE_STEP_RAGE_MS : OVERWRITE_STEP_MS;
        const lead = OVERWRITE_LEAD_MS + (fav ? 300 : 0);

        // A grade, fraca, para dar referência.
        const grid = this.keep(s.add.graphics().setDepth(-3));
        grid.lineStyle(1, RED, 0.22);
        for (let c = 1; c < GRID.cols; c += 1) grid.lineBetween(b.x + c * cellW, b.y, b.x + c * cellW, b.y + b.h);
        for (let r = 1; r < GRID.rows; r += 1) grid.lineBetween(b.x, b.y + r * cellH, b.x + b.w, b.y + r * cellH);

        seq.forEach((t, i) => {
            const r = t.kind === "col"
                ? { x0: b.x + t.index * cellW, y0: b.y, x1: b.x + (t.index + 1) * cellW, y1: b.y + b.h }
                : { x0: b.x, y0: b.y + t.index * cellH, x1: b.x + b.w, y1: b.y + (t.index + 1) * cellH };
            const tele = this.keep(s.add.graphics().setDepth(-2));
            tele.fillStyle(RED, 0.07).fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
            this.dashRect(tele, r, RED, 0.55);
            // Etiqueta: a ordem e o que ela vai escrever ali.
            const tag = `${i + 1} :: ${t.kind === "col" ? "coluna" : "linha"}[${t.index}] = 0`;
            // Coluna um pouco mais abaixo: não cai em cima da etiqueta da linha 0.
            const label = this.keep(s.add.text(r.x0 + 10, r.y0 + (t.kind === "col" ? 44 : 8), tag, {
                fontFamily: "VCR", fontSize: "15px", color: "#ffd6de", backgroundColor: "#2a0710", padding: { x: 5, y: 2 }
            }).setDepth(905));
            const at = lead + i * step;
            // Último aviso: a faixa acende um pouco antes de valer.
            this.later(Math.max(0, at - 380), () => {
                tele.fillStyle(RED, 0.16).fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
                label.setColor("#ffffff");
            });
            this.later(at, () => {
                tele.destroy();
                label.destroy();
                this.overwriteFx(r, OVERWRITE_ACTIVE_MS);
                this.hazardRect(r, 0, OVERWRITE_ACTIVE_MS);
                Sfx.play(s, "bump", 0.45, { detune: -200 * i });
                s.cameras.main.shake(80, 0.002);
            });
        });
    }

    // Posição do caminho dela `ms` atrás (amostra mais próxima).
    trailAt(t) {
        let best = this.trail[0];
        for (let i = 0; i < this.trail.length; i += 1) {
            if (this.trail[i].t > t) break;
            best = this.trail[i];
        }
        return best;
    }

    updateEcho(echo, now) {
        const s = this.scene;
        const pos = this.trailAt(now - ECHO_DELAY_MS);
        if (!pos) return;
        // O que vem pela frente (o caminho dela de 1,5 s atrás até agora).
        echo.path.clear().lineStyle(2, 0xb48cff, 0.45);
        const ahead = this.trail.filter((p) => p.t >= now - ECHO_DELAY_MS && p.t <= now - ECHO_DELAY_MS + 900);
        ahead.forEach((p, i) => { if (i) echo.path.lineBetween(ahead[i - 1].x, ahead[i - 1].y, p.x, p.y); });
        echo.x = pos.x;
        echo.y = pos.y;
        echo.spr.setPosition(pos.x, pos.y - 10);
        const p = s.player;
        if (Phaser.Math.Distance.Between(p.sprite.x, p.feetY, pos.x, pos.y) <= ECHO_HIT_R) s.damagePlayer(3);
        if (now >= echo.nextRing) {
            echo.nextRing = now + 800;
            for (let k = 0; k < 6; k += 1) this.shoot(pos.x, pos.y - 10, (k / 6) * Math.PI * 2 + now / 500, 80, "ada-orb");
        }
    }

    // FOICE: meias-luas na mira deixam balas paradas; cada uma mira depois.
    foice() {
        this.volley();
        this.later(1700, () => this.volley());
    }

    volley() {
        const s = this.scene;
        const n = this.enraged ? 5 : 3;
        this.volleyId += 1;
        const vid = this.volleyId;
        if (this.enraged) this.later(ROTATE_AT_MS, () => this.rotateVolley(vid));
        const aim = Phaser.Math.Angle.Between(this.view.x, this.view.y, s.player.sprite.x, s.player.sprite.y);
        Sfx.play(s, "laser", 0.6);
        this.fx("fx-impact", this.view.x + Math.cos(aim) * 40, this.view.y + Math.sin(aim) * 40, { scale: 1.3, angle: Phaser.Math.RadToDeg(aim) + 90 });
        for (let k = 0; k < n; k += 1) {
            const angle = aim + Phaser.Math.DegToRad((k - (n - 1) / 2) * 22);
            const sprite = this.loopFx("fx-impact", 1.45, RED).setPosition(this.view.x, this.view.y)
                .setAngle(Phaser.Math.RadToDeg(angle) + 90).setBlendMode(Phaser.BlendModes.ADD).setDepth(832);
            this.waves.push({ sprite, x: this.view.x, y: this.view.y, angle, last: s.time.now, dropAt: s.time.now + 160, vid });
        }
    }

    // PILARES: anéis de pilares sobem em volta dela, cada um com uma brecha
    // que gira; flores lentas de balas no meio.
    pilares() {
        const s = this.scene;
        const cx = this.view.x;
        const cy = this.baseY() + FEET_DY;
        const b = s.bounds;
        const gapA = Math.random() * Math.PI * 2;
        const rings = this.enraged ? [1, 2, 3, 2, 1] : [1, 2, 3];
        rings.forEach((ring, step) => {
            this.later(step * 650, () => {
                const count = 6 + ring * 4;
                const gap = gapA + step * 0.8;
                for (let k = 0; k < count; k += 1) {
                    const a = (k / count) * Math.PI * 2;
                    if (Math.abs(Phaser.Math.Angle.Wrap(a - gap)) < Math.PI / count * 1.6) continue;   // a brecha
                    const x = cx + Math.cos(a) * ring * 115;
                    const y = cy + Math.sin(a) * ring * 64;
                    if (x < b.x + 10 || x > b.x + b.w - 10 || y < b.y + 10 || y > b.y + b.h - 10) continue;
                    const mark = this.keep(s.add.ellipse(x, y, 40, 14, RED, 0.45).setDepth(-2));
                    this.later(480, () => {
                        mark.destroy();
                        this.fx("fx-lightning", x, y - 50, { scale: 1.05 });
                        this.hazard(x, y, 30, 0, 260);
                    });
                }
                this.later(480, () => Sfx.play(s, "bump", 0.5));
            });
        });
        // Flores: anéis lentos que saem dela, girando um pouco a cada vez.
        for (let k = 0; k < 4; k += 1) {
            this.later(300 + k * 900, () => {
                const n = 18;
                for (let i = 0; i < n; i += 1) this.shoot(this.view.x, this.view.y, (i / n) * Math.PI * 2 + k * 0.17, 80, "ada-orb");
            });
        }
    }

    // LAÇO INFINITO (fúria): quatro braços de espiral que trocam de sentido no
    // meio, e leques mirados de tempos em tempos.
    laco() {
        const s = this.scene;
        const start = s.time.now;
        let ang = Math.random() * 360;
        let nextArm = start;
        let nextFan = start + 900;
        let last = start;
        this.fx("fx-rage", this.view.x, this.view.y - 20, { scale: 1.2 });
        this.tick = (now) => {
            const dt = (now - last) / 1000;
            last = now;
            const half = (now - start) < 2300;
            ang += (half ? 95 : -95) * dt;
            if (now >= nextArm) {
                nextArm = now + 110;
                for (let k = 0; k < 4; k += 1) {
                    this.shoot(this.view.x, this.view.y, Phaser.Math.DegToRad(ang) + (k / 4) * Math.PI * 2, 115, "ada-orb");
                }
            }
            if (now >= nextFan) {
                nextFan = now + 1300;
                const aim = Phaser.Math.Angle.Between(this.view.x, this.view.y, s.player.sprite.x, s.player.sprite.y);
                for (let k = -2; k <= 2; k += 1) this.shoot(this.view.x, this.view.y, aim + k * 0.2, 165, "ada-rice");
                Sfx.play(s, "laser", 0.3);
            }
        };
        this.later(4600, () => { this.tick = null; });
    }

    // --- Projéteis, zonas e meias-luas ----------------------------------------------

    // Bala do grupo da sala (o dano é o do overlap dela), com velocidade própria
    // e hitbox menor que o desenho, como no Touhou.
    shoot(x, y, angle, speed, tex = "ada-orb") {
        const b = this.scene.spawnEnemyBullet?.(x, y, angle, tex, 1);
        if (!b) return null;
        b.noTrail = true;           // muitas balas: sem o rastro de faíscas da sala
        b.setRotation(angle);
        b.body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        if (tex === "ada-orb") b.body.setCircle(4, 4, 4);
        else b.body.setCircle(3, 6, 2);
        return b;
    }

    hazard(x, y, r, fromMs, activeMs) {
        const now = this.scene.time.now;
        this.hazards.push({ x, y, r, from: now + fromMs, until: now + fromMs + activeMs });
    }

    // Zona retangular (faixa da sobrescrita, setor apagado). Vale nos pés dela.
    hazardRect(rect, fromMs, activeMs) {
        const now = this.scene.time.now;
        this.hazards.push({ rect, from: now + fromMs, until: now + fromMs + activeMs });
    }

    updateHazards(now) {
        if (!this.hazards.length) return;
        const p = this.scene.player;
        const px = p.sprite.x;
        const py = p.feetY;
        this.hazards = this.hazards.filter((h) => now <= h.until);
        this.hazards.forEach((h) => {
            if (now < h.from) return;
            const inside = h.rect
                ? px >= h.rect.x0 && px <= h.rect.x1 && py >= h.rect.y0 && py <= h.rect.y1
                : Phaser.Math.Distance.Between(px, py, h.x, h.y) <= h.r;
            if (inside) this.scene.damagePlayer(HAZARD_DAMAGE);
        });
    }

    // Observa a Artemis: onde ela fica (só enquanto a ADA ataca ou desliza: ir
    // bater nela na recalibragem é o que o jogo pede, não conta) e o caminho
    // recente, para o eco dos hexágonos.
    observe(now) {
        const p = this.scene.player;
        const last = this.trail[this.trail.length - 1];
        if (!last || now - last.t >= 50) this.trail.push({ t: now, x: p.sprite.x, y: p.feetY });
        while (this.trail.length && now - this.trail[0].t > TRAIL_MS) this.trail.shift();
        if (now >= this.nextSample && (this.state === "cast" || this.state === "hover")) {
            this.nextSample = now + TRACK.everyMs;
            this.tracker.sample(p.sprite.x, p.feetY, TRACK.everyMs);
        }
    }

    // O setor preferido, só se ela fica nele de fato (senão, nada de pressão).
    favoredSector() {
        const f = this.tracker.favored();
        return f && f.share >= TRACK.minShare ? f : null;
    }

    // Resumo para a fase 2 (a batalha por turnos).
    movementProfile() {
        return this.tracker.profile();
    }

    // O aviso de que a ADA "leu" um costume: o setor pisca e uma linha
    // vermelha o varre de cima a baixo. Sempre ANTES do golpe que o usa.
    scanSector(index) {
        const s = this.scene;
        const r = sectorRect(index, s.bounds, TRACK.cols, TRACK.rows);
        const g = this.keep(s.add.graphics().setDepth(-2));
        const scan = { y: r.y0 };
        s.tweens.add({
            targets: scan, y: r.y1, duration: 600, ease: "Sine.easeInOut",
            onUpdate: () => {
                g.clear()
                    .lineStyle(2, RED, 0.5).strokeRect(r.x0 + 4, r.y0 + 4, r.x1 - r.x0 - 8, r.y1 - r.y0 - 8)
                    .fillStyle(RED, 0.08).fillRect(r.x0, r.y0, r.x1 - r.x0, scan.y - r.y0)
                    .lineStyle(3, 0xffd6de, 0.9).lineBetween(r.x0, scan.y, r.x1, scan.y);
            },
            onComplete: () => s.tweens.add({ targets: g, alpha: 0, duration: 300 })
        });
        Sfx.play(s, "select", 0.3, { detune: -800 });
    }

    // Retângulo tracejado (aviso de região), desenhado num Graphics.
    dashRect(g, r, color, alpha) {
        g.lineStyle(2, color, alpha);
        const dash = (x1, y1, x2, y2) => {
            const len = Math.hypot(x2 - x1, y2 - y1);
            for (let d = 0; d < len; d += 16) {
                const a = d / len;
                const b = Math.min(1, (d + 9) / len);
                g.lineBetween(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b);
            }
        };
        dash(r.x0, r.y0, r.x1, r.y0);
        dash(r.x1, r.y0, r.x1, r.y1);
        dash(r.x1, r.y1, r.x0, r.y1);
        dash(r.x0, r.y1, r.x0, r.y0);
    }

    // Região sendo "reescrita": o relâmpago do pack esticado na faixa inteira
    // (deitado nas linhas), repetindo pelo tempo ativo, e faíscas do pack. Um
    // preenchimento fraco por baixo deixa a área exata legível.
    overwriteFx(r, ms) {
        const s = this.scene;
        const w = r.x1 - r.x0;
        const h = r.y1 - r.y0;
        const bolt = this.fx("fx-lightning", (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, { depth: 832 });
        if (h >= w) bolt.setScale(w / 128, (h + 24) / 128);
        else bolt.setAngle(90).setScale(h / 128, (w + 24) / 128);
        bolt.play({ key: "fx-lightning-anim", repeat: Math.max(0, Math.ceil(ms / Effects.durationMs("fx-lightning")) - 1) });
        const g = this.keep(s.add.graphics().setDepth(-1));
        g.fillStyle(RED, 0.22).fillRect(r.x0, r.y0, w, h);
        s.tweens.add({ targets: g, alpha: 0, delay: ms * 0.6, duration: ms * 0.4, onComplete: () => g.destroy() });
        for (let k = 0; k < 3; k += 1) {
            this.fx("fx-spark", Phaser.Math.Between(r.x0, r.x1), Phaser.Math.Between(r.y0, r.y1), { scale: 0.5, depth: 832 });
        }
    }

    // Efeito do pack em LAÇO (emissores e golpes que duram): some com a rotina.
    loopFx(key, scale, tint) {
        const spr = this.keep(this.scene.add.sprite(0, 0, key).setScale(scale).setDepth(831));
        spr.play({ key: `${key}-anim`, repeat: -1 });
        if (tint !== undefined) spr.setTint(tint);
        return spr;
    }

    updateWaves(now) {
        if (!this.waves.length) return;
        const s = this.scene;
        const p = s.player;
        const b = s.bounds;
        this.waves = this.waves.filter((w) => {
            const dt = (now - w.last) / 1000;
            w.last = now;
            w.x += Math.cos(w.angle) * WAVE_SPEED * dt;
            w.y += Math.sin(w.angle) * WAVE_SPEED * dt;
            w.sprite.setPosition(w.x, w.y);
            // Rastro: uma bala PARADA a cada pouco, que mira depois.
            if (now >= w.dropAt) {
                w.dropAt = now + 150;
                const bullet = this.shoot(w.x, w.y, w.angle, 0, "ada-rice");
                if (bullet) {
                    bullet.setTint(0xffd6de);
                    // Na fúria, as da primeira parte da leva esperam o giro.
                    const hold = this.enraged && !w.rotated;
                    this.frozen.push({ bullet, at: hold ? Infinity : now + 950, vid: w.vid });
                }
            }
            const dx = p.sprite.x - w.x;
            const dy = p.feetY - w.y;
            const along = dx * Math.cos(w.angle) + dy * Math.sin(w.angle);
            const side = -dx * Math.sin(w.angle) + dy * Math.cos(w.angle);
            if (Math.abs(along) <= WAVE_HALF_T && Math.abs(side) <= WAVE_HALF_W) s.damagePlayer(WAVE_DAMAGE);
            const out = w.x < b.x - 40 || w.x > b.x + b.w + 40 || w.y < b.y - 40 || w.y > b.y + b.h + 40;
            if (out) {
                w.sprite.destroy();
                return false;
            }
            return true;
        });
    }

    // REFERENCIAL (fúria da foice): o campo de balas paradas da leva gira em
    // volta da ADA antes de mirar. Avisa com um arco e as balas piscando, gira
    // devagar e só então solta, na ordem.
    rotateVolley(vid) {
        const s = this.scene;
        this.waves.forEach((w) => { if (w.vid === vid) w.rotated = true; });
        const group = this.frozen.filter((f) => f.vid === vid && f.at === Infinity && f.bullet.active);
        if (!group.length) return;
        const cx = this.view.x;
        const cy = this.view.y;
        const dir = Math.random() < 0.5 ? 1 : -1;
        const total = Phaser.Math.DegToRad(ROTATE_DEG) * dir;
        group.forEach((f) => {
            f.r = Phaser.Math.Distance.Between(cx, cy, f.bullet.x, f.bullet.y);
            f.a0 = Phaser.Math.Angle.Between(cx, cy, f.bullet.x, f.bullet.y);
            f.bullet.setTint(0xffffff);
        });
        // Aviso: um arco com seta mostrando o sentido do giro.
        const arc = this.keep(s.add.graphics().setDepth(832));
        const ref = group[Math.floor(group.length / 2)];
        const rr = Math.min(ref.r, 220);
        arc.lineStyle(3, 0xffd6de, 0.85).beginPath()
            .arc(cx, cy, rr, ref.a0, ref.a0 + total, dir < 0).strokePath();
        const tip = { x: cx + Math.cos(ref.a0 + total) * rr, y: cy + Math.sin(ref.a0 + total) * rr };
        arc.fillStyle(0xffd6de, 1).fillCircle(tip.x, tip.y, 6);
        Sfx.play(s, "select", 0.4, { detune: 300 });
        const spin = { t: 0 };
        this.later(ROTATE_WARN_MS, () => {
            s.tweens.add({
                targets: spin, t: 1, duration: ROTATE_MS, ease: "Sine.easeInOut",
                onUpdate: () => group.forEach((f) => {
                    if (!f.bullet.active) return;
                    const a = f.a0 + total * spin.t;
                    f.bullet.body.reset(cx + Math.cos(a) * f.r, cy + Math.sin(a) * f.r);
                }),
                onComplete: () => {
                    arc.destroy();
                    const now = s.time.now;
                    group.forEach((f, i) => {
                        f.bullet.setTint(0xffd6de);
                        f.at = now + 120 + i * 35;
                    });
                }
            });
        });
    }

    // As balas paradas da foice acordam na ordem em que foram largadas.
    updateFrozen(now) {
        if (!this.frozen.length) return;
        const p = this.scene.player.sprite;
        this.frozen = this.frozen.filter((f) => {
            if (!f.bullet.active) return false;
            if (now < f.at) return true;
            const a = Phaser.Math.Angle.Between(f.bullet.x, f.bullet.y, p.x, p.y);
            f.bullet.setRotation(a).clearTint();
            f.bullet.body.setVelocity(Math.cos(a) * 130, Math.sin(a) * 130);
            return false;
        });
    }

    predictPos(ms) {
        const s = this.scene;
        const body = s.player.sprite.body;
        const b = s.bounds;
        return {
            x: Phaser.Math.Clamp(s.player.sprite.x + body.velocity.x * (ms / 1000), b.x + 20, b.x + b.w - 20),
            y: Phaser.Math.Clamp(s.player.feetY + body.velocity.y * (ms / 1000), b.y + 20, b.y + b.h - 20)
        };
    }

    // Efeito do pack tingido de vermelho.
    fx(key, x, y, opts = {}) {
        return Effects.play(this.scene, key, x, y, { depth: 830, ...opts }).setTint(RED);
    }

    keep(obj) {
        this.field.push(obj);
        return obj;
    }

    // "Spell card": o nome da rotina entra pela direita no alto da tela.
    banner(kind) {
        const s = this.scene;
        this.bannerGroup?.destroy();
        const c = s.add.container(BANNER.x + 320, BANNER.y).setDepth(905);
        const label = s.add.text(0, 0, `ROTINA :: ${SPELL_NAMES[kind]}`, {
            fontFamily: "VCR", fontSize: "20px", color: "#ff4565", stroke: "#050505", strokeThickness: 4
        }).setOrigin(1, 0.5);
        const line = s.add.graphics();
        line.lineStyle(2, RED, 0.9).lineBetween(-label.width, 14, 0, 14);
        c.add([line, label]);
        this.bannerGroup = c;
        s.tweens.add({ targets: c, x: BANNER.x, duration: 260, ease: "Cubic.easeOut" });
        s.tweens.add({ targets: c, alpha: 0, delay: 2200, duration: 500, onComplete: () => c.destroy() });
    }

    // --- Estabilidade ------------------------------------------------------------

    // [F] da Artemis: só conta na recalibragem; fora dela, o campo apara.
    takeMeleeHit() {
        const s = this.scene;
        const now = s.time.now;
        if (this.state !== "recalib") {
            if (["cast", "hover"].includes(this.state)) {
                Effects.play(s, "fx-spark", this.view.x, this.view.y, { scale: 0.35, depth: 831 }).setTint(RED);
                Sfx.play(s, "bump", 0.5);
            }
            return false;
        }
        if (now < this.nextHitAt) return false;
        this.nextHitAt = now + HIT_COOLDOWN_MS;
        this.view.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        s.time.delayedCall(80, () => {
            this.view.setTintMode(Phaser.TintModes.MULTIPLY);
            if (this.state === "recalib") this.view.setTint(RECALIB_TINT);
            else if (this.state !== "tired") this.view.clearTint();
        });
        Sfx.play(s, "bump", 0.6);
        this.drain(TIRE_PER_HIT);
        return true;
    }

    drain(amount) {
        this.stamina -= amount;
        this.updateHud();
        if (this.stamina <= 0) {
            this.becomeTired();
        } else if (!this.enraged && this.stamina <= RAGE_AT) {
            this.enraged = true;
            this.lacoPending = true;
            this.fx("fx-rage", this.view.x, this.view.y - 20, { scale: 1.2 });
            this.onEnraged?.();
        }
    }

    becomeTired() {
        const s = this.scene;
        this.clearSpell();
        this.recalibFx?.remove();
        this.recalibFx = null;
        this.token += 1;
        this.state = "tired";
        this.stamina = 0;
        this.tiredUntil = s.time.now + TIRED_MS;
        this.view.play("ada-hurt-s");
        this.view.once("animationcomplete", () => {
            if (this.state === "tired") this.view.setFrame(6);
        });
        this.view.setTint(TIRED_TINT);
        this.dizzy = s.add.sprite(this.view.x, this.view.y - 86, "fx-dizzy").setDepth(831).setScale(0.9);
        this.dizzy.play("ada-dizzy");
        this.updateHud();
        this.onTired?.();
    }

    recoverFromTired() {
        this.dizzy?.destroy();
        this.dizzy = null;
        this.stamina = STAMINA_MAX;
        this.enraged = false;
        this.sinceLaco = 0;
        this.updateHud();
        this.onRecovered?.();
        this.hover();
    }

    // --- Transições com a sala ------------------------------------------------------

    // A rotina em curso sai de cena (balas da sala ficam: o grupo é dela).
    clearSpell() {
        this.tick = null;
        this.timers.forEach((t) => t.remove());
        this.timers = [];
        this.field.forEach((o) => o.destroy());
        this.field = [];
        this.hazards = [];
        this.waves = [];
        // As balas paradas da foice continuam esperando a hora delas; as que
        // esperavam um giro que não vai mais acontecer são soltas agora.
        const now = this.scene.time.now;
        this.frozen.forEach((f, i) => {
            if (f.at === Infinity) f.at = now + 200 + i * 35;
        });
    }

    clearField() {
        this.clearSpell();
        this.frozen = [];
        this.recalibFx?.remove();
        this.recalibFx = null;
        this.dizzy?.destroy();
        this.dizzy = null;
        this.bannerGroup?.destroy();
        this.bannerGroup = null;
        this.scene.enemyBullets?.clear(true, true);
    }

    // O [R] abriu a fase 2: congela aqui enquanto a BattleScene roda.
    pauseForBattle() {
        this.clearField();
        this.token += 1;
        this.state = "battle";
        this.view.clearTint();
        this.view.play("ada-idle-s");
    }

    // Vencida na fase 2: a sala (setPhase 3) cuida da animação da queda.
    defeat() {
        this.clearField();
        this.token += 1;
        this.state = "down";
        this.disabled = true;
        this.float.stop();
        this.bob = 0;
        this.view.clearTint();
        this.sprite.body.enable = false;
        this.hudGroup.forEach((o) => o.destroy());
    }

    // --- HUD ---------------------------------------------------------------------

    drawHud() {
        const s = this.scene;
        const name = s.add.text(HUD.x, 10, "ADA", {
            fontFamily: "VCR", fontSize: "16px", color: "#ff4565"
        }).setOrigin(0.5).setDepth(900);
        this.hudLabel = s.add.text(HUD.x + HUD.w / 2 + 12, HUD.y + HUD.h / 2, "", {
            fontFamily: "VCR", fontSize: "13px", color: "#7a8099"
        }).setOrigin(0, 0.5).setDepth(900);
        this.hudBar = s.add.graphics().setDepth(900);
        this.hudGroup = [name, this.hudLabel, this.hudBar];
        this.hudGroup.forEach((o) => o.setVisible(false));
        this.updateHud();
    }

    updateHud() {
        const tired = this.state === "tired";
        const ratio = tired
            ? Math.max(0, this.tiredUntil - this.scene.time.now) / TIRED_MS
            : Math.max(0, this.stamina) / STAMINA_MAX;
        const color = tired ? 0xffb347 : this.enraged ? 0xff4545 : 0xff7a8a;
        const x = HUD.x - HUD.w / 2;
        this.hudBar.clear();
        this.hudBar.lineStyle(1, color, 0.7).strokeRect(x, HUD.y, HUD.w, HUD.h);
        this.hudBar.fillStyle(color, 0.9).fillRect(x + 1, HUD.y + 1, (HUD.w - 2) * ratio, HUD.h - 2);
        this.hudLabel
            .setText(tired ? "SOBRECARGA" : this.enraged ? "FÚRIA" : "ESTABILIDADE")
            .setColor(tired ? "#ffb347" : this.enraged ? "#ff4545" : "#7a8099");
    }

    // Balas no estilo Touhou: orbe vermelho de miolo branco e o "arroz"
    // alongado (aponta para +x; é girado na direção do voo). O resto dos golpes
    // usa os efeitos do pack (ui/Effects).
    createTextures() {
        const s = this.scene;
        if (!s.textures.exists("ada-orb")) {
            const g = s.add.graphics();
            g.fillStyle(RED, 0.35).fillCircle(8, 8, 8);
            g.fillStyle(RED, 1).fillCircle(8, 8, 6);
            g.fillStyle(0xffffff, 1).fillCircle(8, 8, 3);
            g.generateTexture("ada-orb", 16, 16);
            g.destroy();
        }
        if (!s.textures.exists("ada-rice")) {
            const g = s.add.graphics();
            g.fillStyle(RED, 1).fillEllipse(9, 5, 18, 9);
            g.fillStyle(0xffd6de, 1).fillEllipse(10, 5, 10, 4);
            g.generateTexture("ada-rice", 18, 10);
            g.destroy();
        }
    }
}
