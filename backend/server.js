require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.static(path.join(__dirname, '../frontend')));

const PORT = process.env.PORT || 3001;
const CACHE_TTL_MS = (Number(process.env.CACHE_TTL_SECONDS) || 300) * 1000;
const cache = new Map();

async function getCachedOrFetch(key, fetcher) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    return { ...hit.data, fromCache: true };
  }
  const data = await fetcher();
  cache.set(key, { ts: Date.now(), data });
  return { ...data, fromCache: false };
}

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timezone: 'Asia/Bangkok',
    keysConfigured: {
      waqi: Boolean(process.env.WAQI_API_TOKEN),
      openweather: Boolean(process.env.OPENWEATHER_API_KEY),
      openaq: Boolean(process.env.OPENAQ_API_KEY),
      iqair: Boolean(process.env.IQAIR_API_KEY)
    }
  });
});

app.get('/api/air4thai', async (req, res) => {
  try {
    const payload = await getCachedOrFetch('air4thai_bkk', async () => {
      const r = await fetch('http://air4thai.pcd.go.th/services/getNewAQI_JSON.php');
      if (!r.ok) throw new Error(`Air4Thai HTTP ${r.status}`);
      return await r.json();
    });
    res.json({ status: 'Connected', data: payload });
  } catch (err) {
    res.status(502).json({ status: 'Unavailable', error: err.message });
  }
});

app.get('/api/waqi', async (req, res) => {
  const token = process.env.WAQI_API_TOKEN;
  if (!token) return res.status(400).json({ status: 'Unavailable', error: 'WAQI_API_TOKEN not set in .env' });
  const { lat = 13.8898, lon = 100.5621 } = req.query;
  try {
    const payload = await getCachedOrFetch(`waqi_${lat}_${lon}`, async () => {
      const r = await fetch(`https://api.waqi.info/feed/geo:${lat};${lon}/?token=${encodeURIComponent(token)}`);
      return await r.json();
    });
    res.json({ status: 'Connected', data: payload });
  } catch (err) {
    res.status(502).json({ status: 'Unavailable', error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`MOJ Weather Server running at http://localhost:${PORT}`);
});
