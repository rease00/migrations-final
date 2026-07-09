import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { TokenPackKey } from '@services/accountService';

export interface BillingState {
  couponCode: string;
  isRedeemingCoupon: boolean;
  isBuyingTokenPack: boolean;
  selectedTokenPack: TokenPackKey;
  isRefreshingHistory: boolean;
  isClearingHistory: boolean;

  setCouponCode: (code: string | ((prev: string) => string)) => void;
  setIsRedeemingCoupon: (isRedeeming: boolean | ((prev: boolean) => boolean)) => void;
  setIsBuyingTokenPack: (isBuying: boolean | ((prev: boolean) => boolean)) => void;
  setSelectedTokenPack: (pack: TokenPackKey | ((prev: TokenPackKey) => TokenPackKey)) => void;
  setIsRefreshingHistory: (isRefreshing: boolean | ((prev: boolean) => boolean)) => void;
  setIsClearingHistory: (isClearing: boolean | ((prev: boolean) => boolean)) => void;
}

export const useBillingStore = create<BillingState>()(
  devtools(
    (set) => ({
  couponCode: '',
  isRedeemingCoupon: false,
  isBuyingTokenPack: false,
  selectedTokenPack: 'pack2' as TokenPackKey,
  isRefreshingHistory: false,
  isClearingHistory: false,

  setCouponCode: (code) => set((state) => ({ couponCode: typeof code === 'function' ? code(state.couponCode) : code })),
  setIsRedeemingCoupon: (isRedeeming) => set((state) => ({ isRedeemingCoupon: typeof isRedeeming === 'function' ? isRedeeming(state.isRedeemingCoupon) : isRedeeming })),
  setIsBuyingTokenPack: (isBuying) => set((state) => ({ isBuyingTokenPack: typeof isBuying === 'function' ? isBuying(state.isBuyingTokenPack) : isBuying })),
  setSelectedTokenPack: (pack) => set((state) => ({ selectedTokenPack: typeof pack === 'function' ? pack(state.selectedTokenPack) : pack })),
  setIsRefreshingHistory: (isRefreshing) => set((state) => ({ isRefreshingHistory: typeof isRefreshing === 'function' ? isRefreshing(state.isRefreshingHistory) : isRefreshing })),
  setIsClearingHistory: (isClearing) => set((state) => ({ isClearingHistory: typeof isClearing === 'function' ? isClearing(state.isClearingHistory) : isClearing })),
    }),
    { name: 'BillingStore' },
  ),
);
