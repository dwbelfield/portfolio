// The one error type of the GTM engine. A GtmError carries the HTTP status the router answers with, a stable
// machine-readable code and a message safe to show the caller. Any other error thrown inside the engine is an
// internal error: the router answers 500 with no detail and logs it through the logger port.

export class GtmError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'GtmError';
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
  toJSON() {
    return {code: this.code, message: this.message, ...(this.details === undefined ? {} : {details: this.details})};
  }
}

export const isGtmError = error => error instanceof GtmError;

export const badInput = (message, details) => new GtmError(400, 'invalid_input', message, details);
export const notFound = what => new GtmError(404, 'not_found', what + ' not found');
export const conflict = (message, details) => new GtmError(409, 'conflict', message, details);
export const forbidden = message => new GtmError(403, 'forbidden', message || 'Not allowed');
export const unavailable = (code, message) => new GtmError(503, code, message);
