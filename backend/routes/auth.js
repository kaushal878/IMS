const express = require('express');
const { getSetting, setSetting } = require('../mongo');

const router = express.Router();

router.get('/shop', async (req, res) => {
  const shopName = await getSetting('shop_name', 'My Shop');
  res.json({ shopName });
});

router.post('/login', async (req, res) => {
  const { pin, shopName } = req.body;
  const savedPin = await getSetting('admin_pin', '1234');
  if (String(pin) !== savedPin) {
    return res.status(401).json({ error: 'Wrong PIN' });
  }

  const name = (shopName || '').trim();
  if (name) {
    await setSetting('shop_name', name);
  }

  res.json({
    success: true,
    shopName: await getSetting('shop_name', 'My Shop'),
  });
});

router.post('/shop', async (req, res) => {
  const { pin, shopName } = req.body;
  const savedPin = await getSetting('admin_pin', '1234');
  if (String(pin) !== savedPin) {
    return res.status(401).json({ error: 'Wrong PIN' });
  }
  const name = (shopName || '').trim();
  if (!name) {
    return res.status(400).json({ error: 'Shop name is required' });
  }
  await setSetting('shop_name', name);
  res.json({ success: true, shopName: name });
});

router.post('/change-pin', async (req, res) => {
  const { oldPin, newPin } = req.body;
  if (!newPin || String(newPin).length < 4) {
    return res.status(400).json({ error: 'PIN must be at least 4 digits' });
  }
  if (String(oldPin) !== await getSetting('admin_pin', '1234')) {
    return res.status(401).json({ error: 'Wrong current PIN' });
  }
  await setSetting('admin_pin', String(newPin));
  res.json({ success: true });
});

module.exports = router;
