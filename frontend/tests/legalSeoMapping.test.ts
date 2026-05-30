import { describe, expect, it } from 'vitest';
import { resolveLegalDocument, isLegalPath } from '../src/features/legal/legalContent';

describe('legal center slug normalization', () => {
  it('resolves slug in a case-insensitive manner', () => {
    // lowercase
    const docTermsLower = resolveLegalDocument('/legal/terms');
    expect(docTermsLower).not.toBeNull();
    expect(docTermsLower?.id).toBe('terms');

    // mixed case
    const docTermsMixed = resolveLegalDocument('/legal/Terms');
    expect(docTermsMixed).not.toBeNull();
    expect(docTermsMixed?.id).toBe('terms');

    // UPPERCASE
    const docTermsUpper = resolveLegalDocument('/LEGAL/TERMS');
    expect(docTermsUpper).not.toBeNull();
    expect(docTermsUpper?.id).toBe('terms');
  });

  it('checks isLegalPath with mixed case paths', () => {
    expect(isLegalPath('/LEGAL')).toBe(true);
    expect(isLegalPath('/legal/Terms')).toBe(true);
    expect(isLegalPath('/LEGAL/acceptable-use/')).toBe(true);
  });
});
