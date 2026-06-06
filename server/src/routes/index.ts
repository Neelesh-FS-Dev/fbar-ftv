import { Router } from 'express';
import auth from './auth.routes.js';
import events from './events.routes.js';
import menu from './menu.routes.js';
import bookings from './bookings.routes.js';
import reservations from './reservations.routes.js';
import payments from './payments.routes.js';
import orders from './orders.routes.js';
import requests from './requests.routes.js';
import tickets from './tickets.routes.js';
import tables from './tables.routes.js';
import loyalty from './loyalty.routes.js';
import admin from './admin.routes.js';

const router = Router();

router.get('/health', (_req, res) => res.json({ status: 'ok', service: 'fbar-ftv-api' }));

router.use('/auth', auth);
router.use('/events', events);
router.use('/menu', menu);
router.use('/bookings', bookings);
router.use('/reservations', reservations);
router.use('/payments', payments);
router.use('/orders', orders);
router.use('/requests', requests);
router.use('/tickets', tickets);
router.use('/table', tables);
router.use('/loyalty', loyalty);
router.use('/admin', admin);

export default router;
