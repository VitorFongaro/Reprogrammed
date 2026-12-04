import { API_BASE_URL } from '../config.js';
import { load as loadProgress, reset as resetProgress } from '../state/progress.js';
import { apiFetch } from '../state/api.js';

const AUTH_STORAGE_KEY = 'reprogrammed.auth';

const sidebarActions = document.querySelectorAll('.sidebar-action[data-panel]');
const logoutButton = document.getElementById('logout-button');
const contentFrameTitle = document.getElementById('content-frame-title');
const playButton = document.querySelector('.play-button');
const panelProgress = document.getElementById('panel-progress');
const saveScene = document.getElementById('save-scene');
const saveDate = document.getElementById('save-date');
const resetIdle = document.getElementById('reset-idle');
const resetConfirm = document.getElementById('reset-confirm');
const resetResult = document.getElementById('reset-result');
const resetButton = document.getElementById('reset-button');
const resetYes = document.getElementById('reset-yes');
const resetNo = document.getElementById('reset-no');
const chapterSummary = document.getElementById('chapter-summary');
const chapterBar = document.getElementById('chapter-bar');
const chapterList = document.getElementById('chapter-list');
const topicList = document.getElementById('topic-list');
const panelAi = document.getElementById('panel-ai');
const aiSummary = document.getElementById('ai-summary');
const aiList = document.getElementById('ai-list');

const TOPIC_NAMES = {
    variables: 'Variáveis',
    operators: 'Operadores',
    conditionals: 'Condicionais',
    loops: 'Repetições',
    functions: 'Funções',
    mixed: 'Misto'
};

const LEVEL_NAMES = {
    easy: 'FÁCIL',
    medium: 'MÉDIA',
    hard: 'DIFÍCIL'
};

// Nome legível de cada cena, para o painel não mostrar a chave crua do Phaser.
const SCENE_NAMES = {
    'cap1-porao': 'Capítulo 1 — Porão',
    'cap1-arquivos': 'Capítulo 1 — Sala de Arquivos',
    'cap1-controle': 'Capítulo 1 — Controle Ambiental',
    'cap1-treinamento': 'Capítulo 1 — Sala de Treinamento',
    'cap1-sentinela': 'Capítulo 1 — Arena da Sentinela',
    'cap1-seguranca': 'Capítulo 1 — Sala de Segurança',
    'cap1-corredor': 'Capítulo 1 — Corredor',
    'cap1-saguao': 'Capítulo 1 — Saguão',
    'cap2-recepcao': 'Capítulo 2 — Recepção',
    'cap2-jardim': 'Capítulo 2 — Jardim de Inverno',
    'cap2-deposito': 'Capítulo 2 — Depósito',
    'cap2-expedicao': 'Capítulo 2 — Expedição',
    'cap2-hall': 'Capítulo 2 — Hall do Relógio',
    'cap2-corredor': 'Capítulo 2 — Corredor do Térreo',
    'cap2-elevador': 'Capítulo 2 — Elevador',
    'cap3-montagem': 'Capítulo 3 — Linha de Montagem',
    'cap3-refrigeracao': 'Capítulo 3 — Refrigeração',
    'cap3-datacenter': 'Capítulo 3 — Data Center',
    'cap3-ponte': 'Capítulo 3 — Ponte de Luz',
    'cap3-antessala': 'Capítulo 3 — Antessala',
    'cap3-nucleo': 'Capítulo 3 — Núcleo'
};

const panelTitles = {
    progress: 'ARQUIVO / PROGRESSO',
    ai: 'ARQUIVO / HISTÓRICO DA IA'
};

const getAuthData = () => {
    try {
        return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY)) || null;
    } catch (error) {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        return null;
    }
};

const setActivePanel = (panelName) => {
    sidebarActions.forEach((button) => {
        button.classList.toggle('active', button.dataset.panel === panelName);
    });

    contentFrameTitle.textContent = panelTitles[panelName] || panelTitles.progress;
    panelProgress.hidden = panelName !== 'progress';
    panelAi.hidden = panelName !== 'ai';

    if (panelName === 'ai') {
        carregarHistoricoIa();
    }
};

const renderSave = (progress) => {
    if (!progress) {
        saveScene.textContent = '> nenhum save encontrado — o jogo começa do início';
        saveDate.textContent = '';
        resetIdle.hidden = true;
        return;
    }

    saveScene.textContent = `> ${SCENE_NAMES[progress.scene] || progress.scene}`;
    saveDate.textContent = progress.savedAt
        ? `salvo em ${new Date(progress.savedAt).toLocaleString('pt-BR')}`
        : '';
    resetIdle.hidden = false;
};

const carregarProgresso = async () => {
    if (!isLoggedIn()) {
        saveScene.textContent = '> faça login para ver o seu progresso';
        resetIdle.hidden = true;
        chapterSummary.textContent = '';
        return;
    }

    try {
        renderSave(await loadProgress());
    } catch (error) {
        saveScene.textContent = '> não foi possível ler o progresso';
        saveDate.textContent = error.message;
    }
};

const renderChapter = (panel) => {
    const { solved, total } = panel;
    chapterSummary.textContent = total
        ? `> ${solved} de ${total} desafios resolvidos`
        : '> nenhum desafio cadastrado ainda';
    const pct = total ? Math.round((solved / total) * 100) : 0;
    chapterBar.style.width = `${pct}%`;
    chapterBar.classList.toggle('is-full', total > 0 && solved === total);

    chapterList.innerHTML = '';
    panel.levels.forEach((fase) => {
        const li = document.createElement('li');
        const nome = document.createElement('span');
        nome.textContent = fase.title;

        const marca = document.createElement('span');
        if (fase.total === 0) {
            // Salas sem console de puzzle (arquivos, arena, boss) não têm o que contar.
            marca.textContent = 'sem desafio';
            marca.className = 'is-empty';
        } else {
            marca.textContent = `${fase.solved}/${fase.total}`;
            marca.className = fase.solved === fase.total ? 'is-done' : '';
        }

        li.append(nome, marca);
        chapterList.appendChild(li);
    });
};

const renderTopics = (topics) => {
    topicList.innerHTML = '';

    if (!topics.length) {
        const vazio = document.createElement('p');
        vazio.className = 'panel-line panel-dim';
        vazio.textContent = '> ainda sem tentativas registradas — jogue um desafio para começar';
        topicList.appendChild(vazio);
        return;
    }

    topics.forEach((t) => {
        const linha = document.createElement('div');
        linha.className = 'topic-row';

        const head = document.createElement('div');
        head.className = 'topic-head';
        const nome = document.createElement('span');
        nome.textContent = `${TOPIC_NAMES[t.topic] || t.topic} — ${t.accuracy.toFixed(0)}% de acerto`;
        const nivel = document.createElement('span');
        nivel.className = 'topic-level';
        nivel.textContent = `DIFICULDADE ${LEVEL_NAMES[t.level] || t.level}`;
        head.append(nome, nivel);

        const barra = document.createElement('div');
        barra.className = 'panel-bar';
        const fill = document.createElement('div');
        fill.className = 'panel-bar-fill';
        fill.style.width = `${Math.min(100, Math.max(0, t.accuracy))}%`;
        barra.appendChild(fill);

        const numeros = document.createElement('p');
        numeros.className = 'topic-numbers';
        numeros.textContent = `${t.attempts} tentativa(s) · ${t.correct} acerto(s) · ${t.wrong} erro(s)`;

        linha.append(head, barra, numeros);
        topicList.appendChild(linha);
    });
};

const carregarPainel = async () => {
    try {
        const { panel } = await apiFetch('/game/performance');
        renderChapter(panel);
        renderTopics(panel.topics);
    } catch (error) {
        chapterSummary.textContent = `> não foi possível carregar o painel (${error.message})`;
    }
};

const novo = (tag, className, text) => {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
};

// Por que a IA escolheu essa dificuldade (a regra é a estimateDifficulty do
// servidor; aqui só se explica o que ela decidiu).
const motivoDificuldade = (item) => {
    const nivel = LEVEL_NAMES[item.to] || item.to;
    const ordem = Object.keys(LEVEL_NAMES);
    const passo = ordem.indexOf(item.to) - ordem.indexOf(item.from);
    const tema = TOPIC_NAMES[item.topic] || item.topic;

    if (passo === 0 && item.attempts < 3) {
        return `Ficou em ${nivel}: ainda havia poucas tentativas em ${tema}.`;
    }

    const base = `${item.accuracy.toFixed(0)}% de acerto em ${item.attempts} tentativas de ${tema}`;
    if (passo > 0) {
        return `Subiu de ${LEVEL_NAMES[item.from]} para ${nivel}: ${base}.`;
    }
    if (passo < 0) {
        const erros = item.accuracy >= 50 ? ', mas com muitos erros por tentativa' : '';
        return `Desceu de ${LEVEL_NAMES[item.from]} para ${nivel}: ${base}${erros}.`;
    }
    return `Ficou em ${nivel}: ${base}.`;
};

const renderHistoricoIa = ({ total, accepted, items }) => {
    aiList.innerHTML = '';

    if (!items.length) {
        aiSummary.textContent = '> nenhum desafio gerado ainda';
        aiList.appendChild(novo('p', 'panel-line panel-dim',
            '> a IA começa a criar desafios no capítulo 2, a partir do Jardim de Inverno'));
        return;
    }

    const cortado = total > items.length ? ` (mostrando os últimos ${items.length})` : '';
    aiSummary.textContent = `> ${accepted} de ${total} pedidos viraram um desafio aprovado${cortado}`;

    items.forEach((item) => {
        const linha = novo('article', 'ai-row', '');

        const head = novo('div', 'topic-head', '');
        head.append(
            novo('span', '', item.title),
            novo('span', item.accepted ? 'ai-ok' : 'ai-fail', item.accepted ? 'APROVADO' : 'RECUSADO')
        );
        linha.appendChild(head);

        const tempo = item.latencyMs ? ` · criado em ${(item.latencyMs / 1000).toFixed(1).replace('.', ',')} s` : '';
        linha.appendChild(novo('p', 'topic-numbers',
            `${new Date(item.createdAt).toLocaleString('pt-BR')} · dificuldade ${LEVEL_NAMES[item.to] || item.to}${item.accepted ? tempo : ''}`));

        if (item.briefing.length) {
            linha.appendChild(novo('p', 'panel-line ai-briefing', item.briefing.join(' ')));
        }
        linha.appendChild(novo('p', 'panel-line', `> ${motivoDificuldade(item)}`));

        if (!item.accepted) {
            linha.appendChild(novo('p', 'panel-line panel-warn',
                `> Nenhuma versão passou a tempo, e o jogo usou um desafio reserva. Motivo: ${item.problems || 'não registrado'}.`));
        } else if (item.rejected.length) {
            const n = item.rejected.length;
            linha.appendChild(novo('p', 'panel-line panel-warn',
                `> Antes dela, ${n} ${n === 1 ? 'versão foi descartada' : 'versões foram descartadas'}: ${[...new Set(item.rejected)].join('; ')}.`));
        } else {
            linha.appendChild(novo('p', 'panel-line panel-dim', '> Passou no teste do jogo na primeira versão.'));
        }

        aiList.appendChild(linha);
    });
};

const carregarHistoricoIa = async () => {
    if (!isLoggedIn()) {
        aiSummary.textContent = '> faça login para ver o histórico da IA';
        return;
    }

    try {
        renderHistoricoIa((await apiFetch('/game/ai-history')).history);
    } catch (error) {
        aiSummary.textContent = `> não foi possível carregar o histórico (${error.message})`;
    }
};

// Confirmação em dois passos: apagar o save é definitivo, então não sai num
// clique só nem atrás de um confirm() do navegador, que ninguém lê.
const pedirConfirmacao = (mostrar) => {
    resetIdle.hidden = mostrar;
    resetConfirm.hidden = !mostrar;
    resetResult.hidden = true;
};

const zerarProgresso = async () => {
    resetYes.disabled = true;
    resetNo.disabled = true;

    const resultado = await resetProgress();

    resetConfirm.hidden = true;
    resetResult.hidden = false;
    resetResult.textContent = resultado.remote
        ? '> progresso apagado. O jogo recomeça do início.'
        : `> apagado nesta máquina, mas o servidor não respondeu (${resultado.error}).`;
    resetResult.className = resultado.remote ? 'panel-line' : 'panel-line panel-warn';

    resetYes.disabled = false;
    resetNo.disabled = false;
    await carregarProgresso();
    await carregarPainel();
};

const isLoggedIn = () => Boolean(getAuthData()?.accessToken);

const requireLoginToPlay = (event) => {
    if (isLoggedIn()) {
        return;
    }

    event.preventDefault();
    alert('Faça login para jogar.');
};

const logout = async () => {
    const token = getAuthData()?.accessToken;

    logoutButton.disabled = true;

    if (token) {
        try {
            await fetch(`${API_BASE_URL}/auth/logout`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
        } catch (error) {
            console.warn('Não foi possível encerrar a sessão no servidor.', error);
        }
    }

    localStorage.removeItem(AUTH_STORAGE_KEY);
    window.location.href = '../index.html';
};

sidebarActions.forEach((button) => {
    button.addEventListener('click', () => {
        setActivePanel(button.dataset.panel);
    });
});

logoutButton.addEventListener('click', logout);
playButton.addEventListener('click', requireLoginToPlay);

resetButton.addEventListener('click', () => pedirConfirmacao(true));
resetNo.addEventListener('click', () => pedirConfirmacao(false));
resetYes.addEventListener('click', zerarProgresso);

// O menu da conta, na página inicial, abre direto no histórico com #ia.
setActivePanel(window.location.hash === '#ia' ? 'ai' : 'progress');
carregarProgresso();

if (isLoggedIn()) {
    carregarPainel();
}
