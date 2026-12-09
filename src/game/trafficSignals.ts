export type SignalColor = 'green' | 'amber' | 'red';

export type RoadAxis = 'ns' | 'ew';

export interface SignalIntersectionDef {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Synchronized green-wave offset in seconds */
  phaseOffset: number;
}

export interface IntersectionLightState {
  id: string;
  name: string;
  x: number;
  z: number;
  ns: SignalColor;
  ew: SignalColor;
  nsSecondsLeft: number;
  ewSecondsLeft: number;
}

/**
 * Total traffic signal cycle duration in seconds:
 * 0.0 - 7.5s : NS GREEN  | EW RED
 * 7.5 - 9.5s : NS AMBER  | EW RED
 * 9.5 - 10.0s: ALL RED (clearance buffer)
 * 10.0 - 17.5s: NS RED   | EW GREEN
 * 17.5 - 19.5s: NS RED   | EW AMBER
 * 19.5 - 20.0s: ALL RED (clearance buffer)
 */
export const SIGNAL_CYCLE_SECONDS = 20.0;
const GREEN_DURATION = 7.5;
const AMBER_DURATION = 2.0;
const CLEARANCE_DURATION = 0.5;
const HALF_CYCLE = GREEN_DURATION + AMBER_DURATION + CLEARANCE_DURATION; // 10.0s

/**
 * 8 Major Signalized Karachi & Sindh Intersections.
 * (0, 60) is intentionally excluded because it hosts the Teen Talwar roundabout.
 */
export const KARACHI_SIGNAL_INTERSECTIONS: SignalIntersectionDef[] = [
  {
    id: 'shahrah-central',
    name: 'Shahrah-e-Faisal · Nursery Chowrangi',
    x: 0,
    z: 0,
    phaseOffset: 0,
  },
  {
    id: 'saddar-mazar',
    name: 'Mazar-e-Quaid · Saddar Signal',
    x: 0,
    z: -60,
    phaseOffset: 0,
  },
  {
    id: 'karsaz-express',
    name: 'Shahrah-e-Faisal · Karsaz Signal',
    x: 60,
    z: 0,
    phaseOffset: 4,
  },
  {
    id: 'empress-chowk',
    name: 'Empress Market · Burns Road Chowk',
    x: 60,
    z: -60,
    phaseOffset: 4,
  },
  {
    id: 'dha-keamari',
    name: 'DHA Phase 8 · Keamari Link',
    x: 60,
    z: 60,
    phaseOffset: 4,
  },
  {
    id: 'numaish-khyber',
    name: 'Numaish · Bab-e-Khyber Junction',
    x: -60,
    z: -60,
    phaseOffset: 4,
  },
  {
    id: 'greenline-brt',
    name: 'Green Line / Zu BRT Crossing',
    x: -60,
    z: 0,
    phaseOffset: 4,
  },
  {
    id: 'ustad-clifton',
    name: 'Ustad Auto · Clifton Link Signal',
    x: -60,
    z: 60,
    phaseOffset: 0,
  },
];

/**
 * Computes deterministic, wall-clock synchronized traffic signal state
 * so every multiplayer client in the same Karachi room sees identical lights.
 */
export function evaluateIntersectionSignal(
  def: SignalIntersectionDef,
  worldTimeSec: number,
): IntersectionLightState {
  const t =
    (((worldTimeSec + def.phaseOffset) % SIGNAL_CYCLE_SECONDS) + SIGNAL_CYCLE_SECONDS) %
    SIGNAL_CYCLE_SECONDS;

  let ns: SignalColor = 'red';
  let ew: SignalColor = 'red';
  let nsSecondsLeft = 1;
  let ewSecondsLeft = 1;

  if (t < GREEN_DURATION) {
    ns = 'green';
    ew = 'red';
    nsSecondsLeft = Math.ceil(GREEN_DURATION - t);
    ewSecondsLeft = Math.ceil(HALF_CYCLE - t);
  } else if (t < GREEN_DURATION + AMBER_DURATION) {
    ns = 'amber';
    ew = 'red';
    nsSecondsLeft = Math.ceil(GREEN_DURATION + AMBER_DURATION - t);
    ewSecondsLeft = Math.ceil(HALF_CYCLE - t);
  } else if (t < HALF_CYCLE) {
    ns = 'red';
    ew = 'red';
    nsSecondsLeft = Math.ceil(SIGNAL_CYCLE_SECONDS - t);
    ewSecondsLeft = Math.ceil(HALF_CYCLE - t);
  } else if (t < HALF_CYCLE + GREEN_DURATION) {
    ns = 'red';
    ew = 'green';
    nsSecondsLeft = Math.ceil(SIGNAL_CYCLE_SECONDS - t);
    ewSecondsLeft = Math.ceil(HALF_CYCLE + GREEN_DURATION - t);
  } else if (t < HALF_CYCLE + GREEN_DURATION + AMBER_DURATION) {
    ns = 'red';
    ew = 'amber';
    nsSecondsLeft = Math.ceil(SIGNAL_CYCLE_SECONDS - t);
    ewSecondsLeft = Math.ceil(HALF_CYCLE + GREEN_DURATION + AMBER_DURATION - t);
  } else {
    ns = 'red';
    ew = 'red';
    nsSecondsLeft = Math.ceil(SIGNAL_CYCLE_SECONDS - t);
    ewSecondsLeft = Math.ceil(SIGNAL_CYCLE_SECONDS - t + HALF_CYCLE);
  }

  return {
    id: def.id,
    name: def.name,
    x: def.x,
    z: def.z,
    ns,
    ew,
    nsSecondsLeft: Math.max(1, nsSecondsLeft),
    ewSecondsLeft: Math.max(1, ewSecondsLeft),
  };
}

export function getSynchronizedWorldTimeSec(): number {
  return Date.now() / 1000;
}

export interface SignalApproachInfo {
  intersection: IntersectionLightState;
  axis: RoadAxis;
  /** Travel direction along the axis (+1 or -1) */
  dirSign: 1 | -1;
  /** Signed distance from vehicle to the intersection center along the axis (>0 means approaching) */
  distToCenter: number;
  /** Signal color governing this vehicle's approach axis */
  color: SignalColor;
  secondsLeft: number;
}

/**
 * Finds the nearest upcoming signalized intersection along a vehicle's heading.
 * Returns null if the vehicle is not approaching a signalized road intersection within maxLookAhead.
 */
export function findUpcomingSignal(
  x: number,
  z: number,
  rotY: number,
  states: IntersectionLightState[],
  maxLookAhead = 34,
): SignalApproachInfo | null {
  const fwdX = Math.sin(rotY);
  const fwdZ = Math.cos(rotY);
  const isNS = Math.abs(fwdZ) >= Math.abs(fwdX);
  const axis: RoadAxis = isNS ? 'ns' : 'ew';
  const dirSign: 1 | -1 = isNS ? (fwdZ >= 0 ? 1 : -1) : fwdX >= 0 ? 1 : -1;

  // Ensure vehicle is reasonably aligned with the road axis (within ~42 deg)
  const alignment = isNS ? Math.abs(fwdZ) : Math.abs(fwdX);
  if (alignment < 0.72) return null;

  let best: SignalApproachInfo | null = null;
  let bestDist = maxLookAhead;

  for (let i = 0; i < states.length; i++) {
    const st = states[i];
    const lateralOffset = isNS ? Math.abs(x - st.x) : Math.abs(z - st.z);
    if (lateralOffset > 7.4) continue;

    const distToCenter = isNS ? (st.z - z) * dirSign : (st.x - x) * dirSign;
    // Ignore intersections already passed or too far away
    if (distToCenter < 6.8 || distToCenter > bestDist) continue;

    bestDist = distToCenter;
    best = {
      intersection: st,
      axis,
      dirSign,
      distToCenter,
      color: axis === 'ns' ? st.ns : st.ew,
      secondsLeft: axis === 'ns' ? st.nsSecondsLeft : st.ewSecondsLeft,
    };
  }

  return best;
}
