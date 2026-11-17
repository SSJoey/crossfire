/** The hero preview's timing (stage 2f.2): pure, so it is unit-tested without a browser. */

const TAU = Math.PI * 2;

/** The model's turn at time `t` (s): one full turn per `turnSec`, in [0, 2π). 0 on junk. */
export function previewYaw(t: number, turnSec: number): number {
  if (!Number.isFinite(t) || !(turnSec > 0)) return 0;
  const y = ((t / turnSec) % 1) * TAU;
  return y < 0 ? y + TAU : y >= TAU ? 0 : y;
}

/** True when the step from `prevT` to `t` crosses a multiple of `everySec` (never at t = 0). */
export function attackDue(prevT: number, t: number, everySec: number): boolean {
  if (!Number.isFinite(prevT) || !Number.isFinite(t) || !(everySec > 0) || !(t > prevT)) return false;
  return Math.floor(t / everySec) > Math.floor(prevT / everySec);
}
