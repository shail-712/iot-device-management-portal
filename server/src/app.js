const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const config = require('./config');
const authRoutes = require('./routes/auth.routes');
const usersRoutes = require('./routes/users.routes');
const devicesRoutes = require('./routes/devices.routes');
const statsRoutes = require('./routes/stats.routes');
const { notFound, errorHandler } = require('./middleware/error');

const app = express(); // create the Express app

app.use(helmet()); // add security-related HTTP headers
app.use(cors({ origin: config.clientOrigin })); // allow requests only from our frontend's URL
app.use(express.json({ limit: '10kb' })); // parse JSON bodies, max size 10kb

app.use('/api/auth', authRoutes); // POST /api/auth/login, GET /api/auth/me
app.use('/api/users', usersRoutes); // list for everyone logged in, writes for admins
app.use('/api/devices', devicesRoutes); // same rule: reads for everyone, writes for admins
app.use('/api/stats', statsRoutes); // dashboard counts, any logged-in role

// These two must stay last: unknown routes, then every error.
app.use(notFound);
app.use(errorHandler);

module.exports = app; // export app so it can be used in server.js (app.listen)
