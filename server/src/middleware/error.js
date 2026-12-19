// Every error leaves the API as { message, errors? } (architecture.md §6).

// Mounted after all routes: anything that reached here matched no route.
function notFound(req, res) {
  res.status(404).json({ message: 'Not found' });
}

// Express knows this is the error handler because it takes 4 arguments, so `next` must stay.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Unique index clash, e.g. an email (or later a serial number) that already exists.
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'value';
    return res.status(409).json({ message: `That ${field} is already in use` });
  }
  // A schema rule failed (the route validators should normally catch it first).
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return res.status(400).json({ message: 'Validation failed', errors });
  }
  // Malformed ObjectId in a query.
  if (err.name === 'CastError') {
    return res.status(400).json({ message: `Invalid ${err.path}` });
  }
  // Errors from express.json(): broken JSON (400) or a body over 10 kb (413).
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ message: err.expose ? err.message : 'Bad request' });
  }

  // Anything else is a bug: log it here, but never send stack traces to the client.
  console.error(err);
  res.status(500).json({ message: 'Something went wrong' });
}

module.exports = { notFound, errorHandler };
