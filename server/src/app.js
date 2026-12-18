const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const config = require('./config');

const app = express(); // create the Express app

app.use(helmet()); // add security-related HTTP headers
app.use(cors({ origin: config.clientOrigin })); // allow requests only from our frontend's URL
app.use(express.json({ limit: '10kb' })); // parse JSON bodies, max size 10kb

// Routes will be mounted here from Phase 1 on (auth, users, devices, stats).

module.exports = app; // export app so it can be used in server.js (app.listen)
