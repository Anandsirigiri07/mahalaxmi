const express = require('express');
const router = express.Router();
const systemController = require('../controllers/system.controller');
const { optionalAuth } = require('../middleware/auth');

router.get('/integrations', optionalAuth, systemController.getIntegrations);
router.post('/test-notification', optionalAuth, systemController.sendTestNotification);
router.get('/database', optionalAuth, systemController.getDatabaseInspector);

module.exports = router;
