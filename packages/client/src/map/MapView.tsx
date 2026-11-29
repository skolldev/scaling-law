import { Application } from "pixi.js";
import { useEffect, useRef } from "react";
import type { Frame } from "../sim/protocol.js";
import type { SimClient } from "../sim/SimClient.js";
import { t } from "../strings/index.js";
import { C } from "./palette.js";
import { MapScene, type Insets } from "./scene.js";

/**
 * Hosts the PixiJS canvas and feeds it frames from the sim worker. `insets`
 * is the space the docked panels cover, so the map fits in what is left.
 */
export function MapView({ client, chipOrder, insets }: { client: SimClient; chipOrder: readonly string[]; insets: Insets }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<MapScene | null>(null);
  const latestInsets = useRef(insets);
  latestInsets.current = insets;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let cleanup = () => {};
    const app = new Application();

    void app
      .init({
        resizeTo: el,
        background: C.background,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
      })
      .then(() => {
        if (disposed) {
          app.destroy(true, { children: true });
          return;
        }
        el.appendChild(app.canvas);
        const s = new MapScene(app, (id) => client.traitNames[id] ?? id, chipOrder);
        scene.current = s;
        if (import.meta.env.DEV) (window as unknown as { __scene?: MapScene }).__scene = s;
        s.setInsets(latestInsets.current);
        if (client.map) s.setMap(client.map);
        const show = (f: Frame) => {
          s.setFrame(f);
          // Read by the e2e test: the map follows the game.
          const shown = s.summary();
          el.dataset.staff = String(shown.staff);
          el.dataset.litRacks = String(shown.litRacks);
        };
        if (client.latest) show(client.latest);
        const offStart = client.onStart(({ map }) => s.setMap(map));
        const offFrame = client.onFrame(show);
        const onResize = () => requestAnimationFrame(() => s.fit());
        window.addEventListener("resize", onResize);
        cleanup = () => {
          offStart();
          offFrame();
          window.removeEventListener("resize", onResize);
          scene.current = null;
          app.destroy(true, { children: true });
        };
      });

    return () => {
      disposed = true;
      cleanup();
    };
  }, [client, chipOrder]);

  const { top, right, bottom, left } = insets;
  useEffect(() => {
    scene.current?.setInsets({ top, right, bottom, left });
  }, [top, right, bottom, left]);

  return <div ref={host} className="map" role="img" aria-label={t("map.label")} />;
}
