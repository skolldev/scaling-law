import { app, BrowserWindow, ipcMain, net, protocol, shell } from "electron";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, normalize, sep } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Desktop shell. Serves the built client from an app:// protocol (module
 * workers do not load from file://), and gives the client file saves through
 * a small preload bridge. Steam integration (steamworks.js) joins in M2.
 *
 *   electron .         run the bundled client from ./renderer
 *   electron . --dev   load the Vite dev server instead
 */
const DEV_URL = "http://localhost:5180";
const isDev = process.argv.includes("--dev");
const rendererRoot = join(__dirname, "..", "renderer");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

function savesDir(): string {
  return join(app.getPath("userData"), "saves");
}

function savePath(name: unknown): string {
  if (typeof name !== "string" || !/^[\w.-]+\.slsave$/.test(name)) throw new Error("invalid save name");
  return join(savesDir(), name);
}

async function createWindow(): Promise<void> {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: "#23262f",
    title: "Scaling Law",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  await win.loadURL(isDev ? DEV_URL : "app://game/index.html");
  if (isSmokeTest) await smokeTest(win);
}

/**
 * --smoke-test: checks that the packaged game boots (protocol, worker, canvas,
 * panels, sim ticking), prints the result and exits with 0 or 1. New games
 * start paused, so it presses 4× first. CI runs it on every desktop build.
 */
const isSmokeTest = process.argv.includes("--smoke-test");

async function smokeTest(win: BrowserWindow): Promise<void> {
  const read = () =>
    win.webContents.executeJavaScript(`({
      date: document.querySelector(".topbar .date")?.textContent ?? "",
      panels: document.querySelectorAll(".dock .panel").length,
      canvas: !!document.querySelector(".map canvas"),
      desktop: !!window.scalingLawDesktop,
    })`) as Promise<{ date: string; panels: number; canvas: boolean; desktop: boolean }>;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  await wait(2500);
  await win.webContents.executeJavaScript(`document.querySelector('.speeds button:last-child')?.click()`);
  const first = await read();
  await wait(2500);
  const second = await read();
  const ok = second.canvas && second.desktop && second.panels > 0 && first.date !== "" && first.date !== second.date;
  console.log(`smoke-test ${ok ? "ok" : "FAILED"} ${JSON.stringify({ first, second })}`);
  app.exit(ok ? 0 : 1);
}

void app.whenReady().then(() => {
  protocol.handle("app", (request) => {
    const rel = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, "");
    const file = normalize(join(rendererRoot, rel));
    if (!file.startsWith(rendererRoot + sep)) return new Response("forbidden", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });

  ipcMain.handle("saves:write", async (_e, name: unknown, bytes: Uint8Array) => {
    await mkdir(savesDir(), { recursive: true });
    const path = savePath(name);
    await writeFile(path, bytes);
    return path;
  });

  ipcMain.handle("saves:read", async (_e, name: unknown) => {
    try {
      return new Uint8Array(await readFile(savePath(name)));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  });

  void createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
