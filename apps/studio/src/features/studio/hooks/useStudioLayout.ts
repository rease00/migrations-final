import { useCallback } from 'react';
import { useStudioStore } from '@/features/studio/stores/useStudioStore';

export function useStudioLayout() {
  const { setStudioMobilePanels, setStudioDirectorModeState } = useStudioStore();

  const toggleStudioMobilePanel = useCallback((panel: string) => {
    setStudioMobilePanels((prev: any) => ({ ...prev, [panel]: !prev[panel] }));
  }, [setStudioMobilePanels]);

  const toggleStudioDirectorOption = useCallback((option: string) => {
    setStudioDirectorModeState((prev: any) => ({ ...prev, [option]: !prev[option] }));
  }, [setStudioDirectorModeState]);

  return { toggleStudioMobilePanel, toggleStudioDirectorOption };
}
