import type { Role } from '../generated/prisma/enums';

/** The caller identified by the authenticate middleware from a verified access token. */
export interface AuthenticatedUser {
  id: string;
  role: Role;
}

declare global {
  // Express exposes its Request type through this global namespace for augmentation.
  namespace Express {
    interface Request {
      /** Set by the authenticate middleware; undefined on unauthenticated routes. */
      user?: AuthenticatedUser;
    }
  }
}
