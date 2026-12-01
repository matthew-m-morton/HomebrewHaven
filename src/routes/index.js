import { Router } from 'express';
import { showHome } from '../controllers/indexController.js';
import { browse } from '../controllers/browseController.js';

const router = Router();
router.get('/', showHome);
export default router;

router.get('/browse', browse);

router.get('/boom', async () => {
  throw new Error('Test explosion');
});