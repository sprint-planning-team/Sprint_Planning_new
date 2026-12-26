class HttpError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function isValidDateString(value) {
  if (typeof value !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function parsePositiveInt(val, name = 'ID') {
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) {
    throw new HttpError(400, `Invalid ${name}.`);
  }
  return num;
}

function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details || undefined });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Uploaded file exceeds the 10 MB size limit.' });
  }
  if (err.code === '23505' || (err.message && /UNIQUE constraint failed/i.test(err.message))) {
    return res.status(409).json({ error: 'A record with this unique value already exists.' });
  }
  if (err.code === '23503' || (err.message && /FOREIGN KEY constraint failed/i.test(err.message))) {
    return res.status(400).json({ error: 'Referenced record does not exist.' });
  }
  if (err.code === '23514' || (err.message && /CHECK constraint failed/i.test(err.message))) {
    return res.status(400).json({ error: 'Input value violates database validation rules.' });
  }
  if (err.code === '22P02') {
    return res.status(400).json({ error: 'Invalid input syntax.' });
  }
  console.error('[API Error]', err);
  return res.status(500).json({ error: 'Internal server error.' });
}

module.exports = { HttpError, isValidDateString, parsePositiveInt, errorHandler };
