/**
 * Whether this browser can afford Teal's blurred glass. Blur is cheap on a GPU.
 * Without one, Chromium at a pixel ratio above 1 lets a faint sharp copy of the
 * page through a blur of 24px or more, and Teal cannot tell the two apart, so
 * the app switches glass off itself (`data-teal-glass="off"`, Teal ADR 0015).
 *
 * The check is synchronous, runs from the bundled entry script (the extension
 * content security policy allows no inline script) and needs no permission.
 * Anything unexpected counts as "no GPU": a flat dialog is always safe.
 */
export function isSoftwareRenderer(renderer: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
}

export function hasHardwareRendering(): boolean {
  const canvas = document.createElement('canvas');
  const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as
    | WebGLRenderingContext
    | WebGL2RenderingContext
    | null;
  if (gl === null) return false;
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    if (info === null) return false;
    return !isSoftwareRenderer(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)));
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

const GLASS_STORAGE_KEY = 'floun.glass.v1';

function readCache(): 'on' | 'off' | null {
  try {
    const value = window.localStorage.getItem(GLASS_STORAGE_KEY);
    return value === 'on' || value === 'off' ? value : null;
  } catch {
    return null;
  }
}

function writeCache(value: 'on' | 'off'): void {
  try {
    window.localStorage.setItem(GLASS_STORAGE_KEY, value);
  } catch {
    // No storage: the next open probes again.
  }
}

function afterFirstPaint(task: () => void): void {
  window.requestAnimationFrame(() => window.setTimeout(task, 0));
}

/**
 * Call before the first render. The first open probes synchronously, so the
 * first paint is right. Later opens apply the remembered answer at no cost and
 * probe again after the first paint, which also corrects a stale answer (the
 * GPU was switched off or on in the browser settings).
 */
export function applyGlassSupport(
  root: HTMLElement = document.documentElement,
  probe: () => boolean = hasHardwareRendering,
  defer: (task: () => void) => void = afterFirstPaint,
): void {
  const decide = (): void => {
    let hardware = false;
    try {
      hardware = probe();
    } catch {
      hardware = false;
    }
    if (hardware) delete root.dataset.tealGlass;
    else root.dataset.tealGlass = 'off';
    writeCache(hardware ? 'on' : 'off');
  };
  const cached = readCache();
  if (cached === null) {
    decide();
    return;
  }
  if (cached === 'off') root.dataset.tealGlass = 'off';
  defer(decide);
}
