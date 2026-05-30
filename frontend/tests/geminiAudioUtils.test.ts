import { describe, it, expect } from 'vitest';
import { cleanErrorMessage, extractJSON } from '../services/gemini/geminiAudioUtils';

describe('geminiAudioUtils', () => {
  describe('cleanErrorMessage', () => {
    it('should parse JSON error messages', () => {
      const error = new Error('{"error":{"message":"Invalid API key"}}');
      const result = cleanErrorMessage(error);
      expect(result).toBe('Invalid API key');
    });

    it('should handle quota exceeded errors', () => {
      const error = new Error('Quota exceeded');
      const result = cleanErrorMessage(error);
      expect(result).toBe('Usage limit exceeded. Please check your API keys in settings.');
    });

    it('should handle 503 overloaded errors', () => {
      const error = new Error('503 Service overloaded');
      const result = cleanErrorMessage(error);
      expect(result).toBe('AI Service is currently overloaded. Please retry.');
    });

    it('should handle network errors', () => {
      const error = new Error('fetch failed');
      const result = cleanErrorMessage(error);
      expect(result).toBe('Network Error: Could not connect to the AI service or Backend. Check your internet or Colab URL.');
    });

    it('should handle non-error inputs gracefully', () => {
      expect(cleanErrorMessage(null)).toBe('null');
      expect(cleanErrorMessage(undefined)).toBe('undefined');
      expect(cleanErrorMessage(123)).toBe('123');
    });
  });

  describe('extractJSON', () => {
    it('should extract JSON from text with code fences', () => {
      const text = '```json\n{"key":"value"}\n```';
      const result = extractJSON(text);
      expect(result).toEqual({ key: 'value' });
    });

    it('should extract JSON from raw text', () => {
      const text = '{"result":"success"}';
      const result = extractJSON(text);
      expect(result).toEqual({ result: 'success' });
    });

    it('should return null for invalid JSON', () => {
      const text = 'not json at all';
      const result = extractJSON(text);
      expect(result).toBeNull();
    });
  });
});
