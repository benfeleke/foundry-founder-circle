import { memo, useEffect, useRef, useState } from "react";
import type { GlobeLocation } from "./search";
import { Icon } from "./icons";
import { mountMarbleGlobe } from "./marble-globe";

export const Globe = memo(function Globe({
  locations,
  selected,
  filterLabel,
  onPick,
  builders,
  industries,
  phoneRegions = false,
  usStates = false,
}: {
  locations: GlobeLocation[];
  selected: string;
  filterLabel: string;
  onPick: (city: string) => void;
  builders: number;
  industries: number;
  phoneRegions?: boolean;
  usStates?: boolean;
}) {
  const zone = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fallback = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const controller = useRef<ReturnType<typeof mountMarbleGlobe>>(null);
  const [rotating, setRotating] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [lines, setLines] = useState(true);

  useEffect(() => {
    if (
      !zone.current ||
      !canvas.current ||
      !fallback.current ||
      !overlay.current ||
      !tooltip.current
    )
      return;
    const globe = mountMarbleGlobe(
      zone.current,
      canvas.current,
      fallback.current,
      overlay.current,
      tooltip.current,
      onPick,
    );
    controller.current = globe;
    return () => {
      globe.destroy();
      controller.current = null;
    };
  }, [onPick]);
  useEffect(() => {
    controller.current?.update(locations);
    if (usStates && !selected) controller.current?.center(39, -97);
    else controller.current?.focus(selected);
  }, [locations, selected, usStates]);
  useEffect(() => controller.current?.rotate(rotating), [rotating]);
  useEffect(() => controller.current?.setConnections(lines), [lines]);

  return (
    <section className="world-panel" aria-labelledby="world-title">
      <div className="world-heading">
        <div className="overline">
          <span className="overline-rule" /> ONE COMMUNITY. NO BORDERS.
        </div>
        <h1 id="world-title">
          A world of
          <br />
          <em>builders.</em>
        </h1>
        <p>
          Exceptional people are closer than you think. Explore the connections that make Foundry,
          Foundry.
        </p>
      </div>
      <div className="globe-zone" ref={zone}>
        <div className="globe-orbit orbit-outer" />
        <div className="globe-orbit orbit-inner" />
        <div className="globe-halo" />
        <canvas ref={fallback} className="globe-canvas" aria-hidden="true" />
        <canvas ref={canvas} className="globe-canvas" aria-hidden="true" />
        <canvas
          ref={overlay}
          className="arc-canvas"
          role="img"
          aria-label={
            phoneRegions
              ? "Interactive globe connecting San Francisco to phone numbering regions"
              : "Interactive globe of member-shared cities. The city filter provides keyboard access to each location."
          }
        />
        <div className="globe-north" aria-hidden="true">
          N
        </div>
        <div className="map-tooltip" ref={tooltip} hidden />
        <div className="globe-caption">
          {filterLabel ? `FILTERING: ${filterLabel.toUpperCase()}` : "DRAG TO EXPLORE"}{" "}
          <span aria-hidden="true">↗</span>
        </div>
      </div>
      <div className="world-footer">
        <div className="stats-row">
          {(
            [
              [builders, phoneRegions ? "Mapped numbers" : "Builders"],
              [
                locations.length - (phoneRegions ? 1 : 0),
                usStates ? "U.S. states" : phoneRegions ? "Phone regions" : "Mapped cities",
              ],
              [industries, phoneRegions ? "Unmapped members" : "Industries"],
            ] as const
          ).map(([count, label]) => (
            <div key={label}>
              <strong>{String(count).padStart(2, "0")}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <div className="globe-controls">
          <button
            type="button"
            className={`control-pill ${rotating ? "active" : ""}`}
            aria-pressed={rotating}
            onClick={() => setRotating(!rotating)}
          >
            <span className="control-dot" /> Auto rotate
          </button>
          <button
            type="button"
            className={`control-pill ${lines ? "active" : ""}`}
            aria-pressed={lines}
            onClick={() => setLines(!lines)}
          >
            <span className="control-dot" />{" "}
            {phoneRegions ? "Phone region connections" : "City connections"}
          </button>
          <button
            type="button"
            className="control-pill"
            aria-label="Zoom out"
            onClick={() => controller.current?.changeZoom(-0.1)}
          >
            −
          </button>
          <button
            type="button"
            className="control-pill"
            aria-label="Zoom in"
            onClick={() => controller.current?.changeZoom(0.1)}
          >
            +
          </button>
          <button
            type="button"
            className="control-pill"
            onClick={() => {
              if (usStates) controller.current?.center(39, -97);
              else controller.current?.reset();
            }}
          >
            <Icon name="compass" small /> Reset view
          </button>
        </div>
      </div>
      <div className="left-quote">
        <span aria-hidden="true">“</span> The people you surround yourself with change what you
        believe is possible.{" "}
        <span className="quote-star" aria-hidden="true">
          ✦
        </span>
      </div>
    </section>
  );
});
