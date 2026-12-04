import { Router } from 'express';
import {
  deleteProgress,
  gameStatus,
  getAiHistory,
  getChapters,
  getPlayerPanel,
  getProgress,
  getSettings,
  postAttempt,
  postChapter,
  saveProgress,
  updateSettings
} from '../controllers/gameController.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/status', gameStatus);
router.get('/progress', requireAuth, getProgress);
router.put('/progress', requireAuth, saveProgress);
router.delete('/progress', requireAuth, deleteProgress);
router.post('/attempts', requireAuth, postAttempt);
router.get('/performance', requireAuth, getPlayerPanel);
router.get('/ai-history', requireAuth, getAiHistory);
router.get('/settings', requireAuth, getSettings);
router.patch('/settings', requireAuth, updateSettings);
router.get('/chapters', requireAuth, getChapters);
router.post('/chapters', requireAuth, postChapter);

export default router;
