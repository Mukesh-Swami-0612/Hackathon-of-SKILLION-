export function apiError(code, field, message, status = 400) {
  const err = new Error(message || code);
  err.status = status;
  err.body = { error: { code, field, message } };
  return err;
}

export function notFoundMiddleware(req, res, next) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not Found' } });
}

export function errorMiddleware(err, req, res, next) {
  const status = err.status || 500;
  const payload = err.body || { error: { code: 'INTERNAL', message: 'Server error' } };
  res.status(status).json(payload);
}


