import { expect, type Page } from '@playwright/test';

export const trackRouteHealth = (page: Page) => {
  const consoleIssues: string[] = [];
  const pageErrors: string[] = [];
  
  const isKnownConsoleNoise = (message: string): boolean => {
    const lowered = message.toLowerCase();
    if (
      lowered.includes('@firebase/firestore') &&
      lowered.includes('could not reach cloud firestore backend') &&
      lowered.includes('offline mode')
    ) {
      return true;
    }
    return (
      lowered.includes('failed to load resource') &&
      (
        lowered.includes('err_connection_refused')
        || lowered.includes('status of 502')
        || lowered.includes('status of 401')
        || lowered.includes('status of 403')
        || lowered.includes('status of 404')
      )
    );
  };

  page.on('console', (message) => {
    const text = message.text().trim();
    if (!text) return;
    const lowered = text.toLowerCase();
    if (isKnownConsoleNoise(text)) return;
    if (
      message.type() === 'error' ||
      lowered.includes('hydration failed') ||
      lowered.includes('text content does not match server-rendered html')
    ) {
      consoleIssues.push(`[console:${message.type()}] ${text}`);
    }
  });

  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });

  return () => {
    const problems = [
      ...consoleIssues.map((message) => `- ${message}`),
      ...pageErrors.map((message) => `- [pageerror] ${message}`),
    ];
    expect(problems, problems.join('\n')).toEqual([]);
  };
};
