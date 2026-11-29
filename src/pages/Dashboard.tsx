import React, { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { computeProductStatus, formatSupabaseError } from '../lib/inventoryUtils';
import type {
  InventoryTransactionWithProduct,
  ProductStatus,
} from '../types/database.types';
import { Package, AlertTriangle, AlertCircle, Clock, CheckCircle } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

export const Dashboard: React.FC = () => {
  const [stats, setStats] = useState({
    totalProducts: 0,
    totalStock: 0,
    lowStock: 0,
    outOfStock: 0,
    expiringSoon: 0,
    expired: 0,
  });

  const [recentTransactions, setRecentTransactions] = useState<
    InventoryTransactionWithProduct[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchDashboardData = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      setErrorMessage(null);

      const [{ data: products, error: pError }, { data: txs, error: tError }] =
        await Promise.all([
          supabase.from('products').select('*'),
          supabase
            .from('inventory_transactions')
            .select('*, products(product_name, qr_id)')
            .order('created_at', { ascending: false })
            .limit(5),
        ]);

      if (pError) throw pError;
      if (tError) throw tError;

      const today = new Date();
      const startOfToday = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
      );
      const nextMonth = new Date(startOfToday);
      nextMonth.setMonth(nextMonth.getMonth() + 1);

      let totalStock = 0;
      let lowStock = 0;
      let outOfStock = 0;
      let expiringSoon = 0;
      let expired = 0;

      const statusUpdates: Array<{ id: string; status: ProductStatus }> = [];

      (products || []).forEach((p) => {
        totalStock += p.quantity;

        if (p.quantity === 0) {
          outOfStock++;
        } else if (p.quantity <= p.minimum_stock) {
          lowStock++;
        }

        if (p.expiry_date) {
          const expDate = new Date(p.expiry_date);
          if (!Number.isNaN(expDate.getTime())) {
            if (expDate < startOfToday) {
              expired++;
            } else if (expDate <= nextMonth) {
              expiringSoon++;
            }
          }
        }

        const expectedStatus = computeProductStatus(
          p.quantity,
          p.minimum_stock,
          p.expiry_date,
          today
        );
        if (p.status !== expectedStatus) {
          statusUpdates.push({ id: p.id, status: expectedStatus });
        }
      });

      if (statusUpdates.length > 0) {
        await Promise.all(
          statusUpdates.map(({ id, status }) =>
            supabase.from('products').update({ status }).eq('id', id)
          )
        );
      }

      setStats({
        totalProducts: products?.length || 0,
        totalStock,
        lowStock,
        outOfStock,
        expiringSoon,
        expired,
      });

      setRecentTransactions((txs as InventoryTransactionWithProduct[]) || []);
    } catch (error) {
      const msg = formatSupabaseError(error, 'Failed to load dashboard data.');
      console.error('Dashboard fetch error:', error);
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData(true);

    if (!isSupabaseConfigured) return;

    const channel = supabase
      .channel('dashboard-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        () => {
          fetchDashboardData(false);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventory_transactions' },
        () => {
          fetchDashboardData(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchDashboardData]);

  const handleClearData = async () => {
    if (
      window.confirm(
        'WARNING: This will permanently delete ALL products and transactions. This cannot be undone. Are you absolutely sure?'
      )
    ) {
      try {
        setLoading(true);
        const { error: txDeleteError } = await supabase
          .from('inventory_transactions')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');

        if (txDeleteError) throw txDeleteError;

        const { error } = await supabase
          .from('products')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');

        if (error) throw error;

        toast.success('All data has been cleared.');
        fetchDashboardData(true);
      } catch (error) {
        toast.error(formatSupabaseError(error, 'Failed to clear data.'));
        setLoading(false);
      }
    }
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner"></div> Loading dashboard...
      </div>
    );
  }

  return (
    <div>
      <div className="page-title">
        <h1>Inventory Dashboard</h1>
        <button className="btn btn-danger" onClick={handleClearData}>
          Clear All Data
        </button>
      </div>

      {errorMessage && (
        <div className="card mb-4" style={{ borderColor: 'rgba(220, 38, 38, 0.35)' }}>
          <p className="text-danger font-medium">{errorMessage}</p>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-icon icon-blue">
            <Package size={22} />
          </div>
          <div className="stat-content">
            <h3>Total Products</h3>
            <p>{stats.totalProducts}</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-green">
            <CheckCircle size={22} />
          </div>
          <div className="stat-content">
            <h3>Total Stock</h3>
            <p>{stats.totalStock}</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-yellow">
            <AlertTriangle size={22} />
          </div>
          <div className="stat-content">
            <h3>Low Stock</h3>
            <p>{stats.lowStock}</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-red">
            <AlertCircle size={22} />
          </div>
          <div className="stat-content">
            <h3>Out of Stock</h3>
            <p>{stats.outOfStock}</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-yellow">
            <Clock size={22} />
          </div>
          <div className="stat-content">
            <h3>Expiring Soon</h3>
            <p>{stats.expiringSoon}</p>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-red">
            <AlertCircle size={22} />
          </div>
          <div className="stat-content">
            <h3>Expired</h3>
            <p>{stats.expired}</p>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-4">Recent Transactions</h2>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Product</th>
                <th>Type</th>
                <th>Qty</th>
                <th>Stock After</th>
              </tr>
            </thead>
            <tbody>
              {recentTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    style={{ textAlign: 'center', color: 'var(--text-tertiary)' }}
                  >
                    No transactions found.
                  </td>
                </tr>
              ) : (
                recentTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td>{format(new Date(tx.created_at), 'MMM d, HH:mm')}</td>
                    <td>
                      {tx.products?.product_name || 'Deleted Product'} <br />
                      <small className="text-secondary">{tx.products?.qr_id || '-'}</small>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          tx.transaction_type === 'STOCK_IN'
                            ? 'badge-active'
                            : tx.transaction_type === 'SALE'
                              ? 'badge-out_of_stock'
                              : 'badge-low_stock'
                        }`}
                      >
                        {tx.transaction_type}
                      </span>
                    </td>
                    <td>{tx.quantity}</td>
                    <td>{tx.new_stock}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
