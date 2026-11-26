/** True when version a (x.y.z) is higher than b. Kept tiny so the app shell need not load the update verifier. */
export function newer(a: string, b: string): boolean {
  const p = (v: string) => v.split('.').map(Number);
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
