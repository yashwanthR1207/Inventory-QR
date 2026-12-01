import { NavLink } from 'react-router-dom';
import {
  ChevronLeft,
  LayoutDashboard,
  LogOut,
  PackageSearch,
  PlusCircle,
  QrCode,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';

export const Sidebar = ({ isOpen = true, onClose, onNavigate }) => {
  const { signOut } = useAuth();

  const navItems = [
    { to: '/', icon: <LayoutDashboard size={20} />, label: 'Dashboard' },
    { to: '/inventory', icon: <PackageSearch size={20} />, label: 'Inventory' },
    { to: '/create', icon: <PlusCircle size={20} />, label: 'Generate QR' },
    { to: '/scan', icon: <QrCode size={20} />, label: 'Scan QR' },
  ];

  return (
    <aside className="sidebar" aria-hidden={!isOpen}>
      <div className="sidebar-header">
        <div className="sidebar-brand">
          <QrCode size={22} className="text-accent" />
          <span>StockQR</span>
        </div>
        {onClose && (
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Slide sidebar closed"
            title="Hide sidebar"
          >
            <ChevronLeft size={16} />
          </button>
        )}
      </div>
      <nav className="sidebar-nav">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            end={item.to === '/'}
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-divider" />
      <div className="sidebar-footer">
        <button
          type="button"
          className="btn btn-secondary w-full"
          style={{ justifyContent: 'center' }}
          onClick={signOut}
        >
          <LogOut size={16} /> <span>Logout</span>
        </button>
      </div>
    </aside>
  );
};
