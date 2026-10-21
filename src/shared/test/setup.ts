import { afterEach } from 'vitest';

// Runs before every test file. A component test renders into a document: it is taken down after
// each test, so the next one starts from an empty page. Only in a real DOM (jsdom): a logic test
// may fake a bare `document` for a library that reads one (see chart-library-guard.spec.ts).
afterEach(async () => {
  if (typeof HTMLElement === 'undefined') return;
  const { cleanup } = await import('@testing-library/react');
  cleanup();
});
