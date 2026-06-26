import { vi } from "vitest";
import "@testing-library/jest-dom/vitest";

// ---------------------------------------------------------------------------
// Global fetch mock — returns 200 JSON by default; individual tests can
// override with vi.fn() or mockImplementation
// ---------------------------------------------------------------------------
const defaultFetchResponse = {
  ok: true,
  status: 200,
  headers: new Headers({ "content-type": "application/json" }),
  json: async () => ({}),
  text: async () => "",
  clone: function () {
    return { ...this, json: async () => ({}), text: async () => "" };
  },
} as Response;

globalThis.fetch = vi.fn().mockResolvedValue(defaultFetchResponse);

// ---------------------------------------------------------------------------
// localStorage / sessionStorage mocks
// ---------------------------------------------------------------------------
class StorageMock {
  private store = new Map<string, string>();

  get length() {
    return this.store.size;
  }

  getItem(key: string) {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.store.set(key, String(value));
  }

  removeItem(key: string) {
    this.store.delete(key);
  }

  clear() {
    this.store.clear();
  }

  key(index: number) {
    return [...this.store.keys()][index] ?? null;
  }
}

Object.defineProperty(globalThis, "localStorage", {
  value: new StorageMock(),
  writable: true,
});

Object.defineProperty(globalThis, "sessionStorage", {
  value: new StorageMock(),
  writable: true,
});

// ---------------------------------------------------------------------------
// matchMedia mock (used by Radix UI and other component libraries)
// ---------------------------------------------------------------------------
Object.defineProperty(globalThis, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// ---------------------------------------------------------------------------
// IntersectionObserver mock (used by virtual lists, lazy loading, etc.)
// ---------------------------------------------------------------------------
class IntersectionObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  constructor(
    _callback?: IntersectionObserverCallback,
    _options?: IntersectionObserverInit,
  ) {}
}

Object.defineProperty(globalThis, "IntersectionObserver", {
  writable: true,
  value: IntersectionObserverMock,
});

// ---------------------------------------------------------------------------
// Window.location mock — allow individual tests to override location values
// ---------------------------------------------------------------------------
const originalLocation = window.location;

// We need to delete then re-define because `location` is non-configurable
// in some environments. Use a try/catch to be safe.
try {
  delete (window as Record<string, unknown>).location;
} catch {
  // Some environments make location non-deletable; skip silently
}

window.location = Object.assign(
  {
    href: "http://localhost:3000/",
    origin: "http://localhost:3000",
    pathname: "/",
    search: "",
    hash: "",
    hostname: "localhost",
    port: "3000",
    protocol: "http:",
    assign: vi.fn(),
    reload: vi.fn(),
    replace: vi.fn(),
    toString: () => "http://localhost:3000/",
  },
  // Preserve any original methods/getters not listed above
  originalLocation,
);

// ---------------------------------------------------------------------------
// ResizeObserver mock (used by Radix UI, Recharts, etc.)
// ---------------------------------------------------------------------------
class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  constructor(_callback?: ResizeObserverCallback) {}
}

Object.defineProperty(globalThis, "ResizeObserver", {
  writable: true,
  value: ResizeObserverMock,
});

// ---------------------------------------------------------------------------
// requestAnimationFrame / cancelAnimationFrame (needed by framer-motion)
// ---------------------------------------------------------------------------
globalThis.requestAnimationFrame =
  globalThis.requestAnimationFrame ??
  ((cb: FrameRequestCallback) => setTimeout(cb, 16));
globalThis.cancelAnimationFrame =
  globalThis.cancelAnimationFrame ?? ((id: number) => clearTimeout(id));

// ---------------------------------------------------------------------------
// scrollTo / scrollIntoView (used by Radix UI scrollable containers)
// ---------------------------------------------------------------------------
Element.prototype.scrollTo = Element.prototype.scrollTo ?? vi.fn();
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? vi.fn();

// ---------------------------------------------------------------------------
// Blob.prototype.arrayBuffer polyfill (needed by older JSDOM implementations)
// ---------------------------------------------------------------------------
if (typeof Blob !== "undefined" && !Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function (this: Blob) {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(this);
    });
  };
}

// ---------------------------------------------------------------------------
// HTMLCanvasElement getContext stub (prevents "Not implemented: getContext" errors in JSDOM)
// ---------------------------------------------------------------------------
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = function () {
    return null;
  } as any;
}
