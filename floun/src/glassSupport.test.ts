import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyGlassSupport, hasHardwareRendering, isSoftwareRenderer } from './glassSupport';

const NVIDIA = 'ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 3070/PCIe/SSE2, OpenGL ES 3.2)';
const SWIFTSHADER = 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';

function stubWebGl(renderer: string | null, options: { debugInfo?: boolean } = {}) {
  const loseContext = vi.fn();
  const gl = {
    RENDERER: 0x1f01,
    getExtension: (name: string) => {
      if (name === 'WEBGL_debug_renderer_info') return options.debugInfo === false ? null : { UNMASKED_RENDERER_WEBGL: 0x9246 };
      if (name === 'WEBGL_lose_context') return { loseContext };
      return null;
    },
    getParameter: (p: number) => (p === 0x9246 ? renderer : 'WebKit WebGL'),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    ((type: string) => (renderer === null && options.debugInfo !== false ? null : type === 'webgl2' ? null : gl)) as never,
  );
  return { loseContext };
}

afterEach(() => {
  vi.restoreAllMocks();
  delete document.documentElement.dataset.tealGlass;
});

describe('isSoftwareRenderer', () => {
  it.each([SWIFTSHADER, 'llvmpipe (LLVM 15.0.7, 256 bits)', 'Microsoft Basic Render Driver', 'Software Rasterizer'])(
    'recognises %s',
    (name) => expect(isSoftwareRenderer(name)).toBe(true),
  );
  it.each([NVIDIA, 'ANGLE (Apple, Apple M2, OpenGL 4.1)', 'Mesa Intel(R) UHD Graphics 620'])(
    'keeps glass for %s',
    (name) => expect(isSoftwareRenderer(name)).toBe(false),
  );
});

describe('hasHardwareRendering', () => {
  it('is true for a GPU renderer and releases the probe context', () => {
    const { loseContext } = stubWebGl(NVIDIA);
    expect(hasHardwareRendering()).toBe(true);
    expect(loseContext).toHaveBeenCalledOnce();
  });
  it('is false for a software renderer', () => {
    stubWebGl(SWIFTSHADER);
    expect(hasHardwareRendering()).toBe(false);
  });
  it('is false when WebGL is unavailable', () => {
    stubWebGl(null);
    expect(hasHardwareRendering()).toBe(false);
  });
  it('uses the webgl2 context when there is one, and webgl otherwise', () => {
    const asked: string[] = [];
    const make = (renderer: string) => ({
      getExtension: (name: string) => (name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 1 } : null),
      getParameter: () => renderer,
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) => {
      asked.push(type);
      return type === 'webgl2' ? make(NVIDIA) : make(SWIFTSHADER);
    }) as never);
    expect(hasHardwareRendering()).toBe(true);
    expect(asked).toEqual(['webgl2']);
    asked.length = 0;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) => {
      asked.push(type);
      return type === 'webgl2' ? null : make(NVIDIA);
    }) as never);
    expect(hasHardwareRendering()).toBe(true);
    expect(asked).toEqual(['webgl2', 'webgl']);
  });
  it('is false when the renderer cannot be read', () => {
    stubWebGl(NVIDIA, { debugInfo: false });
    expect(hasHardwareRendering()).toBe(false);
  });
});

describe('applyGlassSupport', () => {
  const later: Array<() => void> = [];
  const defer = (task: () => void) => { later.push(task); };
  const runLater = () => later.splice(0).forEach((task) => task());

  beforeEach(() => window.localStorage.clear());

  it('leaves glass on when there is a GPU', () => {
    stubWebGl(NVIDIA);
    applyGlassSupport(document.documentElement, undefined, defer);
    expect(document.documentElement).not.toHaveAttribute('data-teal-glass');
  });
  it('turns glass off before the first paint when there is no GPU', () => {
    stubWebGl(SWIFTSHADER);
    applyGlassSupport(document.documentElement, undefined, defer);
    expect(document.documentElement).toHaveAttribute('data-teal-glass', 'off');
    expect(later).toHaveLength(0);
  });
  it('turns glass off when the check throws', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('context creation blocked');
    });
    expect(() => applyGlassSupport(document.documentElement, undefined, defer)).not.toThrow();
    expect(document.documentElement).toHaveAttribute('data-teal-glass', 'off');
  });
  it('turns glass off when the probe itself throws', () => {
    const root = document.createElement('html');
    applyGlassSupport(root, () => { throw new Error('boom'); }, defer);
    expect(root.dataset.tealGlass).toBe('off');
  });
  it('turns glass off when storage throws and the probe finds no GPU', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    const root = document.createElement('html');
    applyGlassSupport(root, () => false, defer);
    expect(root.dataset.tealGlass).toBe('off');
  });
  it('applies a remembered "off" without probing, then probes after the first paint', () => {
    window.localStorage.setItem('floun.glass.v1', 'off');
    const probe = vi.fn(() => true);
    const root = document.createElement('html');
    applyGlassSupport(root, probe, defer);
    expect(root.dataset.tealGlass).toBe('off');
    expect(probe).not.toHaveBeenCalled();
    runLater();
    expect(probe).toHaveBeenCalledOnce();
    expect(root.dataset.tealGlass).toBeUndefined();
    expect(window.localStorage.getItem('floun.glass.v1')).toBe('on');
  });
  it('does not probe before the first paint when the answer is remembered', () => {
    window.localStorage.setItem('floun.glass.v1', 'on');
    const probe = vi.fn(() => false);
    const root = document.createElement('html');
    applyGlassSupport(root, probe, defer);
    expect(probe).not.toHaveBeenCalled();
    expect(root.dataset.tealGlass).toBeUndefined();
    runLater();
    expect(root.dataset.tealGlass).toBe('off');
    expect(window.localStorage.getItem('floun.glass.v1')).toBe('off');
  });
  it('ignores a corrupt remembered value', () => {
    window.localStorage.setItem('floun.glass.v1', 'maybe');
    const root = document.createElement('html');
    applyGlassSupport(root, () => false, defer);
    expect(root.dataset.tealGlass).toBe('off');
  });
});
