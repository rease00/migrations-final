import { useMemo } from 'react';
import { useUser } from '@/contexts/UserContext';

export const useAuthSession = () => {
  const {
    user,
    isAuthenticated,
    isAdmin,
    hasUnlimitedAccess,
    signInWithEmail,
    signUpWithEmail,
    resendEmailVerification,
    requestPasswordReset,
    signOutUser,
    signInWithGoogle,
  } = useUser();

  return useMemo(() => ({
    user,
    isAuthenticated,
    isAdmin,
    hasUnlimitedAccess,
    isFirebaseConfigured: true,
    firebaseConfigIssue: '',
    signInWithEmail,
    signUpWithEmail,
    resendEmailVerification,
    requestPasswordReset,
    signOutUser,
    signInWithGoogle,
  }), [
    hasUnlimitedAccess,
    isAdmin,
    isAuthenticated,
    requestPasswordReset,
    resendEmailVerification,
    signInWithEmail,
    signInWithGoogle,
    signOutUser,
    signUpWithEmail,
    user,
  ]);
};
