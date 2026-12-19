// Shapes of the user JSON the API sends and receives (architecture.md §5 and §6).

export type Role = 'admin' | 'user';

/** A user as returned by GET /api/users and /api/auth/me. Never has a password. */
export interface User {
  _id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string; // ISO date string
  updatedAt: string;
}

/** Body for POST /api/users. On PUT the password is optional (blank = keep current). */
export interface UserInput {
  name: string;
  email: string;
  role: Role;
  password?: string;
}

/** Same limits as server/src/models/User.js and the route validators. */
export const USER_LIMITS = {
  nameMin: 2,
  nameMax: 50,
  emailMax: 100,
  passwordMin: 8,
  passwordMax: 72,
} as const;
