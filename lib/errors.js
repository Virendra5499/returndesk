// One error shape for the whole API: every failure is a machine-readable
// { error: { code, message, details? } } with an honest HTTP status.
class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const badRequest = (message, details) => new ApiError(400, 'VALIDATION_ERROR', message, details);
const notFound = (message = 'Request not found.') => new ApiError(404, 'NOT_FOUND', message);
const conflict = (code, message, details) => new ApiError(409, code, message, details);

function handleError(err) {
  if (err instanceof ApiError) {
    const body = { error: { code: err.code, message: err.message } };
    if (err.details) body.error.details = err.details;
    return Response.json(body, { status: err.status });
  }
  // Postgres unique-violation safety net -> honest 409 instead of 500.
  if (err && err.code === '23505') {
    return Response.json(
      { error: { code: 'CONFLICT', message: 'That would violate a uniqueness rule on the server.' } },
      { status: 409 }
    );
  }
  console.error(err);
  return Response.json(
    { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' } },
    { status: 500 }
  );
}

module.exports = { ApiError, badRequest, notFound, conflict, handleError };
