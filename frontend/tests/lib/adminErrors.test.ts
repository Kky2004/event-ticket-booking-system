import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/apiError';
import { ADMIN_ONLY_MESSAGE, splitAdminError } from '../../src/lib/adminErrors';

describe('splitAdminError', () => {
  it('turns any 403 into the admin-only message, ignoring its details', () => {
    const error = new ApiError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Admin access required',
      details: [{ path: 'name', message: 'ignored' }],
    });

    expect(splitAdminError(error, ['name'])).toEqual({
      fieldErrors: {},
      formError: ADMIN_ONLY_MESSAGE,
    });
  });

  it('places other errors like splitApiError (code mapped to a field)', () => {
    const error = new ApiError({
      status: 409,
      code: 'EVENT_CODE_TAKEN',
      message: 'An event with this event code already exists',
    });

    expect(splitAdminError(error, ['eventCode'], { EVENT_CODE_TAKEN: 'eventCode' })).toEqual({
      fieldErrors: { eventCode: 'An event with this event code already exists' },
      formError: null,
    });
  });
});
