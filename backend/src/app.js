const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const { initDb, isPostgres } = require('./db');

const authRoutes = require('./routes/auth');
const senderAuthRoutes = require('./routes/senderAuth');
const areaRoutes = require('./routes/areas');
const deliveryRoutes = require('./routes/deliveries');

const app = express();
const PORT = Number(process.env.PORT || 5001);

function getLanIpv4Addresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(nets)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  const networkUrls = getLanIpv4Addresses().map((ip) => `http://${ip}:${PORT}`);
  res.json({
    status: 'ok',
    service: 'rural-edelivery-backend',
    storage: isPostgres ? 'postgres' : 'sqlite-local',
    port: PORT,
    networkUrls,
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/sender-auth', senderAuthRoutes);
app.use('/api/areas', areaRoutes);
app.use('/api/deliveries', deliveryRoutes);

// Also serve built frontend directly on port 5001 for easy LAN access from phones
const distDir = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Unexpected server error.' });
});

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Rural eDelivery API listening on http://localhost:${PORT} [${isPostgres ? 'postgres' : 'sqlite'}]`);
      for (const ip of getLanIpv4Addresses()) {
        console.log(`LAN Access URL: http://${ip}:${PORT}`);
      }
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });
