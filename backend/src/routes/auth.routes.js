const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { authenticateUser } = require('../middleware/auth');

router.get('/config', authController.getAuthConfig);
router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/neon-sync', authController.neonSync);
router.post('/supabase-sync', authController.supabaseSync);
router.get('/owner-status', authController.getOwnerStatus);
router.post('/owner-register', authController.ownerRegister);
router.post('/owner-login', authController.ownerLogin);
router.post('/logout', authController.logout);
router.get('/me', authenticateUser, authController.getMe);
router.put('/profile', authenticateUser, authController.updateProfile);

// Saved Addresses
router.get('/addresses', authenticateUser, authController.getAddresses);
router.post('/addresses', authenticateUser, authController.addAddress);
router.delete('/addresses/:id', authenticateUser, authController.deleteAddress);

module.exports = router;
