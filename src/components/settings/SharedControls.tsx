export function SliderBox({
  label,
  value,
  min,
  max,
  current,
  onChange,
}: {
  label: string;
  value: string;
  min: number;
  max: number;
  current: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="sv-well p-3.5 space-y-2">
      <div className="flex justify-between text-xs text-ink-300">
        <span>{label}</span>
        <strong className="font-mono tabular-nums text-ink-100">{value}</strong>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        value={current}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

export function ToggleRow({
  label,
  description,
  enabled,
  onToggle,
}: {
  label: string;
  description: string;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="sv-well p-4 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <strong className="block text-xs font-bold text-ink-100">{label}</strong>
        <span className="text-xs text-ink-400">{description}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={onToggle}
        className={enabled ? 'btn-primary !min-h-[40px] px-4 text-xs' : 'btn-ghost !min-h-[40px] px-4 text-xs'}
      >
        {enabled ? 'ON' : 'OFF'}
      </button>
    </div>
  );
}
