import {
  clearGameState,
  completeChapter,
  getAiHistory as loadAiHistory,
  getCompletedChapters,
  getGameState,
  getPerformance,
  getUserSettings,
  recordAttempt,
  saveGameState,
  updateUserSettings
} from '../services/progressService.js';

export const gameStatus = (req, res) => {
  res.json({ status: 'game routes ready' });
};

// `progress: null` significa "nao existe save" — e assim que o menu decide se
// mostra CONTINUAR.
export const getProgress = async (req, res, next) => {
  try {
    const progress = await getGameState(req.user.id, req.accessToken);
    res.json({ progress });
  } catch (error) {
    next(error);
  }
};

export const saveProgress = async (req, res, next) => {
  try {
    const progress = await saveGameState(req.user.id, req.accessToken, req.body);
    res.json({ progress });
  } catch (error) {
    next(error);
  }
};

export const deleteProgress = async (req, res, next) => {
  try {
    await clearGameState(req.user.id, req.accessToken);
    res.json({ progress: null });
  } catch (error) {
    next(error);
  }
};

// Telemetria de aprendizado: gravada quando acontece e nunca revertida por
// carregar um save (ver "Save" no AGENTS.md).
export const postAttempt = async (req, res, next) => {
  try {
    const performance = await recordAttempt(req.user.id, req.accessToken, req.body);
    res.status(201).json({ performance });
  } catch (error) {
    next(error);
  }
};

export const getPlayerPanel = async (req, res, next) => {
  try {
    const panel = await getPerformance(req.user.id, req.accessToken);
    res.json({ panel });
  } catch (error) {
    next(error);
  }
};

export const getAiHistory = async (req, res, next) => {
  try {
    const history = await loadAiHistory(req.user.id, req.accessToken);
    res.json({ history });
  } catch (error) {
    next(error);
  }
};

export const getSettings = async (req, res, next) => {
  try {
    const settings = await getUserSettings(req.user.id, req.accessToken);
    res.json({ settings });
  } catch (error) {
    next(error);
  }
};

export const updateSettings = async (req, res, next) => {
  try {
    const settings = await updateUserSettings(
      req.user.id,
      req.accessToken,
      req.body
    );
    res.json({ settings });
  } catch (error) {
    next(error);
  }
};

// Capítulos concluídos: liberam a seleção de capítulos no menu.
export const getChapters = async (req, res, next) => {
  try {
    const chapters = await getCompletedChapters(req.user.id, req.accessToken);
    res.json({ chapters });
  } catch (error) {
    next(error);
  }
};

export const postChapter = async (req, res, next) => {
  try {
    const chapters = await completeChapter(req.user.id, req.accessToken, req.body?.chapter);
    res.json({ chapters });
  } catch (error) {
    next(error);
  }
};
