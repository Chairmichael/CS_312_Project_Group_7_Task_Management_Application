import { Router } from 'express';
import type { RequestHandler } from 'express';
import * as teams from '../controllers/TeamController.js';

const requireLogin: RequestHandler = (req, res, next) => {
    if (!req.session.userId) {
        res.redirect('/login');
        return;
    }
    next();
};

const router = Router();

router.use(requireLogin);
router.post('/', teams.create);
router.post('/join', teams.join);
router.post('/leave', teams.leave);

export default router;
