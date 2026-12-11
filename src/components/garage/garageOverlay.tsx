import { type JSX } from 'react';
import type { EasterEgg, GarageProgress } from './progress';
import GarageDiscoveries from './garageDiscoveries';

type GarageOverlayProps = {
  progress: GarageProgress;
  activations: Partial<Record<EasterEgg, number>>;
  onDismiss: () => void;
  onReset: () => void;
  onToggleDiscoveries: () => void;
};

/**
 * Show dismissible controls and persistent discoveries above the scene
 * @param props Saved progress and shortcut dismissal handler
 * @returns Nonblocking scene overlays
 */
export default function GarageOverlay({
  progress, activations, onDismiss, onReset, onToggleDiscoveries,
}: GarageOverlayProps): JSX.Element {
  return (
    <div className="garage-overlay">
      {!progress.shortcutsDismissed && (
        <aside className="garage-shortcuts" role="dialog" aria-label="Garage controls">
          <div className="garage-panel-heading">
            <button type="button" onClick={onDismiss} aria-label="Dismiss garage controls">
              <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24"
                width="24" height="24" aria-hidden="true">
                <path d={'M7 19H5v-2h2v2Zm12 0h-2v-2h2v2ZM9 15v2H7v-2h2Zm8 2h-2v-2h2v2Z'
                  + 'm-6-2H9v-2h2v2Zm4 0h-2v-2h2v2Zm-2-2h-2v-2h2v2Zm-2-2H9V9h2v2Z'
                  + 'm4 0h-2V9h2v2ZM9 9H7V7h2v2Zm8 0h-2V7h2v2ZM7 7H5V5h2v2Zm12 0h-2V5h2v2Z'} />
              </svg>
            </button>
          </div>
          <dl>
            <div><dt>Click</dt><dd>Interact with objects</dd></div>
            <div><dt>Drag</dt><dd>Move the view</dd></div>
            <div><dt>Ctrl / ⌘ + scroll</dt><dd>Zoom</dd></div>
            <div><dt>Double-click</dt><dd>Reset the view</dd></div>
          </dl>
        </aside>
      )}
      <GarageDiscoveries
        progress={progress} activations={activations} onToggle={onToggleDiscoveries} onReset={onReset}
      />
    </div>
  );
}
