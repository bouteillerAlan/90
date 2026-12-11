import { useId, useState, type JSX } from 'react';
import { EASTER_EGGS, type EasterEgg, type GarageProgress } from './progress';

type DiscoveryRowProps = {
  name: string;
  found: boolean;
  open: boolean;
  activation: number;
};

/**
 * Mark a discovery and replay its celebration on each interaction while the panel is open
 * @param props Discovery label, status, panel visibility and interaction sequence
 * @returns One discovery row
 */
function DiscoveryRow({ name, found, open, activation }: DiscoveryRowProps): JSX.Element {
  const [previousActivation, setPreviousActivation] = useState(activation);
  const [celebrating, setCelebrating] = useState(false);
  if (previousActivation !== activation) {
    setPreviousActivation(activation);
    setCelebrating(open && found && activation > previousActivation);
  }
  if (!open && celebrating) setCelebrating(false);

  return (
    <tr>
      <th scope="row">
        <span
          key={activation}
          className={celebrating ? 'garage-discovery-celebration' : undefined}
          onAnimationEnd={() => setCelebrating(false)}
        >{name}</span>
      </th>
      <td aria-label={found ? 'Found' : 'Not found'}>
        {found ? (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
            <path d="M10 18H8v-2h2v2Zm-2-2H6v-2h2v2Zm4-2v2h-2v-2h2Zm-6 0H4v-2h2v2Zm8 0h-2v-2h2v2Zm2-2h-2v-2h2v2Zm2-2h-2V8h2v2Zm2-2h-2V6h2v2Z"/>
          </svg>
        ) : <span aria-hidden="true">—</span>}
      </td>
    </tr>
  );
}

/**
 * Render the collapsible Easter-egg checklist
 * @param props Persistent progress, interaction sequences, panel toggle and reset handlers
 * @returns Discovery panel with a keyboard-accessible toggle
 */
export default function GarageDiscoveries({ progress, activations, onToggle, onReset }: {
  progress: GarageProgress;
  activations: Partial<Record<EasterEgg, number>>;
  onToggle: () => void;
  onReset: () => void;
}): JSX.Element {
  const tableId = useId();
  return (
    <div className="garage-discoveries">
      <button
        type="button"
        className="garage-discoveries-toggle"
        aria-expanded={progress.discoveriesOpen}
        aria-controls={tableId}
        onClick={onToggle}
      >
        Easter eggs
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
          <path d="M13 16h-2v-2h2v2Zm-2-2H9v-2h2v2Zm4 0h-2v-2h2v2Zm-6-2H7v-2h2v2Zm8 0h-2v-2h2v2ZM7 10H5V8h2v2Zm12 0h-2V8h2v2Z"/>
        </svg>
      </button>
      <table id={tableId} hidden={!progress.discoveriesOpen} aria-label="Easter eggs">
        <thead className="garage-table-heading"><tr><th>Interaction</th><th>Status</th></tr></thead>
        <tbody>
          {(Object.keys(EASTER_EGGS) as EasterEgg[]).map((key) => (
            <DiscoveryRow
              key={key}
              name={EASTER_EGGS[key]}
              found={progress.found[key]}
              activation={activations[key] ?? 0}
              open={progress.discoveriesOpen}
            />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>
              <button type="button" className="garage-discoveries-reset" onClick={onReset}>
                reset
              </button>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
