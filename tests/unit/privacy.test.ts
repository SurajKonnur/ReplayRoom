// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { isSensitiveElement, PRIVACY_OPTIONS } from '../../src/recording/privacy';

describe('recording privacy filters', () => {
  it('masks inputs and recognizes high-risk and explicitly private fields', () => {
    document.body.innerHTML = '<input type="password"><input autocomplete="cc-number"><div data-private><span>hidden</span></div><textarea></textarea>';
    expect(PRIVACY_OPTIONS.maskAllInputs).toBe(true);
    expect(isSensitiveElement(document.querySelector('input[type=password]')!)).toBe(true);
    expect(isSensitiveElement(document.querySelector('input[autocomplete]')!)).toBe(true);
    expect(isSensitiveElement(document.querySelector('[data-private] span')!)).toBe(true);
    expect(isSensitiveElement(document.querySelector('textarea')!)).toBe(true);
  });
});
