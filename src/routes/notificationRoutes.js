import express from 'express';
import { requireLogin } from '../middleware/auth.js';
import { list, open, readAll } from '../controllers/notificationController.js';

const router = express.Router();

router.get('/notifications', requireLogin, list);
router.post('/notifications/read-all', requireLogin, readAll);
router.post('/notifications/:id/read', requireLogin, open);

export default router;