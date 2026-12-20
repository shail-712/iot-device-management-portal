const http = require('http');
const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');
const { initSocket } = require('./socket');
const { startStatusSweeper } = require('./services/statusSweeper');

async function start() {
  await mongoose.connect(config.mongoUri);
  console.log('MongoDB connected');

  // One HTTP server, so Socket.IO can share port 3000 with Express in Phase 3.
  const server = http.createServer(app);
  initSocket(server); // Socket.IO on the same port as the REST API
  // listen() reports failures (e.g. port in use) as an event, not a rejected promise.
  server.on('error', (err) => {
    console.error(`Failed to start server: ${err.message}`);
    process.exit(1);
  });
  server.listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}`);
  });
  startStatusSweeper(); // only after MongoDB is connected
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
