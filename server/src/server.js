const http = require('http');
const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');

async function start() {
  await mongoose.connect(config.mongoUri);
  console.log('MongoDB connected');

  // One HTTP server, so Socket.IO can share port 3000 with Express in Phase 3.
  const server = http.createServer(app);
  server.listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
