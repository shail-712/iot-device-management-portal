const mongoose = require('mongoose');

// Limits match architecture.md §5. The routes check them too (express-validator),
// but the schema is the last line of defence before anything reaches MongoDB.
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true, // "Bob@X.com" and "bob@x.com" are the same account
      maxlength: 100,
      unique: true, // creates a unique index; a duplicate insert fails with code 11000
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // never loaded unless a query asks for it with .select('+passwordHash')
    },
    role: {
      type: String,
      enum: ['admin', 'user'],
      default: 'user',
    },
  },
  {
    timestamps: true, // adds createdAt and updatedAt automatically
    toJSON: {
      // Runs on every res.json(user): even a query that loaded the hash can't leak it.
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

module.exports = mongoose.model('User', userSchema);
