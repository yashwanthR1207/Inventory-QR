import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Layout } from '../components/layout/Layout';
import { Auth } from '../pages/auth/Auth';
import { Dashboard } from '../pages/dashboard/Dashboard';
import { Inventory } from '../pages/inventory/Inventory';
import { ProductCreate } from '../pages/inventory/ProductCreate';
import { ProductDetail } from '../pages/inventory/ProductDetail';
import { ScanQR } from '../pages/qr/ScanQR';

export const AppRoutes = () => {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div>
        <span>Loading session...</span>
      </div>
    );
  }

  if (!session) {
    return (
      <Routes>
        <Route path="/login" element={<Auth />} />
        <Route path="*" element={<Auth />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="create" element={<ProductCreate />} />
        <Route path="scan" element={<ScanQR />} />
        <Route path="product/:qrId" element={<ProductDetail />} />
        <Route path="login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
};
