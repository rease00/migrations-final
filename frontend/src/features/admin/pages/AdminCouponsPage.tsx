import React, { useState, useCallback, useEffect } from 'react';
import { useAdminPermissions } from '../context/AdminPermissionContext';
import { CouponsPanel } from '@/components/admin/CouponsPanel';
import { useAdminCoupons } from '@/features/admin/hooks/useAdminCoupons';

interface AdminCouponsPageProps {
  adminApiBaseUrl: string;
  onToast: (message: string, kind?: 'success' | 'error' | 'info') => void;
}

export const AdminCouponsPage: React.FC<AdminCouponsPageProps> = ({
  adminApiBaseUrl,
  onToast,
}) => {
  const perms = useAdminPermissions();
  const {
    coupons,
    isLoadingCoupons,
    reloadCoupons,
    createAdminCoupon,
    generateAdminCouponCode,
    patchAdminCoupon,
  } = useAdminCoupons({ baseUrl: adminApiBaseUrl });

  const reloadCouponsSafely = useCallback(async () => {
    try {
      await reloadCoupons(200);
    } catch {
      onToast('Failed to load coupons.', 'error');
    }
  }, [reloadCoupons, onToast]);

  useEffect(() => {
    void reloadCouponsSafely();
  }, [reloadCouponsSafely]);

  return (
    <CouponsPanel
      canCouponsRead={perms.canCouponsRead}
      canCouponsWrite={perms.canCouponsWrite}
      coupons={coupons}
      isLoadingCoupons={isLoadingCoupons}
      isSaving={perms.isSaving}
      withSaving={perms.withSaving}
      onToast={onToast}
      createAdminCoupon={createAdminCoupon}
      generateAdminCouponCode={async (opts: any) => { const res = await generateAdminCouponCode(opts); return res.code; }}
      patchAdminCoupon={patchAdminCoupon}
      reloadCouponsSafely={reloadCouponsSafely}
    />
  );
};
