import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  setStudioQueueModeEnabled,
  clearStudioQueueState,
  deleteStudioQueueItem,
  reorderStudioQueueItems,
} from '../src/app/workspace/studioQueueLogic';
import type { StudioQueueState } from '../../types';

describe('studioQueueLogic', () => {
  describe('setStudioQueueModeEnabled', () => {
    it('should enable queue mode with new state when prev is null', () => {
      const mockUpdateFn = vi.fn();
      setStudioQueueModeEnabled(true, 'hash123', mockUpdateFn);
      const updater = mockUpdateFn.mock.calls[0][0];
      expect(typeof updater).toBe('function');
      const result = updater(null);
      expect(result).toEqual({
        items: [],
        activeItemId: undefined,
        masterOrder: '',
        masterStatus: 'idle',
        queueModeEnabled: true,
        sourceHash: 'hash123',
      });
    });

    it('should enable queue mode preserving existing state', () => {
      const mockUpdateFn = vi.fn();
      const existingState: StudioQueueState = {
        items: [{ id: '1', order: 0, label: 'Part 1', status: 'completed', sourceText: 'Test', charCount: 10, settingsSnapshot: {} as any, createdAt: Date.now() }],
        activeItemId: '1',
        masterOrder: '0',
        masterStatus: 'ready',
        queueModeEnabled: false,
        sourceHash: 'oldhash',
      };
      setStudioQueueModeEnabled(true, 'newhash', mockUpdateFn);
      const updater = mockUpdateFn.mock.calls[0][0];
      expect(typeof updater).toBe('function');
      const result = updater(existingState);
      expect(result).toEqual({
        ...existingState,
        queueModeEnabled: true,
      });
    });
  });

  describe('reorderStudioQueueItems', () => {
    it('should reorder items correctly', () => {
      const mockUpdateFn = vi.fn();
      const items = [
        { id: '1', order: 0, label: 'Part 1', status: 'queued' as const, sourceText: 'Test 1', charCount: 10, settingsSnapshot: {} as any, createdAt: Date.now() },
        { id: '2', order: 1, label: 'Part 2', status: 'queued' as const, sourceText: 'Test 2', charCount: 20, settingsSnapshot: {} as any, createdAt: Date.now() },
        { id: '3', order: 2, label: 'Part 3', status: 'queued' as const, sourceText: 'Test 3', charCount: 30, settingsSnapshot: {} as any, createdAt: Date.now() },
      ];
      reorderStudioQueueItems(0, 2, mockUpdateFn);
      const updater = mockUpdateFn.mock.calls[0][0];
      const result = updater({ items, activeItemId: undefined, masterOrder: '', masterStatus: 'idle' as const, queueModeEnabled: false, sourceHash: '' });
      expect(result.items[0].id).toBe('2');
      expect(result.items[1].id).toBe('3');
      expect(result.items[2].id).toBe('1');
    });
  });

  describe('deleteStudioQueueItem', () => {
    it('should filter out deleted item', async () => {
      const items = [
        { id: '1', order: 0, label: 'Part 1', status: 'completed' as const, sourceText: 'Test 1', charCount: 10, settingsSnapshot: {} as any, createdAt: Date.now(), audioCacheKey: 'cache1' },
        { id: '2', order: 1, label: 'Part 2', status: 'queued' as const, sourceText: 'Test 2', charCount: 20, settingsSnapshot: {} as any, createdAt: Date.now() },
      ];
      const mockReplaceFn = vi.fn();
      const mockUpdateFn = vi.fn();
      const mockScheduleFn = vi.fn();
      const mockStateRef = { current: { items, activeItemId: undefined, masterOrder: '', masterStatus: 'idle' as const, queueModeEnabled: false, sourceHash: '' } };
      await deleteStudioQueueItem('1', mockStateRef as any, mockReplaceFn, mockUpdateFn, mockScheduleFn);
      expect(mockReplaceFn).toHaveBeenCalledWith('1', null);
    });
  });
});
