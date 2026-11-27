import Phaser from "phaser";
import Effects from "../ui/Effects";
import Sfx from "../ui/Sfx";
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
//   LAÇO       — (fúria) quatro braços de espiral que giram e, no meio, mudam
//                de sentido; leques mirados de tempos em tempos.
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
const TIRE_PER_SPELL = 14;           // só sobrevivendo: ~7 rotinas
const TIRE_PER_HIT = 12;             // cada [F] na recalibragem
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

const SPELLS = ["julgamento", "hexagonos", "foice", "pilares"];
const SPELL_NAMES = {
    julgamento: "JULGAMENTO",
    hexagonos: "HEXÁGONOS RECURSIVOS",
    foice: "FOICE DE ENERGIA",
    pilares: "PILARES DO NÚCLEO",
    laco: "LAÇO INFINITO"
};
const SPELL_MS = { julgamento: 3800, hexagonos: 4600, foice: 4400, pilares: 4200, laco: 5600 };
const BIG = new Set(["julgamento", "pilares", "laco"]);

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
        this.later(SPELL_MS[kind], () => this.afterSpell());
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
    julgamento() {
        const strikes = this.enraged ? 4 : 3;
        for (let k = 0; k < strikes; k += 1) {
            this.later(k * 760, () => this.judgement(this.enraged && k === strikes - 1));
        }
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
        const hexes = Array.from({ length: n }, (_, k) => ({ a: (k / n) * Math.PI * 2, g: this.keep(s.add.graphics().setDepth(831)) }));
        const start = s.time.now;
        let nextShot = start + 600;
        Sfx.play(s, "laser", 0.4);
        this.tick = (now) => {
            const t = Math.min(1, (now - start) / 700);
            const r = 40 + t * 85;
            const cx = this.view.x;
            const cy = this.view.y + 10;
            const spin = (now - start) / 1000 * 0.35;
            hexes.forEach((h, k) => {
                const a = h.a + spin;
                h.x = cx + Math.cos(a) * r;
                h.y = cy + Math.sin(a) * r * 0.75;
                this.drawHex(h.g, h.x, h.y, 15);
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
                h.g.destroy();
                this.fx("fx-explosion", h.x, h.y, { scale: 1.1 });
                for (let k = 0; k < 6; k += 1) this.shoot(h.x, h.y, (k / 6) * Math.PI * 2 + i, 85, "ada-orb");
                Sfx.play(s, "gun", 0.2);
            }));
        });
    }

    // FOICE: meias-luas na mira deixam balas paradas; cada uma mira depois.
    foice() {
        this.volley();
        this.later(1700, () => this.volley());
    }

    volley() {
        const s = this.scene;
        const n = this.enraged ? 5 : 3;
        const aim = Phaser.Math.Angle.Between(this.view.x, this.view.y, s.player.sprite.x, s.player.sprite.y);
        Sfx.play(s, "laser", 0.6);
        this.fx("fx-impact", this.view.x + Math.cos(aim) * 40, this.view.y + Math.sin(aim) * 40, { scale: 1.3, angle: Phaser.Math.RadToDeg(aim) + 90 });
        for (let k = 0; k < n; k += 1) {
            const angle = aim + Phaser.Math.DegToRad((k - (n - 1) / 2) * 22);
            const sprite = this.keep(s.add.image(this.view.x, this.view.y, "ada-wave").setRotation(angle)
                .setBlendMode(Phaser.BlendModes.ADD).setDepth(832));
            this.waves.push({ sprite, x: this.view.x, y: this.view.y, angle, last: s.time.now, dropAt: s.time.now + 160 });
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

    updateHazards(now) {
        if (!this.hazards.length) return;
        const p = this.scene.player;
        this.hazards = this.hazards.filter((h) => now <= h.until);
        this.hazards.forEach((h) => {
            if (now >= h.from && Phaser.Math.Distance.Between(p.sprite.x, p.feetY, h.x, h.y) <= h.r) {
                this.scene.damagePlayer(HAZARD_DAMAGE);
            }
        });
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
                    this.frozen.push({ bullet, at: now + 950 });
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

    drawHex(g, x, y, r) {
        const pts = [];
        for (let i = 0; i < 6; i += 1) {
            const a = (i / 6) * Math.PI * 2;
            pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * r, y + Math.sin(a) * r));
        }
        g.clear().fillStyle(RED, 0.2).fillPoints(pts, true).lineStyle(2, RED, 1).strokePoints(pts, true)
            .fillStyle(0xffffff, 0.9).fillCircle(x, y, 2.5);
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
        // As balas paradas da foice continuam esperando a hora delas.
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
    // alongado (aponta para +x; é girado na direção do voo). A meia-lua da foice.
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
        if (!s.textures.exists("ada-wave")) {
            const W = 48;
            const H = WAVE_HALF_W * 2 + 8;
            const g = s.add.graphics();
            const arc = (width, color, alpha) => {
                g.lineStyle(width, color, alpha);
                g.beginPath();
                g.arc(W / 2 - 52 + 12, H / 2, 52, -1.05, 1.05);
                g.strokePath();
            };
            arc(14, RED, 0.35);
            arc(8, 0xff7a8a, 0.85);
            arc(3, 0xffffff, 1);
            g.generateTexture("ada-wave", W, H);
            g.destroy();
        }
    }
}
