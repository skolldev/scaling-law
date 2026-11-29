import { Application } from "pixi.js";
import { useEffect, useRef } from "react";
import type { SimClient } from "../sim/SimClient.js";
import { C } from "./palette.js";
import { MapScene } from "./scene.js";

/** Hosts the PixiJS canvas and feeds it frames from the sim worker. */
export function MapView({ client }: { client: SimClient }) {
  const host = useRef<HTMLDivElement>(null);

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
        const scene = new MapScene(app, (id) => client.traitNames[id] ?? id);
        if (import.meta.env.DEV) (window as unknown as { __scene?: MapScene }).__scene = scene;
        if (client.map) scene.setMap(client.map);
        if (client.latest) scene.setFrame(client.latest);
        const offStart = client.onStart(({ map }) => scene.setMap(map));
        const offFrame = client.onFrame((f) => scene.setFrame(f));
        const onResize = () => requestAnimationFrame(() => scene.fit());
        window.addEventListener("resize", onResize);
        cleanup = () => {
          offStart();
          offFrame();
          window.removeEventListener("resize", onResize);
          app.destroy(true, { children: true });
        };
      });

    return () => {
      disposed = true;
      cleanup();
    };
  }, [client]);

  return <div ref={host} className="map" aria-label="Office and datacenter map" />;
}
