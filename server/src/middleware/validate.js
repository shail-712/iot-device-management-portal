const { validationResult, matchedData } = require('express-validator');

// Put after a route's express-validator rules.
// Fails with 400 { message, errors }, or keeps only the body fields the rules declared.
function validate(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    return res.status(400).json({
      message: 'Validation failed',
      errors: result.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }
  req.body = matchedData(req, { locations: ['body'] }); // unknown fields are stripped
  next();
}

module.exports = validate;
