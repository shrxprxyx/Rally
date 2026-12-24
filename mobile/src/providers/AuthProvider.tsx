import type { Profile, Role, UpdateMeInput } from '@rally/shared';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { ApiError } from '../lib/apiClient';
import { api } from '../lib/api';
import { AuthFailure, authErrorMessage, deriveAuthStatus, type AuthErrorLike, type AuthStatus, type ProfileLookup } from '../lib/auth';
import { supabase } from '../lib/supabase';

type AuthValue = {
  status: AuthStatus;
  email: string | null;
  profile: Profile | null;
  role: Role | null;
  // Why the profile could not be read, when status is "profileError".
  profileError: unknown;
  signIn: (email: string, password: string) => Promise<void>;
  // `confirmEmail` is true when the account was made but the person must click a link before they can sign in.
  signUp: (email: string, password: string, role: Role) => Promise<{ confirmEmail: boolean }>;
  // The role chosen on the register screen, so profile setup can start with it. Lost if the app is closed, which is fine:
  // setup asks for the role anyway.
  pendingRole: Role | null;
  signOut: () => Promise<void>;
  // The first thing a new account does: choose Player or Court owner and give a name (ACC-2). The role cannot change afterwards.
  createProfile: (input: { role: Role; name: string }) => Promise<void>;
  // Saves changes to the signed-in person's own profile (name, photo, home location, sports). The role is not part of it.
  updateProfile: (changes: Omit<UpdateMeInput, 'role'>) => Promise<void>;
  retryProfile: () => void;
};

const AuthContext = createContext<AuthValue | null>(null);

// A signed-in user with no profile gets 404 PROFILE_NOT_FOUND. That is a normal state (setup is next), not a failure.
async function fetchProfile(): Promise<Profile | null> {
  try {
    return await api.get<Profile>('/me');
  } catch (error) {
    if (error instanceof ApiError && error.code === 'PROFILE_NOT_FOUND') return null;
    throw error;
  }
}

const meKey = (userId: string | undefined) => ['me', userId] as const;

// Who is signed in and what they can see. It restores the saved session when the app starts, follows sign-in and
// sign-out, and reads the profile from the API (the role decides which tabs a person gets).
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [pendingRole, setPendingRole] = useState<Role | null>(null);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => active && setSession(data.session))
      .catch(() => undefined) // No readable session means signed out. Never a crash at start-up.
      .finally(() => active && setRestoring(false));
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      setRestoring(false);
      // Whoever signs in next must never see the previous person's cached data.
      if (event === 'SIGNED_OUT') queryClient.clear();
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  // Supabase renews the token on a timer. Timers do not run in the background, so it is told to stop, and to start again
  // (renewing at once if it is due) when the app comes back.
  useEffect(() => {
    const apply = (state: string) => void (state === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh());
    apply(AppState.currentState ?? 'active');
    const subscription = AppState.addEventListener('change', apply);
    return () => subscription.remove();
  }, []);

  const userId = session?.user.id;
  const profileQuery = useQuery({ queryKey: meKey(userId), queryFn: fetchProfile, enabled: Boolean(session) });

  const lookup: ProfileLookup =
    profileQuery.status === 'pending' ? { state: 'pending' } : profileQuery.status === 'error' ? { state: 'error' } : { state: 'done', profile: profileQuery.data };
  const status = deriveAuthStatus({ restoring, hasSession: Boolean(session), profile: lookup });
  const profile = profileQuery.data ?? null;

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password }).catch((e: AuthErrorLike) => ({ error: e }));
    if (error) throw new AuthFailure(authErrorMessage(error));
  }, []);

  const signUp = useCallback(async (email: string, password: string, role: Role) => {
    const result = await supabase.auth.signUp({ email: email.trim(), password }).catch((e: AuthErrorLike) => ({ error: e, data: null }));
    if (result.error) throw new AuthFailure(authErrorMessage(result.error));
    setPendingRole(role);
    return { confirmEmail: !result.data?.session };
  }, []);

  // A local sign-out works with no network: it clears the saved session on this phone, which is what matters here.
  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' });
  }, []);

  const createProfile = useCallback(
    async (input: { role: Role; name: string }) => {
      const created = await api.patch<Profile>('/me', { role: input.role, name: input.name.trim() });
      queryClient.setQueryData(meKey(userId), created);
    },
    [queryClient, userId],
  );

  const updateProfile = useCallback(
    async (changes: Omit<UpdateMeInput, 'role'>) => {
      const updated = await api.patch<Profile>('/me', changes);
      queryClient.setQueryData(meKey(userId), updated);
    },
    [queryClient, userId],
  );

  const retryProfile = useCallback(() => void profileQuery.refetch(), [profileQuery]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      email: session?.user.email ?? null,
      profile,
      role: profile?.role ?? null,
      profileError: profileQuery.error,
      signIn,
      signUp,
      pendingRole,
      signOut,
      createProfile,
      updateProfile,
      retryProfile,
    }),
    [status, session, profile, profileQuery.error, signIn, signUp, pendingRole, signOut, createProfile, updateProfile, retryProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
