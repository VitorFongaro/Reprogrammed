// Confere a lógica pura dos padrões novos da ADA (client/utils/adaPatterns.js).
// Uso: node tools/ada_padroes_teste.mjs
import {
    MovementTracker, sectorOf, sectorRect, planOverwrite, freeCells, planFragments
} from "../client/utils/adaPatterns.js";

let fails = 0;
const check = (ok, msg) => {
    if (!ok) {
        fails += 1;
        console.log("FALHOU:", msg);
    }
};

// Gerador determinístico, para o teste repetir igual.
function rng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

const ARENA = { x: 34, y: 140, w: 1212, h: 526 };

// Setores: cantos e limites caem no setor certo e o retângulo bate.
check(sectorOf(40, 150, ARENA, 3, 2) === 0, "canto superior esquerdo = setor 0");
check(sectorOf(1240, 660, ARENA, 3, 2) === 5, "canto inferior direito = setor 5");
check(sectorOf(-100, 9999, ARENA, 3, 2) === 3, "fora da arena é preso à borda");
for (let i = 0; i < 6; i += 1) {
    const r = sectorRect(i, ARENA, 3, 2);
    check(sectorOf((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, ARENA, 3, 2) === i, `centro do setor ${i}`);
}

// Rastreador: quem fica num canto vira o preferido; quem corre para um lado, idem.
{
    const t = new MovementTracker(ARENA);
    for (let k = 0; k < 40; k += 1) t.sample(100, 200, 250);
    for (let k = 0; k < 10; k += 1) t.sample(900, 600, 250);
    const f = t.favored();
    check(f.index === 0 && f.share > 0.5, "favorito = canto onde ficou mais");
    check(t.profile().side === "esquerda", "lado preferido = esquerda");
    const run = new MovementTracker(ARENA);
    for (let k = 0; k < 30; k += 1) run.sample(100 + k * 20, 300, 250);
    check(run.profile().dir === "direita", "direção preferida = direita");
    check(new MovementTracker(ARENA).favored() === null, "sem amostra, sem favorito");
}

// SOBRESCRITA: alterna linha/coluna, não repete, começa pelo favorito e
// sempre deixa células livres com dois alvos acesos juntos.
for (let seed = 1; seed <= 500; seed += 1) {
    const r = rng(seed);
    const favored = seed % 2 ? { col: seed % 5, row: seed % 3 } : null;
    const seq = planOverwrite({ rows: 3, cols: 5, count: 5, favored, random: r });
    check(seq.length === 5, "tamanho da sequência");
    for (let i = 1; i < seq.length; i += 1) {
        check(seq[i].kind !== seq[i - 1].kind, `alterna linha/coluna (seed ${seed})`);
        check(freeCells([seq[i - 1], seq[i]], 3, 5) >= 8, `sobra espaço com dois acesos (seed ${seed})`);
    }
    seq.forEach((s) => check(s.index >= 0 && s.index < (s.kind === "row" ? 3 : 5), "índice dentro da grade"));
    if (favored) {
        const first = seq[0];
        check(first.kind === "row" ? first.index === favored.row : first.index === favored.col, `primeiro alvo pega o favorito (seed ${seed})`);
    }
}

// FRAGMENTAÇÃO: distintos, inclui o favorito, todo apagado tem vizinho de pé.
for (let seed = 1; seed <= 500; seed += 1) {
    const r = rng(seed);
    const favored = { index: seed % 6 };
    const list = planFragments({ cols: 3, rows: 2, count: 2, favored, random: r });
    check(new Set(list).size === list.length && list.length === 2, `dois setores distintos (seed ${seed})`);
    check(list.includes(favored.index), `inclui o favorito (seed ${seed})`);
    const gone = new Set(list);
    list.forEach((i) => {
        const c = i % 3;
        const row = Math.floor(i / 3);
        const nb = [[c - 1, row], [c + 1, row], [c, row - 1], [c, row + 1]]
            .filter(([x, y]) => x >= 0 && x < 3 && y >= 0 && y < 2).map(([x, y]) => y * 3 + x);
        check(nb.some((n) => !gone.has(n)), `setor ${i} tem saída (seed ${seed})`);
    });
}

console.log(fails ? `${fails} falha(s)` : "tudo certo");
process.exit(fails ? 1 : 0);
