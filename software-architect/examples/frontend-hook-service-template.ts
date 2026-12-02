/**
 * Architectural Template: Frontend Functional Service, Custom Hook & Thin Page
 *
 * Characteristics:
 * 1. Functional Service: Pure functions, typed DTOs, no classes.
 * 2. Custom Hook: Encapsulates async state, loading flags, error handling, debouncing.
 * 3. Thin Page: Pure declarative layout and rendering, zero direct HTTP calls.
 */

// ---------------------------------------------------------------------------
// 1. Functional Service Layer (src/services/orderService.ts)
// ---------------------------------------------------------------------------
import { apiClient } from '../api/client';

export interface OrderDTO {
  id: string;
  customerId: string;
  totalAmount: number;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED';
  version: number;
}

export interface ConfirmOrderRequest {
  version: number;
  currentDate: string; // ISO-8601
}

export async function getOrderById(orderId: string): Promise<OrderDTO> {
  return apiClient.get<OrderDTO>(`/orders/${orderId}`);
}

export async function confirmOrder(orderId: string, payload: ConfirmOrderRequest): Promise<OrderDTO> {
  return apiClient.patch<OrderDTO>(`/orders/${orderId}/confirm`, payload);
}

// ---------------------------------------------------------------------------
// 2. Custom Hook (src/hooks/useOrderDetail.ts)
// ---------------------------------------------------------------------------
import { useState, useEffect, useCallback } from 'react';
import { ApiError } from '../utils/apiError';

export function useOrderDetail(orderId: string) {
  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionInProgress, setActionInProgress] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getOrderById(orderId);
      setOrder(data);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Failed to load order';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleConfirm = async () => {
    if (!order) return;
    try {
      setActionInProgress(true);
      setError(null);
      const updated = await confirmOrder(order.id, {
        version: order.version,
        currentDate: new Date().toISOString().split('T')[0],
      });
      setOrder(updated);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 409) {
        setError('This order was modified in another tab. Please refresh and try again.');
      } else {
        setError(err instanceof ApiError ? err.message : 'Error confirming order');
      }
    } finally {
      setActionInProgress(false);
    }
  };

  return {
    order,
    loading,
    actionInProgress,
    error,
    refresh: loadOrder,
    confirm: handleConfirm,
  };
}

// ---------------------------------------------------------------------------
// 3. Thin Page Component (src/pages/OrderDetailPage.tsx)
// ---------------------------------------------------------------------------
import React from 'react';
import { useParams } from 'react-router-dom';
import { AppButton } from '../components/ui/AppButton';
import { AppCard } from '../components/ui/AppCard';
import { InlineAlert } from '../components/ui/InlineAlert';

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { order, loading, actionInProgress, error, confirm, refresh } = useOrderDetail(id!);

  if (loading) return <div>Loading order details...</div>;
  if (!order) return <div>Order not found.</div>;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-4">
      {error && <InlineAlert variant="error" message={error} onClose={refresh} />}

      <AppCard title={`Order #${order.id}`}>
        <p>Status: <span className="font-semibold">{order.status}</span></p>
        <p>Total: ${(order.totalAmount / 100).toFixed(2)}</p>

        {order.status === 'PENDING' && (
          <div className="mt-4 flex gap-2">
            <AppButton
              variant="primary"
              disabled={actionInProgress}
              onClick={confirm}
            >
              {actionInProgress ? 'Confirming...' : 'Confirm Order'}
            </AppButton>
          </div>
        )}
      </AppCard>
    </div>
  );
}

