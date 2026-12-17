import { HttpErrorResponse } from '@angular/common/http';

/**
 * Every failed backend call becomes an ApiError with a message a person can
 * read, so pages never show raw HTTP errors.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status; 0 when the server couldn't be reached at all. */
    readonly status: number,
    /** Machine-readable code some endpoints send, e.g. "signin_required". */
    readonly code = '',
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const OFFLINE_MESSAGE = "Couldn't reach HTH. Check your internet and try again.";
export const TIMEOUT_MESSAGE = 'HTH took too long to answer. Please try again.';

/**
 * Reads FastAPI's error body. It comes in three shapes:
 *   {"detail": "Email or password is wrong"}               HTTPException with a string
 *   {"detail": {"code": "...", "message": "..."}}          HTTPException with an object
 *   {"detail": [{"loc": [...], "msg": "...", ...}]}         Pydantic validation (422)
 */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (!(error instanceof HttpErrorResponse)) {
    return new ApiError('Something went wrong. Please try again.', -1);
  }
  if (error.status === 0) return new ApiError(OFFLINE_MESSAGE, 0);

  const detail = detailOf(error.error);
  let message = '';
  let code = '';
  if (typeof detail === 'string') {
    message = detail;
  } else if (Array.isArray(detail)) {
    message = detail
      .map((d) => (isRecord(d) && typeof d['msg'] === 'string' ? d['msg'] : ''))
      .filter(Boolean)
      .join('. ');
  } else if (isRecord(detail)) {
    message = typeof detail['message'] === 'string' ? detail['message'] : '';
    code = typeof detail['code'] === 'string' ? detail['code'] : '';
  }
  return new ApiError(message || `Something went wrong (${error.status}).`, error.status, code);
}

function detailOf(body: unknown): unknown {
  return isRecord(body) ? body['detail'] : undefined;
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
