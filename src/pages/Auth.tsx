import React, { useState } from 'react';
import { QrCode, AlertTriangle, LogIn, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { formatSupabaseError } from '../lib/inventoryUtils';

export const Auth: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [isLogin, setIsLogin] = useState(true);

  const resolveEmail = (input: string): string => {
    const trimmed = input.trim().toLowerCase();
    return trimmed.includes('@') ? trimmed : `${trimmed}@company.internal`;
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured) {
      toast.error(
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env first.'
      );
      return;
    }

    const trimmedId = identifier.trim();
    if (!trimmedId) {
      toast.error('Please enter your Employee ID or Email.');
      return;
    }

    setLoading(true);
    const email = resolveEmail(trimmedId);

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success('Signed in successfully!');
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;

        if (data.session) {
          toast.success('Account created and signed in!');
        } else {
          toast.success(
            'Account created! If email confirmation is enabled, verify your email or disable "Confirm email" in Supabase Auth settings.'
          );
          setIsLogin(true);
        }
      }
    } catch (error) {
      const message = formatSupabaseError(error, 'Authentication failed');
      if (message.includes('Invalid login credentials')) {
        toast.error('Invalid Employee ID / Email or Password');
      } else if (
        message.includes('rate limit') ||
        message.includes('email rate limit exceeded')
      ) {
        toast.error(
          'Rate limit reached. Disable "Confirm email" in Supabase Auth settings for Employee ID logins.'
        );
      } else {
        toast.error(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-branding">
          <div className="auth-logo">
            <QrCode size={28} />
          </div>
          <h1>StockQR</h1>
          <p>Intelligent Inventory Management</p>
        </div>

        {!isSupabaseConfigured && (
          <div className="supabase-alert mb-4" role="alert">
            <div className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-warning" />
              <div>
                <strong>Supabase Not Configured</strong>
                <div className="supabase-alert-hint">
                  Create <code>.env</code> from <code>.env.example</code> with{' '}
                  <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>.
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="auth-form-card">
          <h2>{isLogin ? 'Welcome back' : 'Create employee account'}</h2>
          <form onSubmit={handleAuth}>
            <div className="form-group">
              <label className="form-label" htmlFor="auth-identifier">
                Employee ID or Email
              </label>
              <input
                id="auth-identifier"
                type="text"
                className="form-control"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. EMP123 or name@company.com"
                autoComplete="username"
                required
              />
              <p className="auth-hint">
                Employee IDs automatically map to <code>@company.internal</code>.
              </p>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="auth-password">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                className="form-control"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                minLength={isLogin ? undefined : 6}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary w-full"
              style={{ marginTop: '0.5rem' }}
              disabled={loading}
            >
              {isLogin ? <LogIn size={16} /> : <UserPlus size={16} />}
              {loading
                ? 'Processing...'
                : isLogin
                  ? 'Sign In'
                  : 'Create Account'}
            </button>
          </form>

          <div className="auth-toggle">
            <button
              type="button"
              onClick={() => setIsLogin((prev) => !prev)}
            >
              {isLogin
                ? "Don't have an account? Sign up"
                : 'Already have an account? Sign in'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
