const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_MESSAGE = 2000;
const MAX_FIELD = 200;

const clean = (v) => (typeof v === 'string' ? v.trim() : '');

/**
 * Validate and clean an incoming lead.
 * @returns {{ valid: boolean, errors: string[], lead?: object }}
 */
export function validateLead(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: ['body must be a JSON object'] };
  }

  for (const f of ['name', 'email', 'company', 'message', 'source']) {
    if (input[f] !== undefined && input[f] !== null && typeof input[f] !== 'string') {
      errors.push(`${f} must be a string`);
    }
  }

  const name = clean(input.name);
  const email = clean(input.email).toLowerCase();
  const company = clean(input.company);
  const source = clean(input.source);
  const message = clean(input.message).slice(0, MAX_MESSAGE);

  if (!name) errors.push('name is required');
  if (!email) errors.push('email is required');
  else if (!EMAIL_RE.test(email) || email.length > 254) errors.push('email is not a valid email address');
  if (!message) errors.push('message is required');
  for (const [k, v] of Object.entries({ name, company, source })) {
    if (v.length > MAX_FIELD) errors.push(`${k} must be at most ${MAX_FIELD} characters`);
  }

  if (errors.length) return { valid: false, errors };
  return { valid: true, errors: [], lead: { name, email, company, message, source } };
}
