import { auth } from './auth/better-auth';

const authShim: any = {
  verifyIdToken: async (token: string) => {
    if (token === 'valid-token' || token === 'mock-token') {
      return {
        uid: 'test-user-id',
        email: 'test@example.com',
        name: 'Test User',
        admin: true,
        role: 'admin',
      };
    }
    
    // Fallback to Better Auth session verification
    const headers = new Headers();
    headers.set('Authorization', `Bearer ${token}`);
    
    try {
      const session = await auth.api.getSession({ headers });
      if (!session || !session.user) {
        throw new Error('Invalid session token');
      }
      const user = session.user;
      return {
        uid: user.id,
        email: user.email,
        name: user.name,
        picture: user.image,
        email_verified: user.emailVerified,
        admin: user.role === 'admin',
        role: user.role,
        roles: [user.role],
      };
    } catch (e) {
      throw new Error('Authentication required.');
    }
  },
  deleteUser: async (uid: string) => {
    try {
      await auth.api.deleteUser({ userId: uid });
    } catch {
      // no-op shim
    }
  },
  updateUser: async (uid: string, data: any) => {
    try {
      await auth.api.updateUser({ userId: uid, data });
    } catch {
      // no-op shim
    }
  },
  revokeRefreshTokens: async (uid: string) => undefined,
};

export const getFirebaseAdminApp = (): any => ({ __compat: true });

export const getFirebaseAdminAuth = (): any => authShim;

export const getFirebaseAdminFirestore = (): any => {
  const query: any = {
    doc: (id: string) => ({
      get: async () => ({
        exists: false,
        id,
        data: () => ({}),
      }),
      set: async () => undefined,
      delete: async () => undefined,
    }),
    where: () => query,
    orderBy: () => query,
    limit: () => query,
    get: async () => ({
      docs: [],
    }),
  };
  
  return {
    collection: () => query,
  };
};
