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
router.post('/:id/members', teams.addMember);
router.delete('/:id/members/:email', teams.removeMember);

export default router;
