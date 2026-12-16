import { useEffect, useState } from 'react';
import { LockKeyhole, LogOut, ShieldAlert } from 'lucide-react';

import { supabase } from '../lib/supabase';
import { Button } from '../components/Button';

type AccessState = 'checking' | 'signed-out' | 'denied' | 'admin';

export function AdminAccess() {
  const [access, setAccess] = useState<AccessState>('checking');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [formError, setFormError] = useState('');
  const [verificationError, setVerificationError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    let generation = 0;

    const verifyAccess = async () => {
      const requestGeneration = ++generation;
      setAccess('checking');
      setVerificationError('');

      try {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (!mounted || requestGeneration !== generation) return;

        if (userError || !userData.user) {
          setUserEmail('');
          setAccess('signed-out');
          return;
        }

        setUserEmail(userData.user.email ?? '');

        const { data: isAdmin, error: roleError } = await supabase.rpc('is_admin');
        if (!mounted || requestGeneration !== generation) return;

        if (roleError) {
          setVerificationError('Admin authorization could not be verified. Access is blocked.');
          setAccess('denied');
          return;
        }

        setAccess(isAdmin === true ? 'admin' : 'denied');
      } catch {
        if (!mounted || requestGeneration !== generation) return;
        setVerificationError('Admin authorization could not be verified. Access is blocked.');
        setAccess('denied');
      }
    };

    const { data: authListener } = supabase.auth.onAuthStateChange(() => {
      // Supabase recommends keeping auth callbacks synchronous; defer API calls.
      window.setTimeout(() => void verifyAccess(), 0);
    });

    return () => {
      mounted = false;
      generation += 1;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleSignIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setFormError('');

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setFormError('Sign-in failed. Check your credentials and try again.');
      }
    } catch {
      setFormError('Sign-in failed. Check your credentials and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setFormError('');
    try {
      const { error } = await supabase.auth.signOut();
      if (error) setFormError('Sign-out failed. Please try again.');
    } catch {
      setFormError('Sign-out failed. Please try again.');
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F4F0] px-5 py-16 text-[#111111]">
      <section className="w-full max-w-md border border-black/10 bg-white p-7 shadow-sm sm:p-10">
        <div className="mb-8 flex h-12 w-12 items-center justify-center rounded-full bg-[#111111] text-white">
          {access === 'denied' ? <ShieldAlert size={21} /> : <LockKeyhole size={21} />}
        </div>

        <p className="mb-3 text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">
          MNC / Restricted area
        </p>

        {access === 'checking' && (
          <div role="status" aria-live="polite">
            <h1 className="text-2xl font-semibold">Verifying access</h1>
            <p className="mt-3 text-sm leading-6 text-neutral-600">
              Checking your Supabase session and admin authorization.
            </p>
          </div>
        )}

        {access === 'signed-out' && (
          <>
            <h1 className="text-2xl font-semibold">Admin sign-in</h1>
            <p className="mt-3 text-sm leading-6 text-neutral-600">
              Sign in with an account that has been provisioned as a MNC administrator.
            </p>

            <form className="mt-7 space-y-4" onSubmit={handleSignIn}>
              <label className="block text-xs font-medium">
                Email
                <input
                  className="mt-2 w-full border border-black/15 px-3 py-3 text-sm outline-none focus:border-black"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>

              <label className="block text-xs font-medium">
                Password
                <input
                  className="mt-2 w-full border border-black/15 px-3 py-3 text-sm outline-none focus:border-black"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>

              {formError && <p className="text-sm text-red-700" role="alert">{formError}</p>}

              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Signing in…' : 'Sign in securely'}
              </Button>
            </form>
          </>
        )}

        {access === 'denied' && (
          <>
            <h1 className="text-2xl font-semibold">Admin access required</h1>
            <p className="mt-3 text-sm leading-6 text-neutral-600">
              {userEmail ? `The signed-in account ${userEmail} is not authorized.` : 'This account is not authorized.'}
              {' '}Access is granted only when Supabase confirms an admin profile.
            </p>
            {verificationError && <p className="mt-3 text-sm text-red-700" role="alert">{verificationError}</p>}
            {formError && <p className="mt-4 text-sm text-red-700" role="alert">{formError}</p>}
            <div className="mt-7">
              <Button variant="outline" onClick={handleSignOut}>
                <span className="flex items-center gap-2"><LogOut size={16} /> Sign out</span>
              </Button>
            </div>
          </>
        )}

        {access === 'admin' && (
          <>
            <h1 className="text-2xl font-semibold">Admin access verified</h1>
            <p className="mt-3 text-sm leading-6 text-neutral-600">
              Your administrator profile is valid. Order and customer management tools are not enabled in this release.
            </p>
            {formError && <p className="mt-4 text-sm text-red-700" role="alert">{formError}</p>}
            <div className="mt-7">
              <Button variant="outline" onClick={handleSignOut}>
                <span className="flex items-center gap-2"><LogOut size={16} /> Sign out</span>
              </Button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
