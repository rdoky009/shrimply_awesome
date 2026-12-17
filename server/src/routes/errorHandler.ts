import type { Response } from 'express';
import { ServiceError } from '../services/tankPersistence.js';

export function handleRouteError(
  res: Response,
  err: unknown,
  label: string,
  fallbackMessage: string,
): void {
  if (err instanceof ServiceError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  console.error(label, err);
  res.status(500).json({ error: fallbackMessage });
}
