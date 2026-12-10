import { ValidationError } from './errors';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function assertNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${fieldName} is required and must be a non-empty string`);
  }
  return value.trim();
}

export function validateEmail(value: unknown): string {
  const normalized = assertNonEmptyString(value, 'Email').toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    throw new ValidationError('Please provide a valid email address');
  }
  return normalized;
}

export function validatePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 6) {
    throw new ValidationError('Password must be at least 6 characters long');
  }
  return value;
}

export function assertPositiveInteger(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new ValidationError(`${fieldName} must be a whole number of at least 1`);
  }
  return value;
}

export function assertNonNegativeInteger(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new ValidationError(`${fieldName} must be a non-negative whole number`);
  }
  return value;
}

export function assertNonNegativeNumber(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value) || value < 0) {
    throw new ValidationError(`${fieldName} must be a non-negative number`);
  }
  return Number(value.toFixed(2));
}

export function validateIsoDateTime(value: unknown, fieldName = 'dateTime'): string {
  const raw = assertNonEmptyString(value, fieldName);
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError(`${fieldName} must be a valid ISO date-time string`);
  }
  return parsed.toISOString();
}

export function parsePositiveId(rawId: string | string[], label: string): number {
  const value = Array.isArray(rawId) ? rawId[0] : rawId;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ValidationError(`Invalid ${label}`);
  }
  return parsed;
}
