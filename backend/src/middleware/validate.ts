import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

/** Validate req.body with a zod schema and replace it with the parsed (typed) value. */
export function validateBody(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const message =
        result.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') ||
        'Invalid request data';
      return res.status(400).json({ error: message });
    }
    req.body = result.data;
    next();
  };
}
