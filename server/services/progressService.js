import { createUserSupabaseClient } from '../config/supabase.js';

const volumeFields = ['music_volume', 'sfx_volume'];

const mapProgressError = (error, fallbackMessage) => {
  const settingsError = new Error(error?.message || fallbackMessage);
  settingsError.statusCode = error?.status || 400;
  return settingsError;
};

const normalizeVolume = (value, fieldName) => {
  const volume = Number(value);

  if (!Number.isInteger(volume) || volume < 1 || volume > 100) {
    const error = new Error(`${fieldName} deve ser um numero inteiro entre 1 e 100.`);
    error.statusCode = 400;
    throw error;
  }

  return volume;
};

export const getProgressServiceStatus = () => 'ready';

// =========================================================
// SAVE DO JOGO (user_game_state)
//
// Guarda só o que o save deve reverter: a cena onde o jogador retoma e os
// puzzles que ele tinha resolvido NO MOMENTO do save (estilo Resident Evil —
// o que foi resolvido depois do ultimo save se perde).
//
// O que a IA aprendeu sobre o jogador (tentativas, acertos, dificuldade
// adaptativa) NAO passa por aqui: fica em puzzle_attempts,
// user_level_progress e user_topic_performance, que sao monotonicos. Carregar
// um save nunca os reverte, senao o jogador zeraria a dificuldade so saindo e
// voltando do jogo.
// =========================================================

const MAX_SOLVED_PUZZLES = 200;
const MAX_SLUG_LENGTH = 60;
const MAX_SCENE_LENGTH = 100;
const MAX_HP = 999;               // teto de sanidade; o MAX_HP real e do cliente.
const MAX_INVENTORY_ITEMS = 100;
const MAX_ITEM_QUANTITY = 999;

const invalid = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
};

const normalizeScene = (scene) => {
  if (typeof scene !== 'string' || !scene.trim()) {
    throw invalid('scene e obrigatorio.');
  }

  const value = scene.trim();

  if (value.length > MAX_SCENE_LENGTH) {
    throw invalid(`scene deve ter no maximo ${MAX_SCENE_LENGTH} caracteres.`);
  }

  return value;
};

const normalizeSolvedPuzzles = (solvedPuzzles) => {
  if (solvedPuzzles === undefined) {
    return [];
  }

  if (!Array.isArray(solvedPuzzles)) {
    throw invalid('solvedPuzzles deve ser uma lista de slugs.');
  }

  if (solvedPuzzles.length > MAX_SOLVED_PUZZLES) {
    throw invalid(`solvedPuzzles deve ter no maximo ${MAX_SOLVED_PUZZLES} itens.`);
  }

  const slugs = solvedPuzzles.map((slug) => {
    if (typeof slug !== 'string' || !slug.trim() || slug.length > MAX_SLUG_LENGTH) {
      throw invalid('Cada item de solvedPuzzles deve ser um slug de ate 60 caracteres.');
    }

    return slug.trim();
  });

  return [...new Set(slugs)];
};

// HP e itens sao estado de JOGO, entao entram no save (reversivel). `hp` aceita
// nulo: save gravado antes desta coluna existir volta sem vida definida, e o
// cliente trata isso como vida cheia em vez de punir quem ja tinha save.
const normalizeHp = (hp) => {
  if (hp === undefined || hp === null) {
    return null;
  }

  const value = Number(hp);

  if (!Number.isInteger(value) || value < 0 || value > MAX_HP) {
    throw invalid(`hp deve ser um numero inteiro entre 0 e ${MAX_HP}.`);
  }

  return value;
};

// Inventario e um mapa { idDoItem: quantidade }. O servidor NAO conhece o
// catalogo (ele vive no cliente, em data/items.js), entao valida so a forma:
// chave curta, quantidade inteira e positiva. Item desconhecido e ignorado na
// leitura pelo proprio cliente.
const normalizeInventory = (inventory) => {
  if (inventory === undefined || inventory === null) {
    return {};
  }

  if (typeof inventory !== 'object' || Array.isArray(inventory)) {
    throw invalid('inventory deve ser um objeto { item: quantidade }.');
  }

  const entries = Object.entries(inventory);

  if (entries.length > MAX_INVENTORY_ITEMS) {
    throw invalid(`inventory deve ter no maximo ${MAX_INVENTORY_ITEMS} itens.`);
  }

  return entries.reduce((acc, [id, quantity]) => {
    if (typeof id !== 'string' || !id.trim() || id.length > MAX_SLUG_LENGTH) {
      throw invalid('Cada item do inventory deve ter um id de ate 60 caracteres.');
    }

    const value = Number(quantity);

    if (!Number.isInteger(value) || value < 0 || value > MAX_ITEM_QUANTITY) {
      throw invalid(`Cada quantidade do inventory deve ser um inteiro entre 0 e ${MAX_ITEM_QUANTITY}.`);
    }

    if (value > 0) {
      acc[id.trim()] = value;
    }

    return acc;
  }, {});
};

// A cena e a unica coisa que o cliente manda; capitulo e fase saem dela, para
// o cliente nao precisar conhecer os ids gerados do banco.
const resolveLevel = async (client, scene) => {
  const { data, error } = await client
    .from('levels')
    .select('id, chapter_id')
    .eq('slug', scene)
    .maybeSingle();

  if (error) {
    throw mapProgressError(error, 'Nao foi possivel identificar a fase atual.');
  }

  // Cenas de transicao (corredor, saguao) nao sao fases: o save guarda so a cena.
  return data || { id: null, chapter_id: null };
};

export const getGameState = async (userId, accessToken) => {
  const client = createUserSupabaseClient(accessToken);
  const { data, error } = await client
    .from('user_game_state')
    .select('current_scene, current_level_id, current_chapter_id, solved_puzzles, hp, inventory, last_saved_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw mapProgressError(error, 'Nao foi possivel carregar o save.');
  }

  if (!data || !data.current_scene) {
    return null;
  }

  return {
    scene: data.current_scene,
    solvedPuzzles: data.solved_puzzles ?? [],
    hp: data.hp ?? null,
    inventory: data.inventory ?? {},
    savedAt: data.last_saved_at
  };
};

export const saveGameState = async (userId, accessToken, payload = {}) => {
  const scene = normalizeScene(payload.scene);
  const solvedPuzzles = normalizeSolvedPuzzles(payload.solvedPuzzles);
  const hp = normalizeHp(payload.hp);
  const inventory = normalizeInventory(payload.inventory);

  const client = createUserSupabaseClient(accessToken);
  const level = await resolveLevel(client, scene);

  const { data, error } = await client
    .from('user_game_state')
    .upsert({
      user_id: userId,
      current_scene: scene,
      current_level_id: level.id,
      current_chapter_id: level.chapter_id,
      solved_puzzles: solvedPuzzles,
      hp,
      inventory
    }, { onConflict: 'user_id' })
    .select('current_scene, solved_puzzles, hp, inventory, last_saved_at')
    .single();

  if (error) {
    throw mapProgressError(error, 'Nao foi possivel salvar o jogo.');
  }

  return {
    scene: data.current_scene,
    solvedPuzzles: data.solved_puzzles ?? [],
    hp: data.hp ?? null,
    inventory: data.inventory ?? {},
    savedAt: data.last_saved_at
  };
};

// Zera o SAVE — e só ele. O perfil de aprendizado (puzzle_attempts,
// user_topic_performance) fica intacto de proposito: e registro de
// aprendizagem, nao estado de jogo, e apagar destruiria os dados do TCC.
export const clearGameState = async (userId, accessToken) => {
  const client = createUserSupabaseClient(accessToken);
  const { error } = await client
    .from('user_game_state')
    .update({
      current_scene: null,
      current_level_id: null,
      current_chapter_id: null,
      solved_puzzles: [],
      hp: null,
      inventory: {}
    })
    .eq('user_id', userId);

  if (error) {
    throw mapProgressError(error, 'Nao foi possivel zerar o progresso.');
  }

  return { cleared: true };
};

// =========================================================
// PAINEL DO JOGADOR
//
// Junta as duas metades numa chamada só: o progresso do capítulo (do SAVE,
// reversível) e o desempenho por tópico (do PERFIL DE APRENDIZADO, monotônico).
// Vêm juntos na resposta mas são coisas diferentes — zerar o progresso mexe só
// na primeira.
// =========================================================

export const getPerformance = async (userId, accessToken) => {
  const client = createUserSupabaseClient(accessToken);

  const [levels, puzzles, state, topics] = await Promise.all([
    client.from('levels').select('id, slug, title, order_index').order('order_index'),
    client.from('puzzles').select('id, slug, title, level_id, order_index').order('order_index'),
    client.from('user_game_state').select('solved_puzzles').eq('user_id', userId).maybeSingle(),
    client
      .from('user_topic_performance')
      .select('topic, attempts, correct_attempts, wrong_attempts, accuracy, estimated_skill_level')
      .eq('user_id', userId)
  ]);

  const falha = [levels, puzzles, state, topics].find((r) => r.error);

  if (falha) {
    throw mapProgressError(falha.error, 'Nao foi possivel carregar o painel.');
  }

  const resolvidos = new Set(state.data?.solved_puzzles ?? []);

  const fases = (levels.data ?? []).map((level) => {
    const doNivel = (puzzles.data ?? []).filter((p) => p.level_id === level.id);

    return {
      slug: level.slug,
      title: level.title,
      order: level.order_index,
      total: doNivel.length,
      solved: doNivel.filter((p) => resolvidos.has(p.slug)).length,
      puzzles: doNivel.map((p) => ({
        slug: p.slug,
        title: p.title,
        solved: resolvidos.has(p.slug)
      }))
    };
  });

  return {
    levels: fases,
    total: fases.reduce((n, f) => n + f.total, 0),
    solved: fases.reduce((n, f) => n + f.solved, 0),
    topics: (topics.data ?? []).map((t) => ({
      topic: t.topic,
      attempts: t.attempts,
      correct: t.correct_attempts,
      wrong: t.wrong_attempts,
      accuracy: Number(t.accuracy ?? 0),
      level: t.estimated_skill_level
    }))
  };
};

// =========================================================
// HISTÓRICO DA IA (página do jogador)
//
// O que a IA gerou para este jogador (ai_analysis_logs). Vai o enunciado, mas
// nunca a solução nem as peças: a página não pode entregar a resposta.
// =========================================================

const AI_HISTORY_LIMIT = 100;

// Motivos das versões recusadas ANTES da aceita. O rastro só existe no resumo:
// "... Tentativas: modelo: motivo | modelo: motivo | modelo: aceito".
const rejectedVersions = (summary) => {
  const trace = (summary ?? '').split('Tentativas: ')[1];

  if (!trace) {
    return [];
  }

  return trace
    .split(' | ')
    .map((step) => step.replace(/^gemini[^:]*: /, ''))
    .filter((step) => step !== 'aceito');
};

export const getAiHistory = async (userId, accessToken) => {
  const client = createUserSupabaseClient(accessToken);
  const countLogs = () => client
    .from('ai_analysis_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .not('accepted', 'is', null);

  const [logs, total, accepted] = await Promise.all([
    client
      .from('ai_analysis_logs')
      .select('id, topic, accepted, previous_difficulty, suggested_difficulty, accuracy_snapshot, attempts_snapshot, latency_ms, problems, analysis_summary, generated_puzzle, created_at, puzzles(title)')
      .eq('user_id', userId)
      .not('accepted', 'is', null)
      .order('created_at', { ascending: false })
      .limit(AI_HISTORY_LIMIT),
    countLogs(),
    countLogs().eq('accepted', true)
  ]);

  const falha = [logs, total, accepted].find((r) => r.error);

  if (falha) {
    throw mapProgressError(falha.error, 'Nao foi possivel carregar o historico da IA.');
  }

  return {
    total: total.count ?? 0,
    accepted: accepted.count ?? 0,
    items: (logs.data ?? []).map((row) => ({
      id: row.id,
      title: row.puzzles?.title ?? row.generated_puzzle?.title ?? 'Desafio',
      topic: row.topic,
      accepted: row.accepted,
      from: row.previous_difficulty,
      to: row.suggested_difficulty,
      accuracy: Number(row.accuracy_snapshot ?? 0),
      attempts: row.attempts_snapshot ?? 0,
      latencyMs: row.latency_ms,
      briefing: row.accepted ? [row.generated_puzzle?.briefing ?? []].flat() : [],
      rejected: row.accepted ? rejectedVersions(row.analysis_summary) : [],
      problems: row.accepted ? null : row.problems,
      createdAt: row.created_at
    }))
  };
};

export const getUserSettings = async (userId, accessToken) => {
  const client = createUserSupabaseClient(accessToken);
  const { data, error } = await client
    .from('user_settings')
    .select('music_volume, sfx_volume')
    .eq('user_id', userId)
    .single();

  if (error) {
    throw mapProgressError(error, 'Nao foi possivel carregar as configuracoes.');
  }

  return data;
};

export const updateUserSettings = async (userId, accessToken, changes = {}) => {
  const update = {};

  volumeFields.forEach((field) => {
    if (changes[field] !== undefined) {
      update[field] = normalizeVolume(changes[field], field);
    }
  });

  if (Object.keys(update).length === 0) {
    const error = new Error('Informe music_volume ou sfx_volume.');
    error.statusCode = 400;
    throw error;
  }

  const client = createUserSupabaseClient(accessToken);
  const { data, error } = await client
    .from('user_settings')
    .update(update)
    .eq('user_id', userId)
    .select('music_volume, sfx_volume')
    .single();

  if (error) {
    throw mapProgressError(error, 'Nao foi possivel salvar as configuracoes.');
  }

  return data;
};

// =========================================================
// TENTATIVAS (perfil de aprendizado)
//
// Entrada do sistema adaptativo. Uma linha = uma abertura do console, com
// quantas vezes o jogador errou dentro dela.
//
// NAO faz parte do save: e gravado quando acontece e nunca revertido por
// carregar um save. Toda a escrita vive na funcao record_puzzle_attempt, que
// grava a tentativa e atualiza o desempenho por topico na mesma transacao.
// =========================================================

const MAX_ERRORS = 999;
const MAX_SECONDS = 3600;

const normalizeCount = (value, max, field) => {
  if (value === undefined || value === null) {
    return 0;
  }

  const n = Number(value);

  if (!Number.isFinite(n) || n < 0) {
    throw invalid(`${field} deve ser um numero maior ou igual a zero.`);
  }

  return Math.min(Math.round(n), max);
};

export const recordAttempt = async (userId, accessToken, payload = {}) => {
  const slug = payload.puzzle;

  if (typeof slug !== 'string' || !slug.trim() || slug.length > MAX_SLUG_LENGTH) {
    throw invalid('puzzle deve ser o slug do desafio.');
  }

  if (typeof payload.correct !== 'boolean') {
    throw invalid('correct deve ser true ou false.');
  }

  const client = createUserSupabaseClient(accessToken);
  const { data, error } = await client.rpc('record_puzzle_attempt', {
    p_puzzle_slug: slug.trim(),
    p_correct: payload.correct,
    p_errors: normalizeCount(payload.errors, MAX_ERRORS, 'errors'),
    p_seconds: normalizeCount(payload.seconds, MAX_SECONDS, 'seconds')
  });

  if (error) {
    throw mapProgressError(error, 'Nao foi possivel registrar a tentativa.');
  }

  // A funcao devolve o desempenho acumulado no topico do puzzle.
  const performance = Array.isArray(data) ? data[0] : data;

  return {
    attempts: performance?.attempts ?? 0,
    correctAttempts: performance?.correct_attempts ?? 0,
    accuracy: Number(performance?.accuracy ?? 0)
  };
};

// --- Capítulos concluídos (seleção de capítulos do menu) ---------------------
// Monotônico: só lê e insere (ver user_chapter_progress no schema). O cliente
// fala em número de capítulo, que é o chapters.order_index.

export const getCompletedChapters = async (userId, accessToken) => {
  const client = createUserSupabaseClient(accessToken);
  const { data, error } = await client
    .from('user_chapter_progress')
    .select('chapters(order_index)')
    .eq('user_id', userId);

  if (error) {
    throw mapProgressError(error, 'Nao foi possivel carregar os capitulos.');
  }

  return (data ?? []).map((row) => row.chapters?.order_index).filter(Number.isInteger).sort((a, b) => a - b);
};

export const completeChapter = async (userId, accessToken, chapterNumber) => {
  const number = Number(chapterNumber);

  if (!Number.isInteger(number) || number < 1) {
    const error = new Error('Informe o numero do capitulo.');
    error.statusCode = 400;
    throw error;
  }

  const client = createUserSupabaseClient(accessToken);
  const { data: chapter, error: chapterError } = await client
    .from('chapters')
    .select('id')
    .eq('order_index', number)
    .maybeSingle();

  if (chapterError || !chapter) {
    const error = new Error(chapterError?.message || 'Capitulo nao encontrado.');
    error.statusCode = chapterError ? 400 : 404;
    throw error;
  }

  // Concluir de novo não é erro: o registro já existe e fica como está.
  const { error } = await client
    .from('user_chapter_progress')
    .upsert({ user_id: userId, chapter_id: chapter.id }, { onConflict: 'user_id,chapter_id', ignoreDuplicates: true });

  if (error) {
    throw mapProgressError(error, 'Nao foi possivel registrar o capitulo.');
  }

  return getCompletedChapters(userId, accessToken);
};
