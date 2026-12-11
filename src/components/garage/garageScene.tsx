import { useEffect, useRef, useState, type JSX, type MouseEvent } from 'react';
import { CURSORS } from './cursors';
import { GarageEngine, type CursorKind } from './engine';
import type { ScreenPoint } from './types';
import GarageOverlay from './garageOverlay';
import EggConfetti from './eggConfetti';
import { createProgress, readProgress, saveProgress, type EasterEgg } from './progress';

type tGarageScene = {
  className?: string;
};

const LABEL = 'A voxel garage at night: bookcases, a desk with two monitors and a 3D printer, a couch and a record '
  + 'player, a workbench, a fridge and a BMW R100 GS motorcycle in front of a roller door. Click objects to '
  + 'interact, drag to move, ctrl + scroll to zoom, double-click to reset the view.';

/**
 * Mouse position relative to the element that received the event
 * @param event Mouse event
 * @returns Point in CSS pixels
 */
function pointOf(event: MouseEvent<HTMLElement> | globalThis.MouseEvent): ScreenPoint {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

/**
 * Interactive 3D voxel garage that fills its parent; the models and their layout come from src/assets/garage
 * @param props Optional class name of the root element
 * @returns The scene
 */
function GarageScene(props: tGarageScene): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GarageEngine | null>(null);
  const [cursor, setCursor] = useState<CursorKind>('open');
  const [progress, setProgress] = useState(readProgress);
  const foundRef = useRef(progress.found);
  const [showers, setShowers] = useState<EasterEgg[]>([]);
  const [activations, setActivations] = useState<Partial<Record<EasterEgg, number>>>({});

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    const engine = new GarageEngine(canvasRef.current!, setCursor, (egg) => {
      if (!foundRef.current[egg]) {
        foundRef.current = { ...foundRef.current, [egg]: true };
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          setShowers((current) => [...current, egg]);
        }
      }
      setActivations((current) => ({ ...current, [egg]: (current[egg] ?? 0) + 1 }));
      setProgress((current) => current.found[egg] ? current : {
        ...current,
        found: { ...current.found, [egg]: true },
      });
    });
    engineRef.current = engine;
    // React wheel listeners are passive, and ctrl + scroll must not zoom the page
    const root = rootRef.current!;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      engine.zoom(pointOf(event), event.deltaY, event.deltaMode !== 0);
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      root.removeEventListener('wheel', onWheel);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <>
    <div
      ref={rootRef}
      className={props.className}
      style={{
        position: 'relative', width: '100%', height: '100%', overflow: 'hidden', userSelect: 'none',
        cursor: CURSORS[cursor],
      }}
      onMouseDown={(e) => engineRef.current?.pointerDown(pointOf(e))}
      onMouseUp={(e) => engineRef.current?.pointerUp(pointOf(e))}
      onMouseMove={(e) => engineRef.current?.pointerMove(pointOf(e))}
      onMouseLeave={() => engineRef.current?.pointerLeave()}
      onDoubleClick={() => engineRef.current?.doubleClick()}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={LABEL}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />
      {showers.map((egg) => (
        <EggConfetti
          key={egg}
          onComplete={() => setShowers((current) => current.filter((entry) => entry !== egg))}
        />
      ))}
    </div>
    <GarageOverlay
      progress={progress}
      activations={activations}
      onReset={() => {
        const initialProgress = createProgress();
        foundRef.current = initialProgress.found;
        setProgress(initialProgress);
        setActivations({});
        setShowers([]);
      }}
      onDismiss={() => setProgress((current) => ({ ...current, shortcutsDismissed: true }))}
      onToggleDiscoveries={() => setProgress((current) => ({
        ...current, discoveriesOpen: !current.discoveriesOpen,
      }))}
    />
    </>
  );
}

export default GarageScene;
