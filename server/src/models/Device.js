const crypto = require('crypto');
const mongoose = require('mongoose');

// Shared with devices.routes.js so the route checks and the schema can't drift apart.
const DEVICE_TYPES = ['sensor', 'gateway', 'camera', 'thermostat'];
const DEVICE_STATUSES = ['online', 'offline'];

// Limits match architecture.md §5. The routes check them too (express-validator),
// but the schema is the last line of defence before anything reaches MongoDB.
const deviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },
    serialNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true, // "ab-12" and "AB-12" are the same device
      minlength: 4,
      maxlength: 30,
      match: /^[A-Z0-9-]+$/, // checked after uppercase, so lowercase input is fine
      unique: true, // a duplicate insert fails with code 11000 -> 409 in error.js
    },
    type: {
      type: String,
      required: true,
      enum: DEVICE_TYPES,
    },
    location: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '', // optional: 0-100 characters
    },
    // Only the server changes these three: heartbeats, the sweeper and the demo switch (Phase 3).
    status: {
      type: String,
      enum: DEVICE_STATUSES,
      default: 'offline', // a new device is offline until its first heartbeat
    },
    lastSeen: {
      type: Date,
      default: null, // null = never sent a heartbeat
    },
    simulatedDown: {
      type: Boolean,
      default: false, // demo switch: while true, heartbeats are ignored
    },
    // The device's password for POST /:id/heartbeat. 16 random bytes = 32 hex characters.
    deviceKey: {
      type: String,
      default: () => crypto.randomBytes(16).toString('hex'), // a new key for every device
      select: false, // never loaded unless a query asks for it with .select('+deviceKey')
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User', // lets .populate('assignedTo', 'name') turn the id into { _id, name }
      default: null, // null = unassigned
    },
  },
  {
    timestamps: true, // adds createdAt and updatedAt automatically
    toJSON: {
      // Runs on every res.json(device): even a query that loaded the key can't leak it.
      transform(_doc, ret) {
        delete ret.deviceKey;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// The list filters by these (architecture.md §5); serialNumber already has its unique index.
deviceSchema.index({ status: 1 });
deviceSchema.index({ type: 1 });
deviceSchema.index({ assignedTo: 1 });

module.exports = mongoose.model('Device', deviceSchema);
module.exports.DEVICE_TYPES = DEVICE_TYPES;
module.exports.DEVICE_STATUSES = DEVICE_STATUSES;
