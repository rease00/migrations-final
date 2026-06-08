import React, { createContext, useContext, useMemo, useState, useCallback, useEffect } from 'react';
import type { AdminPermission, AdminRoleAssignment, AdminRoleCatalogPayload } from '@/services/adminService';
import { hasActiveAdminActor } from '@/shared/auth/adminAccess';
import { getErrorMessage, isRbacGuardError } from '@/components/adminPanelHelpers';
import { fetchAdminRbacRoles, fetchAdminRbacUsers } from '@/services/adminService';

const ALL_PERMISSIONS: AdminPermission[] = [
  'users.read', 'users.write', 'coupons.read', 'coupons.write',
  'billing.read', 'billing.write', 'ops.read', 'ops.mutate',
  'guardian.read', 'guardian.mutate', 'analytics.read', 'audit.read',
  'alerts.read', 'alerts.write', 'scheduler.read', 'scheduler.write',
  'rbac.read', 'rbac.write', 'support.read', 'support.reply',
  'support.ai.review', 'support.ai.config',
];

interface AdminPermissionContextValue {
  // Permission check
  can: (permission: AdminPermission) => boolean;
  
  // Individual permission booleans (computed)
  canUsersRead: boolean;
  canUsersWrite: boolean;
  canCouponsRead: boolean;
  canCouponsWrite: boolean;
  canBillingRead: boolean;
  canBillingWrite: boolean;
  canRbacRead: boolean;
  canRbacWrite: boolean;
  canOpsRead: boolean;
  canOpsMutate: boolean;
  canGuardianRead: boolean;
  canGuardianMutate: boolean;
  canAlertsRead: boolean;
  canAlertsWrite: boolean;
  canSchedulerRead: boolean;
  canSchedulerWrite: boolean;
  canAuditRead: boolean;
  canAnalyticsRead: boolean;
  canSupportRead: boolean;
  canSupportReply: boolean;
  canSupportAiReview: boolean;
  canSupportAiConfig: boolean;
  canUseAdminUnlock: boolean;

  // Actor state
  currentActorAssignment: AdminRoleAssignment | null;
  currentPermissions: Set<AdminPermission>;
  currentActorUid: string;
  activeSuperAdminCount: number;
  
  // RBAC data
  rbacCatalog: AdminRoleCatalogPayload | null;
  rbacAssignments: AdminRoleAssignment[];
  
  // RBAC helpers
  isProtectedRbacAssignment: (assignment: AdminRoleAssignment) => boolean;
  markProtectedRbacAssignment: (uid: string, error: unknown) => void;
  reloadRbac: (query?: string) => Promise<void>;

  // Utility
  withSaving: <T>(key: string, action: () => Promise<T>, fallback?: string) => Promise<T>;
  isSaving: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

const AdminPermissionContext = createContext<AdminPermissionContextValue | null>(null);

export const useAdminPermissions = (): AdminPermissionContextValue => {
  const ctx = useContext(AdminPermissionContext);
  if (!ctx) throw new Error('useAdminPermissions must be used within AdminPermissionProvider');
  return ctx;
};

interface AdminPermissionProviderProps {
  children: React.ReactNode;
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
  user: any;
}

export const AdminPermissionProvider: React.FC<AdminPermissionProviderProps> = ({
  children,
  adminApiBaseUrl,
  onToast,
  user,
}) => {
  const [isSaving, setIsSaving] = useState('');
  const [rbacCatalog, setRbacCatalog] = useState<AdminRoleCatalogPayload | null>(null);
  const [rbacAssignments, setRbacAssignments] = useState<AdminRoleAssignment[]>([]);
  const [protectedRbacRows, setProtectedRbacRows] = useState<Record<string, string>>({});

  useEffect(() => {
    setProtectedRbacRows({});
  }, [user?.uid]);

  const reloadRbac = useCallback(async (query?: string) => {
    try {
      const [catalog, usersPayload] = await Promise.all([
        fetchAdminRbacRoles(adminApiBaseUrl),
        fetchAdminRbacUsers(adminApiBaseUrl, { limit: 200, ...(query?.trim() ? { q: query.trim() } : {}) }),
      ]);
      setRbacCatalog(catalog);
      setRbacAssignments(usersPayload || []);
    } catch (error: unknown) {
      // Silently handle — caller can notify
    }
  }, [adminApiBaseUrl]);

  const withSaving = useCallback(async <T,>(key: string, action: () => Promise<T>, fallback = 'Admin action failed.'): Promise<T> => {
    setIsSaving(key);
    try {
      return await action();
    } catch (error: unknown) {
      onToast(getErrorMessage(error, fallback), 'error');
      throw error;
    } finally {
      setIsSaving('');
    }
  }, [onToast]);

  const currentActorAssignment = useMemo(() => {
    const uid = String(user?.uid || '').trim();
    if (!uid) return null;
    const serverAssignment = rbacAssignments.find((item) => String(item.uid || '').trim() === uid) || null;
    if (serverAssignment) return serverAssignment;
    const adminActor = user?.adminActor;
    if (adminActor && hasActiveAdminActor(adminActor)) {
      return {
        uid: String(adminActor.uid || uid).trim() || uid,
        userId: adminActor.userId,
        role: String(adminActor.role || 'super_admin'),
        status: String(adminActor.status || 'active'),
        allowOverrides: [],
        denyOverrides: [],
      } as AdminRoleAssignment;
    }
    return null;
  }, [rbacAssignments, user?.adminActor, user?.uid]);

  const currentPermissions = useMemo(() => {
    const role = String(currentActorAssignment?.role || 'read_only_ops');
    const next = new Set<AdminPermission>();
    if (!currentActorAssignment) return next;
    const matrix = rbacCatalog?.matrix || {};
    const rolePerms = matrix[role];
    if (Array.isArray(rolePerms)) {
      for (const permission of rolePerms) next.add(permission as AdminPermission);
    } else if (role === 'super_admin') {
      for (const permission of rbacCatalog?.permissions || ALL_PERMISSIONS) {
        next.add(permission as AdminPermission);
      }
    }
    for (const permission of currentActorAssignment?.allowOverrides || []) next.add(permission as AdminPermission);
    for (const permission of currentActorAssignment?.denyOverrides || []) next.delete(permission as AdminPermission);
    if (String(currentActorAssignment?.status || '').toLowerCase() === 'disabled') {
      next.clear();
    }
    const serverActor = user?.adminActor;
    if (serverActor && hasActiveAdminActor(serverActor)) {
      for (const permission of serverActor.permissions || []) {
        if (ALL_PERMISSIONS.includes(permission as AdminPermission)) {
          next.add(permission as AdminPermission);
        }
      }
    }
    return next;
  }, [currentActorAssignment, rbacCatalog, user?.adminActor]);

  const can = useCallback((permission: AdminPermission): boolean => {
    const actorRole = String(currentActorAssignment?.role || 'read_only_ops');
    const actorResolved = Boolean(currentActorAssignment);
    const actorStatus = String(currentActorAssignment?.status || '').trim().toLowerCase();
    if (actorStatus === 'disabled') return false;
    if (!actorResolved) return currentPermissions.has(permission);
    if (actorRole === 'super_admin') return true;
    return currentPermissions.has(permission);
  }, [currentActorAssignment, currentPermissions]);

  const canUsersRead = can('users.read');
  const canUsersWrite = can('users.write');
  const canCouponsRead = can('coupons.read');
  const canCouponsWrite = can('coupons.write');
  const canBillingRead = can('billing.read');
  const canBillingWrite = can('billing.write');
  const canRbacRead = can('rbac.read');
  const canRbacWrite = can('rbac.write');
  const canOpsRead = can('ops.read');
  const canOpsMutate = can('ops.mutate');
  const canGuardianRead = can('guardian.read');
  const canGuardianMutate = can('guardian.mutate');
  const canAlertsRead = can('alerts.read');
  const canAlertsWrite = can('alerts.write');
  const canSchedulerRead = can('scheduler.read');
  const canSchedulerWrite = can('scheduler.write');
  const canAuditRead = can('audit.read');
  const canAnalyticsRead = can('analytics.read');
  const canSupportRead = can('support.read');
  const canSupportReply = can('support.reply');
  const canSupportAiReview = can('support.ai.review');
  const canSupportAiConfig = can('support.ai.config');
  const canUseAdminUnlock = canUsersWrite || canCouponsWrite || canBillingWrite || canRbacWrite || canOpsMutate || canGuardianMutate || canAlertsWrite || canSchedulerWrite || canSupportReply || canSupportAiConfig;

  const currentActorUid = String(currentActorAssignment?.uid || user?.uid || '').trim();

  const activeSuperAdminCount = useMemo(
    () => rbacAssignments.filter(
      (a) => String(a.role || '').trim().toLowerCase() === 'super_admin' && String(a.status || '').trim().toLowerCase() === 'active'
    ).length,
    [rbacAssignments]
  );

  const isProtectedRbacAssignment = useCallback((assignment: AdminRoleAssignment): boolean => {
    const uid = String(assignment.uid || '').trim();
    if (!uid) return false;
    if (protectedRbacRows[uid]) return true;
    const role = String(assignment.role || '').trim().toLowerCase();
    const status = String(assignment.status || '').trim().toLowerCase();
    if (role === 'super_admin') return true;
    if (uid === currentActorUid && String(currentActorAssignment?.role || '').trim().toLowerCase() === 'super_admin') return true;
    if (role === 'super_admin' && status === 'active' && activeSuperAdminCount <= 1) return true;
    return false;
  }, [protectedRbacRows, currentActorUid, currentActorAssignment, activeSuperAdminCount]);

  const markProtectedRbacAssignment = useCallback((uid: string, error: unknown): void => {
    if (!isRbacGuardError(error)) return;
    const safeUid = String(uid || '').trim();
    if (!safeUid) return;
    const reason = getErrorMessage(error, 'This RBAC row is protected by server policy.');
    setProtectedRbacRows((prev) => (prev[safeUid] === reason ? prev : { ...prev, [safeUid]: reason }));
  }, []);

  const value = useMemo(() => ({
    can,
    canUsersRead,
    canUsersWrite,
    canCouponsRead,
    canCouponsWrite,
    canBillingRead,
    canBillingWrite,
    canRbacRead,
    canRbacWrite,
    canOpsRead,
    canOpsMutate,
    canGuardianRead,
    canGuardianMutate,
    canAlertsRead,
    canAlertsWrite,
    canSchedulerRead,
    canSchedulerWrite,
    canAuditRead,
    canAnalyticsRead,
    canSupportRead,
    canSupportReply,
    canSupportAiReview,
    canSupportAiConfig,
    canUseAdminUnlock,
    currentActorAssignment,
    currentPermissions,
    currentActorUid,
    activeSuperAdminCount,
    rbacCatalog,
    rbacAssignments,
    isProtectedRbacAssignment,
    markProtectedRbacAssignment,
    reloadRbac,
    withSaving,
    isSaving,
    onToast,
  }), [
    can, canUsersRead, canUsersWrite, canCouponsRead, canCouponsWrite,
    canBillingRead, canBillingWrite, canRbacRead, canRbacWrite,
    canOpsRead, canOpsMutate, canGuardianRead, canGuardianMutate,
    canAlertsRead, canAlertsWrite, canSchedulerRead, canSchedulerWrite,
    canAuditRead, canAnalyticsRead, canSupportRead, canSupportReply,
    canSupportAiReview, canSupportAiConfig, canUseAdminUnlock,
    currentActorAssignment, currentPermissions, currentActorUid,
    activeSuperAdminCount, rbacCatalog, rbacAssignments,
    isProtectedRbacAssignment, markProtectedRbacAssignment,
    reloadRbac, withSaving, isSaving, onToast,
  ]);

  return (
    <AdminPermissionContext.Provider value={value}>
      {children}
    </AdminPermissionContext.Provider>
  );
};
