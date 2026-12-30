// Errors and input checks shared by all routes.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const bad = (message) => new HttpError(400, message);

export function text(value, label, max, { required = true } = {}) {
  const v = typeof value === "string" ? value.trim() : "";
  if (required && !v) throw bad(`${label} is required.`);
  if (v.length > max) throw bad(`${label} must be at most ${max} characters.`);
  return v;
}

export function number(value, label, min, max, { integer = false } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max
    || (integer && !Number.isInteger(value))) {
    throw bad(`${label} must be a ${integer ? "whole " : ""}number between ${min} and ${max}.`);
  }
  return value;
}

export function emailOf(value) {
  const email = text(value, "Email", 190).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad("Enter a valid email address.");
  return email;
}

/** A new password from a request body. bcrypt only reads the first 72 bytes. */
export function passwordOf(value) {
  const password = typeof value === "string" ? value : "";
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    throw bad("Password must be between 8 and 72 characters.");
  }
  return password;
}
