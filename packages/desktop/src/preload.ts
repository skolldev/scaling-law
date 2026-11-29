import { contextBridge, ipcRenderer } from "electron";

/**
 * The only desktop features the client can reach. Must match DesktopBridge
 * in packages/client/src/saves.ts.
 */
contextBridge.exposeInMainWorld("scalingLawDesktop", {
  platform: process.platform,
  saves: {
    write: (name: string, bytes: Uint8Array): Promise<string> => ipcRenderer.invoke("saves:write", name, bytes),
    read: (name: string): Promise<Uint8Array | null> => ipcRenderer.invoke("saves:read", name),
  },
});
