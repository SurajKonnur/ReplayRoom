const SENSITIVE_SELECTOR = [
  'input[type="password"]', 'input[autocomplete*="password" i]', 'input[autocomplete*="cc-" i]',
  'input[autocomplete="email"]', 'input[autocomplete="tel"]', 'textarea', '[data-private]', '[data-sensitive]',
  '.rr-block', '[contenteditable="true"]',
].join(',');
export const PRIVACY_OPTIONS = { maskAllInputs: true, maskInputOptions: { password: true, email: true, tel: true, text: true, number: true, search: true, textarea: true, select: true }, blockSelector: SENSITIVE_SELECTOR };
export function isSensitiveElement(element: Element): boolean {
  return element.matches(SENSITIVE_SELECTOR) || element.closest(SENSITIVE_SELECTOR) !== null;
}
