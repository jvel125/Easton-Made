export function Sign({ small = false }: { small?: boolean }) {
  return (
    <span className={small ? "sign sm" : "sign"} aria-label="Easton Made">
      <b>EASTON</b>
      <span className="rule"><i /><span /><i /></span>
      <em>MADE</em>
    </span>
  );
}
