import type { ActionKind } from '../../../../shared/types';

const actions: { id: ActionKind; label: string }[] = [
  { id: 'shrink', label: 'Shrink to size' },
  { id: 'convert', label: 'Convert format' },
  { id: 'split', label: 'Split video' },
  { id: 'merge', label: 'Lossless merge' }
];

export const ActionRail = ({ value, onChange }: { value: ActionKind; onChange: (action: ActionKind) => void }) => (
  <nav aria-label="Media actions" className="flex flex-wrap gap-2">
    {actions.map(({ id, label }) => (
      <button
        key={id}
        className={`button ${value === id ? 'button-selected' : ''}`}
        aria-pressed={value === id}
        onClick={() => onChange(id)}
        type="button"
      >
        {label}
      </button>
    ))}
  </nav>
);
