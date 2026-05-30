const loadLegacyMainApp = () => import('./MainApp').then((module) => ({ default: module.MainApp }));

export const preloadWorkspaceMainApp = (): void => {
  void loadLegacyMainApp();
};

export { loadLegacyMainApp };
