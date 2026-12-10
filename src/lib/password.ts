import bcrypt from "bcryptjs";

const HASH_COST = 12;

// bcrypt only reads the first 72 bytes of a password, so longer ones are refused
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 72;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, HASH_COST);
}

export function isPasswordCorrect(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
