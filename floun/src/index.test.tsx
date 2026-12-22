import { beforeEach, expect, it, vi } from 'vitest';

const calls: string[] = [];
vi.mock('./glassSupport', () => ({ applyGlassSupport: () => calls.push('glass') }));
vi.mock('./App', () => ({ default: () => null }));
vi.mock('@kryv/teal/styles.css', () => ({}));
vi.mock('react-dom/client', () => ({
  default: { createRoot: () => ({ render: () => calls.push('render') }) },
}));

beforeEach(() => {
  calls.length = 0;
  document.body.innerHTML = '<div id="root"></div>';
  vi.resetModules();
});

it('decides about glass before the first render', async () => {
  await import('./index');
  expect(calls).toEqual(['glass', 'render']);
});
