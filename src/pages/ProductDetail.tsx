import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { useAuth } from '../hooks/useAuth';
import {
  computeProductStatus,
  formatSupabaseError,
  nullableText,
} from '../lib/inventoryUtils';
import type { Product, InventoryTransaction } from '../types/database.types';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { Edit2, LogIn, LogOut, Move, History } from 'lucide-react';

type EditFormState = {
  product_name: string;
  sku: string;
  category: string;
  brand: string;
  description: string;
  unit: string;
  supplier: string;
  batch_number: string;
  unit_price: number;
  manufacturing_date: string;
  expiry_date: string;
  shelf_no: string;
  warehouse: string;
  minimum_stock: number;
};

export const ProductDetail: React.FC = () => {
  const { qrId } = useParams<{ qrId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [product, setProduct] = useState<Product | null>(null);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Modals state
  const [activeModal, setActiveModal] = useState<'SALE' | 'STOCK_IN' | 'SHIFT' | 'EDIT' | null>(
    null
  );
  const [actionQuantity, setActionQuantity] = useState(1);
  const [actionReference, setActionReference] = useState('');
  const [actionNotes, setActionNotes] = useState('');
  const [targetShelf, setTargetShelf] = useState('');
  const [editForm, setEditForm] = useState<EditFormState | null>(null);

  const fetchProductAndTransactions = useCallback(async () => {
    if (!qrId) return;
    try {
      setLoading(true);
      const { data: productData, error: productError } = await supabase
        .from('products')
        .select('*')
        .eq('qr_id', qrId)
        .single();

      if (productError) {
        if (productError.code === 'PGRST116') {
          setProduct(null);
          setTransactions([]);
          return;
        }
        throw productError;
      }

      setProduct(productData);

      const { data: txData, error: txError } = await supabase
        .from('inventory_transactions')
        .select('*')
        .eq('product_id', productData.id)
        .order('created_at', { ascending: false });

      if (txError) throw txError;
      setTransactions(txData || []);
    } catch (error) {
      toast.error(formatSupabaseError(error, 'Failed to load product details'));
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [qrId]);

  useEffect(() => {
    if (qrId) {
      fetchProductAndTransactions();
    }
  }, [qrId, fetchProductAndTransactions]);

  useEffect(() => {
    if (!isSupabaseConfigured || !product?.id) return;

    const channel = supabase
      .channel(`product-detail-${product.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'products',
          filter: `id=eq.${product.id}`,
        },
        () => {
          fetchProductAndTransactions();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'inventory_transactions',
          filter: `product_id=eq.${product.id}`,
        },
        () => {
          fetchProductAndTransactions();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [product?.id, fetchProductAndTransactions]);

  const openEditModal = () => {
    if (!product) return;
    setEditForm({
      product_name: product.product_name,
      sku: product.sku || '',
      category: product.category || '',
      brand: product.brand || '',
      description: product.description || '',
      unit: product.unit || 'pcs',
      supplier: product.supplier || '',
      batch_number: product.batch_number || '',
      unit_price: product.unit_price ?? 0,
      manufacturing_date: product.manufacturing_date || '',
      expiry_date: product.expiry_date || '',
      shelf_no: product.shelf_no || '',
      warehouse: product.warehouse || '',
      minimum_stock: product.minimum_stock,
    });
    setActiveModal('EDIT');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !editForm) return;

    try {
      setSubmitting(true);
      const nextStatus = computeProductStatus(
        product.quantity,
        editForm.minimum_stock,
        editForm.expiry_date || null
      );

      const { error } = await supabase
        .from('products')
        .update({
          product_name: editForm.product_name.trim(),
          sku: nullableText(editForm.sku),
          category: nullableText(editForm.category),
          brand: nullableText(editForm.brand),
          description: nullableText(editForm.description),
          unit: nullableText(editForm.unit) || 'pcs',
          supplier: nullableText(editForm.supplier),
          batch_number: nullableText(editForm.batch_number),
          unit_price: editForm.unit_price,
          manufacturing_date: editForm.manufacturing_date || null,
          expiry_date: editForm.expiry_date || null,
          shelf_no: nullableText(editForm.shelf_no),
          warehouse: nullableText(editForm.warehouse),
          minimum_stock: editForm.minimum_stock,
          status: nextStatus,
        })
        .eq('id', product.id);

      if (error) throw error;

      toast.success('Product updated');
      setActiveModal(null);
      setEditForm(null);
      fetchProductAndTransactions();
    } catch (error) {
      toast.error(formatSupabaseError(error, 'Failed to update product'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransaction = async (type: 'SALE' | 'STOCK_IN' | 'SHIFT') => {
    if (!product) return;

    try {
      setSubmitting(true);

      if (type === 'SALE') {
        // User requested: "sail the product must be deleted"
        const { error: deleteError } = await supabase
          .from('products')
          .delete()
          .eq('id', product.id);

        if (deleteError) throw deleteError;

        toast.success('Product sold and deleted successfully!');
        setActiveModal(null);
        navigate('/');
        return;
      }

      let newStock = product.quantity;
      if (type === 'STOCK_IN') {
        if (actionQuantity <= 0) {
          throw new Error('Stock-in quantity must be greater than 0');
        }
        newStock = product.quantity + actionQuantity;
      }

      const nextShelf = type === 'SHIFT' ? targetShelf.trim() : product.shelf_no;
      const nextStatus = computeProductStatus(
        newStock,
        product.minimum_stock,
        product.expiry_date
      );

      const { error: updateError } = await supabase
        .from('products')
        .update({
          quantity: newStock,
          shelf_no: nextShelf,
          status: nextStatus,
        })
        .eq('id', product.id);

      if (updateError) throw updateError;

      const { error: txError } = await supabase.from('inventory_transactions').insert([
        {
          product_id: product.id,
          transaction_type: type,
          quantity: type === 'SHIFT' ? product.quantity : actionQuantity,
          previous_stock: product.quantity,
          new_stock: newStock,
          from_shelf: product.shelf_no,
          to_shelf: nextShelf,
          reference: nullableText(actionReference),
          notes: nullableText(actionNotes),
          employee_id: user?.id ?? null,
        },
      ]);

      if (txError) throw txError;

      toast.success(`${type.replace('_', ' ')} recorded successfully!`);
      setActiveModal(null);
      resetModalState();
      fetchProductAndTransactions();
    } catch (error) {
      toast.error(formatSupabaseError(error, `Failed to process ${type}`));
    } finally {
      setSubmitting(false);
    }
  };

  const resetModalState = () => {
    setActionQuantity(1);
    setActionReference('');
    setActionNotes('');
    setTargetShelf('');
  };

  if (loading) return <div>Loading product information...</div>;
  if (!product) {
    return (
      <div className="card text-center">
        <h2 className="text-danger">Product Not Found</h2>
        <p>The requested QR code does not exist in the system.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-title">
        <h1>Product Details: {product.product_name}</h1>
        <div className="flex gap-2">
          <div className={`badge badge-${product.status.toLowerCase()}`}>
            {product.status}
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-secondary">Overview</h2>
          <div className="flex gap-2">
            <button className="btn btn-secondary" onClick={openEditModal}>
              <Edit2 size={16} /> Edit
            </button>
            <button className="btn btn-primary" onClick={() => setActiveModal('SALE')}>
              <LogOut size={16} /> Sale
            </button>
            <button
              className="btn btn-primary"
              onClick={() => setActiveModal('STOCK_IN')}
            >
              <LogIn size={16} /> Stock In
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => setActiveModal('SHIFT')}
            >
              <Move size={16} /> Shift
            </button>
          </div>
        </div>

        <div className="stat-grid" style={{ marginBottom: '1.5rem' }}>
          <div className="stat-card">
            <div className="stat-content">
              <h3>Current Stock</h3>
              <p>
                {product.quantity} {product.unit}
              </p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-content">
              <h3>Shelf / Location</h3>
              <p>{product.shelf_no || 'Unassigned'}</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-content">
              <h3>Batch Number</h3>
              <p>{product.batch_number || 'N/A'}</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-content">
              <h3>Expiry Date</h3>
              <p>
                {product.expiry_date
                  ? format(new Date(product.expiry_date), 'PPP')
                  : 'N/A'}
              </p>
            </div>
          </div>
        </div>

        <div className="form-row">
          <div>
            <p className="text-secondary mb-2">
              <strong>QR ID:</strong> {product.qr_id}
            </p>
            <p className="text-secondary mb-2">
              <strong>SKU:</strong> {product.sku || 'N/A'}
            </p>
            <p className="text-secondary mb-2">
              <strong>Category:</strong> {product.category || 'N/A'}
            </p>
            <p className="text-secondary mb-2">
              <strong>Brand:</strong> {product.brand || 'N/A'}
            </p>
          </div>
          <div>
            <p className="text-secondary mb-2">
              <strong>Unit Price:</strong> ${product.unit_price || '0.00'}
            </p>
            <p className="text-secondary mb-2">
              <strong>Warehouse:</strong> {product.warehouse || 'N/A'}
            </p>
            <p className="text-secondary mb-2">
              <strong>Supplier:</strong> {product.supplier || 'N/A'}
            </p>
            <p className="text-secondary mb-2">
              <strong>Min Stock Level:</strong> {product.minimum_stock}
            </p>
          </div>
        </div>
        {product.description && (
          <div className="mt-4">
            <p className="text-secondary">
              <strong>Description:</strong> {product.description}
            </p>
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="text-secondary mb-4 flex items-center gap-2">
          <History size={20} /> Transaction History
        </h2>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Quantity</th>
                <th>From &rarr; To Shelf</th>
                <th>Stock After</th>
                <th>Reference/Notes</th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center">
                    No transactions found.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td>{format(new Date(tx.created_at), 'MMM d, yyyy HH:mm')}</td>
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
                    <td>
                      {tx.from_shelf || '-'} &rarr; {tx.to_shelf || '-'}
                    </td>
                    <td>{tx.new_stock}</td>
                    <td>
                      {tx.reference} {tx.notes && `(${tx.notes})`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ACTION MODALS */}
      {activeModal && activeModal !== 'EDIT' && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>
                {activeModal === 'SALE'
                  ? 'Record Sale'
                  : activeModal === 'STOCK_IN'
                    ? 'Add Stock'
                    : 'Shift Location'}
              </h2>
              <button
                onClick={() => {
                  setActiveModal(null);
                  resetModalState();
                }}
                className="text-secondary text-xl"
              >
                &times;
              </button>
            </div>

            {activeModal === 'STOCK_IN' && (
              <div className="form-group">
                <label className="form-label">Quantity</label>
                <input
                  type="number"
                  min="1"
                  className="form-control"
                  value={actionQuantity}
                  onChange={(e) => setActionQuantity(Number(e.target.value))}
                />
              </div>
            )}

            {activeModal === 'SALE' && (
              <p className="mb-4 text-danger">
                Warning: Recording a sale will permanently delete this product and its
                history from the database.
              </p>
            )}

            {activeModal === 'SHIFT' && (
              <>
                <div className="form-group">
                  <label className="form-label">Current Shelf</label>
                  <input
                    type="text"
                    className="form-control"
                    value={product.shelf_no || ''}
                    disabled
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Destination Shelf *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={targetShelf}
                    onChange={(e) => setTargetShelf(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            <div className="form-group mt-2">
              <label className="form-label">Reference / Customer</label>
              <input
                type="text"
                className="form-control"
                value={actionReference}
                onChange={(e) => setActionReference(e.target.value)}
              />
            </div>
            <div className="form-group mt-2">
              <label className="form-label">Notes / Reason</label>
              <textarea
                className="form-control"
                rows={2}
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
              ></textarea>
            </div>

            <div className="flex gap-2 justify-between mt-4">
              <button
                className="btn btn-secondary w-full"
                onClick={() => {
                  setActiveModal(null);
                  resetModalState();
                }}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary w-full"
                onClick={() => handleTransaction(activeModal)}
                disabled={submitting || (activeModal === 'SHIFT' && !targetShelf.trim())}
              >
                {submitting ? 'Saving...' : `Confirm ${activeModal}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {activeModal === 'EDIT' && editForm && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '760px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h2>Edit Product</h2>
              <button
                onClick={() => {
                  setActiveModal(null);
                  setEditForm(null);
                }}
                className="text-secondary text-xl"
              >
                &times;
              </button>
            </div>
            <p className="mb-4 text-secondary">
              Update product details below. Stock quantity changes should be made via Stock
              In or Sale to preserve transaction history.
            </p>
            <form onSubmit={handleSaveEdit}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Product Name *</label>
                  <input
                    required
                    type="text"
                    className="form-control"
                    value={editForm.product_name}
                    onChange={(e) =>
                      setEditForm({ ...editForm, product_name: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">SKU / Code</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.sku}
                    onChange={(e) => setEditForm({ ...editForm, sku: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.category}
                    onChange={(e) =>
                      setEditForm({ ...editForm, category: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Brand</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.brand}
                    onChange={(e) => setEditForm({ ...editForm, brand: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row mt-2">
                <div className="form-group">
                  <label className="form-label">Batch / Lot Number</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.batch_number}
                    onChange={(e) =>
                      setEditForm({ ...editForm, batch_number: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit Price</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-control"
                    value={editForm.unit_price}
                    onChange={(e) =>
                      setEditForm({ ...editForm, unit_price: Number(e.target.value) })
                    }
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit of Measure</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.unit}
                    onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Minimum Stock Level</label>
                  <input
                    type="number"
                    min="0"
                    className="form-control"
                    value={editForm.minimum_stock}
                    onChange={(e) =>
                      setEditForm({ ...editForm, minimum_stock: Number(e.target.value) })
                    }
                  />
                </div>
              </div>

              <div className="form-row mt-2">
                <div className="form-group">
                  <label className="form-label">Manufacturing Date</label>
                  <input
                    type="date"
                    className="form-control"
                    value={editForm.manufacturing_date}
                    onChange={(e) =>
                      setEditForm({ ...editForm, manufacturing_date: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Expiry Date</label>
                  <input
                    type="date"
                    className="form-control"
                    value={editForm.expiry_date}
                    onChange={(e) =>
                      setEditForm({ ...editForm, expiry_date: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Shelf Number</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.shelf_no}
                    onChange={(e) =>
                      setEditForm({ ...editForm, shelf_no: e.target.value })
                    }
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Warehouse</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.warehouse}
                    onChange={(e) =>
                      setEditForm({ ...editForm, warehouse: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="form-group mt-2">
                <label className="form-label">Supplier</label>
                <input
                  type="text"
                  className="form-control"
                  value={editForm.supplier}
                  onChange={(e) => setEditForm({ ...editForm, supplier: e.target.value })}
                />
              </div>

              <div className="form-group mt-2">
                <label className="form-label">Description</label>
                <textarea
                  className="form-control"
                  rows={2}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm({ ...editForm, description: e.target.value })
                  }
                ></textarea>
              </div>

              <div className="flex gap-2 justify-between mt-4">
                <button
                  type="button"
                  className="btn btn-secondary w-full"
                  onClick={() => {
                    setActiveModal(null);
                    setEditForm(null);
                  }}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
