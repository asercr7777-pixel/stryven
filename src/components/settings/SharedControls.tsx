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
    <div className="space-y-2.5 py-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-ink-200">{label}</span>
        <strong className="font-mono tabular-nums text-ink-100">{value}</strong>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        value={current}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 cursor-pointer"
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
    <div className="py-4 flex items-center justify-between gap-3 sm:gap-4">
      <div className="min-w-0 flex-1 pe-1 sm:pe-2">
        <strong className="block text-sm font-semibold text-ink-100 break-words">{label}</strong>
        <p className="mt-0.5 text-xs text-ink-400 leading-relaxed break-words">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={label}
        onClick={onToggle}
        className="group relative inline-flex h-11 w-14 shrink-0 items-center justify-center focus-visible:outline-none"
      >
        <span
          className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
            enabled
              ? 'border-accent-400/70 bg-accent-500'
              : 'border-white/[0.18] bg-ink-950/90 group-hover:border-white/30'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ${
              enabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-1 rtl:-translate-x-1'
            }`}
          />
        </span>
      </button>
    </div>
  );
}
