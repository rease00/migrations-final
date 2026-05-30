import { describe, it, expect } from 'vitest';
import {
  getEngineVfRate,
  getEngineRateLabel,
  getEngineCharsPerVfLabel,
  formatCompactRate,
} from '../src/app/workspace/studioRuntimeLogic';
import type { VfUsageStats } from '../../types';

describe('studioRuntimeLogic', () => {
  describe('formatCompactRate', () => {
    it('should format small rates with 2 decimals', () => {
      expect(formatCompactRate(0.5)).toBe('0.5');
    });

    it('should format large rates with 1 decimal', () => {
      expect(formatCompactRate(1.5)).toBe('1.5');
    });

    it('should handle zero and negative values', () => {
      expect(formatCompactRate(0)).toBe('0');
      expect(formatCompactRate(-5)).toBe('0');
    });
  });

  describe('getEngineVfRate', () => {
    it('should extract VF rate for VECTOR engine', () => {
      const stats: VfUsageStats = {
        unit: 'VF',
        rates: { VECTOR: 0.002, PRIME: 0.003 },
        daily: { chars: 0, vfs: 0 },
        monthly: { chars: 0, vfs: 0 },
        lifetime: { chars: 0, vfs: 0 },
      };
      expect(getEngineVfRate('VECTOR', stats)).toBe(0.002);
    });

    it('should return 0 for missing engine rates', () => {
      const stats: VfUsageStats = {
        unit: 'VF',
        rates: {},
        daily: { chars: 0, vfs: 0 },
        monthly: { chars: 0, vfs: 0 },
        lifetime: { chars: 0, vfs: 0 },
      };
      expect(getEngineVfRate('PRIME', stats)).toBe(0);
    });
  });

  describe('getEngineRateLabel', () => {
    it('should show VF rate syncing when rate is 0', () => {
      const stats: VfUsageStats = {
        unit: 'VF',
        rates: { VECTOR: 0, PRIME: 0 },
        daily: { chars: 0, vfs: 0 },
        monthly: { chars: 0, vfs: 0 },
        lifetime: { chars: 0, vfs: 0 },
      };
      expect(getEngineRateLabel('VECTOR', stats)).toBe('VF rate syncing');
    });

    it('should format rate with unit', () => {
      const stats: VfUsageStats = {
        unit: 'VF',
        rates: { VECTOR: 0.002, PRIME: 0.003 },
        daily: { chars: 0, vfs: 0 },
        monthly: { chars: 0, vfs: 0 },
        lifetime: { chars: 0, vfs: 0 },
      };
      expect(getEngineRateLabel('VECTOR', stats)).toMatch(/0\.002 VF \/ char/);
    });
  });
});
