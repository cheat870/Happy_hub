import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from './ui';

export function isOwnerSocheat(user?: { email?: string; username?: string } | null): boolean {
  if (!user) return false;
  const email = (user.email || '').toLowerCase().trim();
  const username = (user.username || '').toLowerCase().trim();
  return email === 'sopheapsocheat4@gmail.com' || username === 'sopheapsocheat4';
}

export function ProtectedRoute({
  children,
  adminOnly = false,
  dashboardOnly = false,
}: {
  children: ReactNode;
  adminOnly?: boolean;
  dashboardOnly?: boolean;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner className="min-h-[50vh]" />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;

  // Restrict dashboard strictly to sopheapsocheat4@gmail.com
  const isDashboardRoute = location.pathname.startsWith('/dashboard') || dashboardOnly;
  if (isDashboardRoute && !isOwnerSocheat(user)) {
    return <Navigate to="/" replace />;
  }

  if (adminOnly && user.role !== 'ADMIN') return <Navigate to="/" replace />;
  return <>{children}</>;
}
