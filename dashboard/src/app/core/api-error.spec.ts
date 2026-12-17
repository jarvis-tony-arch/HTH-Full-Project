import { HttpErrorResponse } from '@angular/common/http';

import { ApiError, OFFLINE_MESSAGE, toApiError } from './api-error';

const http = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('toApiError', () => {
  it('reads a plain FastAPI message', () => {
    const e = toApiError(http(401, { detail: 'Email or password is wrong' }));
    expect(e).toEqual(new ApiError('Email or password is wrong', 401));
  });

  it('reads a message and code from an object detail', () => {
    const e = toApiError(
      http(403, { detail: { code: 'signin_required', message: 'Sign in to keep checking.' } }),
    );
    expect(e.message).toBe('Sign in to keep checking.');
    expect(e.code).toBe('signin_required');
  });

  it('joins Pydantic validation messages', () => {
    const e = toApiError(
      http(422, { detail: [{ loc: ['body', 'email'], msg: 'Field required', type: 'missing' }] }),
    );
    expect(e.message).toBe('Field required');
    expect(e.status).toBe(422);
  });

  it('explains a network failure in plain words', () => {
    expect(toApiError(http(0, new ProgressEvent('error'))).message).toBe(OFFLINE_MESSAGE);
  });

  it('falls back to the status when the body has no detail', () => {
    expect(toApiError(http(502, 'Bad gateway')).message).toBe('Something went wrong (502).');
  });

  it('keeps an ApiError as it is', () => {
    const original = new ApiError('x', 418, 'teapot');
    expect(toApiError(original)).toBe(original);
  });
});
