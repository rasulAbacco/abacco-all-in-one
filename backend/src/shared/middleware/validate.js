import { ValidationError } from '../errors/index.js';

/** Zod validation of body / query / params. Parsed values replace the raw input (req.valid.*). */
export function validate({ body, query, params } = {}) {
  return function check(req, _res, next) {
    req.valid = req.valid || {};
    for (const [part, schema] of [['body', body], ['query', query], ['params', params]]) {
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) return next(new ValidationError(result.error.flatten().fieldErrors));
      req.valid[part] = result.data;
    }
    next();
  };
}
