import React from 'react';
import { AlertTriangle, CheckCircle2, Database, RefreshCw } from 'lucide-react';
import type { SupabaseConnectionResult } from '../../lib/supabaseClient';

export const SupabaseStatusPill: React.FC<{
  connection: SupabaseConnectionResult;
}> = ({ connection }) => {
  const isHealthy = connection.status === 'connected';

  return (
    <span
      className={`db-status-pill db-status-${connection.status}`}
      title={connection.message}
    >
      {isHealthy ? <CheckCircle2 size={14} /> : <Database size={14} />}
      <span>
        {connection.status === 'checking' && 'Checking Supabase...'}
        {connection.status === 'connected' && 'Supabase Connected'}
        {connection.status === 'unconfigured' && 'Supabase Not Configured'}
        {connection.status === 'missing_schema' && 'Supabase Schema Missing'}
        {connection.status === 'error' && 'Supabase Offline'}
      </span>
    </span>
  );
};

export const SupabaseSetupBanner: React.FC<{
  connection: SupabaseConnectionResult;
  onRetry: () => void;
}> = ({ connection, onRetry }) => {
  const showBanner =
    connection.status === 'unconfigured' ||
    connection.status === 'missing_schema' ||
    connection.status === 'error';

  if (!showBanner) return null;

  return (
    <div className="supabase-alert mb-4" role="alert">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <AlertTriangle size={18} className="text-warning" />
          <div>
            <strong>Supabase Connection Required:</strong>{' '}
            <span>{connection.message}</span>
            {connection.status === 'unconfigured' && (
              <div className="supabase-alert-hint">
                Create a <code>.env</code> file from <code>.env.example</code> with{' '}
                <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>,
                then restart the dev server.
              </div>
            )}
            {connection.status === 'missing_schema' && (
              <div className="supabase-alert-hint">
                Open your Supabase SQL Editor and execute{' '}
                <code>supabase/schema.sql</code>.
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onRetry}
          style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
        >
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    </div>
  );
};
