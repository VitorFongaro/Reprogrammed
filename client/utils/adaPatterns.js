// Lógica PURA dos padrões novos da ADA (sem Phaser), para dar para testar no
// Node: `node tools/ada_padroes_teste.mjs`. Quem desenha e cronometra é o
// characters/AdaBoss.js (fase 1) e o scenes/chapter3/AdaFight.js (fase 2).

// --- Leitura do movimento da Artemis --------------------------------------------
//
// A ADA "estuda" a Artemis durante a fase 1: em que pedaço da arena ela fica e
// para que lado costuma correr. Nada de IA: uma grade de setores com tempo
// acumulado (que esquece devagar) e um saldo de direção horizontal. Quem usa
// decide o que fazer com isso, sempre com aviso na tela antes.

export class MovementTracker {
    // `rect`: { x, y, w, h } da arena; a grade tem `cols` x `rows` setores.
    constructor(rect, { cols = 3, rows = 2, decay = 0.985 } = {}) {
        this.rect = rect;
        this.cols = cols;
        this.rows = rows;
        this.decay = decay;
        this.time = new Array(cols * rows).fill(0);
        this.dirBias = 0;          // > 0: corre mais para a direita
        this.lastX = null;
    }

    sectorOf(x, y) {
        return sectorOf(x, y, this.rect, this.cols, this.rows);
    }

    // Uma amostra: posição atual e quanto tempo (ms) ela vale.
    sample(x, y, ms) {
        for (let i = 0; i < this.time.length; i += 1) this.time[i] *= this.decay;
        this.time[this.sectorOf(x, y)] += ms;
        if (this.lastX !== null) {
            const dx = x - this.lastX;
            if (Math.abs(dx) > 2) this.dirBias = this.dirBias * 0.97 + Math.sign(dx);
        }
        this.lastX = x;
    }

    // O setor onde ela mais ficou, com a fatia do tempo (0..1). Sem dados, null.
    favored() {
        const total = this.time.reduce((a, b) => a + b, 0);
        if (total <= 0) return null;
        let best = 0;
        this.time.forEach((t, i) => { if (t > this.time[best]) best = i; });
        return { index: best, col: best % this.cols, row: Math.floor(best / this.cols), share: this.time[best] / total };
    }

    // Resumo para a fase 2 (a batalha por turnos): lado preferido.
    profile() {
        const f = this.favored();
        if (!f) return null;
        const side = f.col === 0 ? "esquerda" : f.col === this.cols - 1 ? "direita" : "centro";
        return { side, row: f.row, share: f.share, dir: this.dirBias > 3 ? "direita" : this.dirBias < -3 ? "esquerda" : null };
    }
}

export function sectorOf(x, y, rect, cols, rows) {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(((x - rect.x) / rect.w) * cols)));
    const r = Math.min(rows - 1, Math.max(0, Math.floor(((y - rect.y) / rect.h) * rows)));
    return r * cols + c;
}

// Retângulo de um setor da grade.
export function sectorRect(index, rect, cols, rows) {
    const c = index % cols;
    const r = Math.floor(index / cols);
    const w = rect.w / cols;
    const h = rect.h / rows;
    return { x0: rect.x + c * w, y0: rect.y + r * h, x1: rect.x + (c + 1) * w, y1: rect.y + (r + 1) * h };
}

// --- SOBRESCRITA: a ordem em que a ADA reescreve linhas e colunas ----------------
//
// Devolve `count` alvos { kind: "row" | "col", index }. Regras:
//   - alterna linha/coluna (duas paralelas seguidas cobririam faixa demais);
//   - nunca repete o alvo anterior;
//   - com `favored` (o setor onde a Artemis mais fica), o PRIMEIRO alvo passa
//     por ele: a ADA pressiona o costume, mas é o alvo mais avisado de todos.
export function planOverwrite({ rows, cols, count, favored = null, random = Math.random }) {
    const pick = (n, avoid) => {
        let i = Math.floor(random() * n);
        if (n > 1 && i === avoid) i = (i + 1 + Math.floor(random() * (n - 1))) % n;
        return i;
    };
    const seq = [];
    let kind = random() < 0.5 ? "col" : "row";
    if (favored) {
        // Coluna ou linha do setor preferido (convertido para a grade da rotina).
        seq.push(kind === "col" ? { kind, index: favored.col } : { kind, index: favored.row });
    }
    while (seq.length < count) {
        if (seq.length > 0) kind = seq[seq.length - 1].kind === "col" ? "row" : "col";
        const prevSame = [...seq].reverse().find((s) => s.kind === kind);
        seq.push({ kind, index: pick(kind === "col" ? cols : rows, prevSame?.index) });
    }
    return seq;
}

// Quantas células da grade ficam livres com estes alvos acesos ao mesmo tempo.
export function freeCells(active, rows, cols) {
    let free = 0;
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const hit = active.some((a) => (a.kind === "row" ? a.index === r : a.index === c));
            if (!hit) free += 1;
        }
    }
    return free;
}

// --- FRAGMENTAÇÃO (fúria do JULGAMENTO): setores da arena que são apagados ------
//
// Apaga `count` setores distintos de uma grade cols x rows. Com `favored`, ele é
// um deles (a ADA tira de baixo da Artemis o lugar onde ela mais fica). Garantia:
// todo setor apagado tem ao menos um vizinho (lado a lado) que continua de pé,
// então quem está dentro sempre tem para onde ir.
export function planFragments({ cols, rows, count, favored = null, random = Math.random }) {
    const total = cols * rows;
    const neighbors = (i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        return [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]]
            .filter(([x, y]) => x >= 0 && x < cols && y >= 0 && y < rows)
            .map(([x, y]) => y * cols + x);
    };
    for (let attempt = 0; attempt < 50; attempt += 1) {
        const set = new Set(favored ? [favored.index] : []);
        while (set.size < Math.min(count, total - 1)) set.add(Math.floor(random() * total));
        const list = [...set];
        if (list.every((i) => neighbors(i).some((n) => !set.has(n)))) return list;
    }
    return favored ? [favored.index] : [0];
}
