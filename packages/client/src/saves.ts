/**
 * Where saves go. The desktop shell exposes file saves through its preload
 * script; the web build falls back to localStorage for one quick-save slot.
 */
export interface DesktopBridge {
  platform: string;
  saves: {
    write(name: string, bytes: Uint8Array): Promise<string>;
    read(name: string): Promise<Uint8Array | null>;
  };
}

declare global {
  interface Window {
    scalingLawDesktop?: DesktopBridge;
  }
}

const KEY = "scaling-law:quicksave";

export const isDesktop = () => typeof window !== "undefined" && !!window.scalingLawDesktop;

/** Writes the quick save. Returns the file path on desktop, or null for browser storage. */
export async function writeQuickSave(bytes: Uint8Array): Promise<string | null> {
  const desktop = window.scalingLawDesktop;
  if (desktop) return desktop.saves.write("quicksave.slsave", bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i] as number);
  localStorage.setItem(KEY, btoa(binary));
  return null;
}

export async function readQuickSave(): Promise<Uint8Array | null> {
  const desktop = window.scalingLawDesktop;
  if (desktop) return desktop.saves.read("quicksave.slsave");
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (!stored) return null;
  const binary = atob(stored);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
