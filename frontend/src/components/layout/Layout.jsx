import { useCallback, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, User } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { SupabaseSetupBanner } from '../common/SupabaseStatusBanner';
import { UnoQChatbot } from '../chatbot/UnoQChatbot';
import { useAuth } from '../../hooks/useAuth';
import { checkSupabaseConnection } from '../../services/supabaseClient';

const SIDEBAR_STORAGE_KEY = 'stockqr_sidebar_open';
const MOBILE_BREAKPOINT_PX = 768;

function getInitialSidebarState() {
  if (typeof window === 'undefined') return true;
  if (window.innerWidth <= MOBILE_BREAKPOINT_PX) return false;
  try {
    const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
}

export const Layout = () => {
  const { user, employeeLabel } = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(getInitialSidebarState);
  const [connection, setConnection] = useState({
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

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (
        e.key === 'Escape' &&
        isSidebarOpen &&
        window.innerWidth <= MOBILE_BREAKPOINT_PX
      ) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen]);

  const setSidebarState = (nextOpen) => {
    setIsSidebarOpen(nextOpen);
    if (typeof window !== 'undefined' && window.innerWidth > MOBILE_BREAKPOINT_PX) {
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(nextOpen));
      } catch {
        // Ignore storage errors
      }
    }
  };

  const toggleSidebar = () => {
    setSidebarState(!isSidebarOpen);
  };

  const handleNavSelect = () => {
    if (typeof window !== 'undefined' && window.innerWidth <= MOBILE_BREAKPOINT_PX) {
      setIsSidebarOpen(false);
    }
  };

  return (
    <div className={`app-container ${isSidebarOpen ? '' : 'sidebar-collapsed'}`}>
      {isSidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarState(false)}
          aria-hidden="true"
        />
      )}
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setSidebarState(false)}
        onNavigate={handleNavSelect}
      />
      <main className="main-content">
        <header className="top-header">
          <div className="header-left">
            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={toggleSidebar}
              aria-label={isSidebarOpen ? 'Slide sidebar closed' : 'Slide sidebar open'}
              aria-expanded={isSidebarOpen}
              title={isSidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            >
              {isSidebarOpen ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
            </button>
            <span className="header-title">StockQR — Inventory Management</span>
          </div>
          {user && (
            <div className="user-profile" title={`Logged in as ${user.email || employeeLabel}`}>
              <span className="user-badge">
                <User size={14} />
                <span>{employeeLabel}</span>
              </span>
            </div>
          )}
        </header>
        <div className="page-content">
          <SupabaseSetupBanner connection={connection} onRetry={verifyConnection} />
          <Outlet />
        </div>
      </main>
      <UnoQChatbot />
    </div>
  );
};
