import { z } from 'zod';
import { HttpError } from '../utils/httpError.js';

/**
 * Validate untrusted input (body, query, params) against a Zod schema.
 * Returns typed, cleaned data or throws a 400 with field-level messages.
 */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      fields[key] ??= issue.message;
    }
    throw new HttpError(400, 'Validation failed', fields);
  }
  return result.data;
}

/** Common reusable schemas. */
export const idParam = z.object({ id: z.coerce.number().int().positive() });
export const money = z.coerce
  .number({ error: 'Amount must be a number' })
  .positive('Amount must be greater than 0')
  .max(9_999_999_999.99, 'Amount is too large')
  .transform((n) => Math.round(n * 100) / 100);
export const monthStr = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM');
export const dateStr = z.iso.date({ error: 'Date must be YYYY-MM-DD' });
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a hex value like #22c55e');
