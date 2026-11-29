import React, { useCallback, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { Sidebar } from './Sidebar';
import {
  SupabaseSetupBanner,
  SupabaseStatusPill,
} from '../supabase/SupabaseStatusBanner';
import { useAuth } from '../../hooks/useAuth';
import {
  checkSupabaseConnection,
  type SupabaseConnectionResult,
} from '../../lib/supabaseClient';

export const Layout: React.FC = () => {
  const { employeeLabel, signOut } = useAuth();
  const [connection, setConnection] = useState<SupabaseConnectionResult>({
    status: 'checking',
    message: 'Checking Supabase connection...',
  });

  const verifyConnection = useCallback(async () => {
    setConnection({ status: 'checking', message: 'Checking Supabase connection...' });
    const result = await checkSupabaseConnection();
    setConnection(result);
  }, []);

  useEffect(() => {
    verifyConnection();
  }, [verifyConnection]);

  return (
    <div className="app-container">
      <Sidebar />
      <main className="main-content">
        <header className="top-header">
          <span className="header-title">StockQR — Inventory Management</span>
          <div className="user-profile">
            <SupabaseStatusPill connection={connection} />
            <div className="user-avatar" title={employeeLabel}>
              {employeeLabel.slice(0, 2)}
            </div>
            <span className="badge badge-active" style={{ fontSize: '0.75rem' }}>
              {employeeLabel}
            </span>
            <button
              type="button"
              onClick={signOut}
              className="btn btn-secondary"
              style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem' }}
            >
              <LogOut size={14} /> Logout
            </button>
          </div>
        </header>
        <div className="page-content">
          <SupabaseSetupBanner connection={connection} onRetry={verifyConnection} />
          <Outlet />
        </div>
      </main>
    </div>
  );
};
