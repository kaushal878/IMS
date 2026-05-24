const express = require('express');
const { getSetting, setSetting } = require('../db');

const router = express.Router();

router.get('/shop', (req, res) => {
  res.json({ shopName: getSetting('shop_name', 'My Shop') });
});

router.post('/login', (req, res) => {
  const { pin, shopName } = req.body;
  const savedPin = getSetting('admin_pin', '1234');
  if (String(pin) !== savedPin) {
    return res.status(401).json({ error: 'Wrong PIN' });
  }

  const name = (shopName || '').trim();
  if (name) {
    setSetting('shop_name', name);
  }

  res.json({
    success: true,
    shopName: getSetting('shop_name', 'My Shop'),
  });
});

router.post('/shop', (req, res) => {
  const { pin, shopName } = req.body;
  const savedPin = getSetting('admin_pin', '1234');
  if (String(pin) !== savedPin) {
    return res.status(401).json({ error: 'Wrong PIN' });
  }
  const name = (shopName || '').trim();
  if (!name) {
    return res.status(400).json({ error: 'Shop name is required' });
  }
  setSetting('shop_name', name);
  res.json({ success: true, shopName: name });
});

router.post('/change-pin', (req, res) => {
  const { oldPin, newPin } = req.body;
  if (!newPin || String(newPin).length < 4) {
    return res.status(400).json({ error: 'PIN must be at least 4 digits' });
  }
  if (String(oldPin) !== getSetting('admin_pin', '1234')) {
    return res.status(401).json({ error: 'Wrong current PIN' });
  }
  setSetting('admin_pin', String(newPin));
  res.json({ success: true });
});

module.exports = router;
