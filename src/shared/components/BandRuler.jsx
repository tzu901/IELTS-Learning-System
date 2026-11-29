import "./band-ruler.css";

const interval = band => `${band / 9 * 100}%`;
const marks = Array.from({ length: 19 }, (_, index) => index);

export function BandRuler({ value, target, label, compact = false, className = "" }) {
  const hasValue = Number.isFinite(value);
  const measured = hasValue ? value : target;
  return <div className={`band-ruler ${className}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={!label || undefined}>
    <div className="band-ruler-track" aria-hidden="true" style={{
      "--band-value": interval(measured),
      "--band-target": interval(target),
      "--band-gap-start": interval(Math.min(measured, target)),
      "--band-gap-width": interval(Math.abs(measured - target)),
    }}>
      {hasValue && <>
        <span className="band-ruler-gap" />
        <span className="band-ruler-fill" data-band-fill />
      </>}
      <span className="band-ruler-target" />
    </div>
    {!compact && <>
      <div className="band-ruler-ticks" aria-hidden="true">{marks.map(mark => <i key={mark} />)}</div>
      <div className="band-ruler-scale" aria-hidden="true">{[0, 3, 6, 9].map(band => <span key={band} style={{ left: interval(band) }}>{band}</span>)}</div>
    </>}
  </div>;
}
