export const W = 48;
export const H = 30;
export const CELLS = W * H;
export const ROUND_MS = 150_000;
export const RESULTS_MS = 6_000;
export const RESPAWN_MS = 2_500;
export const DIRS = ["up", "down", "left", "right"] as const;

export type Dir = (typeof DIRS)[number];

export interface Rider {
  id: string;
  name: string;
  seat: number;
  x: number;
  y: number;
  dir: Dir;
  queuedDir: Dir | null;
  alive: boolean;
  respawnMs: number;
  knockouts: number;
}

export interface Sim {
  land: number[];
  trails: number[];
  riders: Rider[];
  spawns: ReadonlyArray<readonly [number, number]>;
}

const DELTAS: Record<Dir, readonly [number, number]> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};

const SPAWNS: ReadonlyArray<readonly [number, number]> = [
  [4, 4], [W - 5, H - 5], [W - 5, 4], [4, H - 5],
  [W / 2 - 1, 4], [W / 2 - 1, H - 5], [4, H / 2 - 1], [W - 5, H / 2 - 1],
];

export const indexOf = (x: number, y: number): number => y * W + x;
export const opposite = (a: Dir, b: Dir): boolean =>
  (a === "up" && b === "down") || (a === "down" && b === "up") ||
  (a === "left" && b === "right") || (a === "right" && b === "left");

export const createSim = (roster: ReadonlyArray<{ id: string; name: string }>): Sim => {
  const land = new Array<number>(CELLS).fill(-1);
  const trails = new Array<number>(CELLS).fill(-1);
  const riders = roster.map((player, seat) => {
    const [x, y] = SPAWNS[seat]!;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) land[indexOf(x + dx, y + dy)] = seat;
    return { ...player, seat, x, y, dir: (seat % 2 ? "left" : "right") as Dir, queuedDir: null, alive: true, respawnMs: 0, knockouts: 0 };
  });
  return { land, trails, riders, spawns: SPAWNS };
};

export const setDirection = (sim: Sim, playerId: string, dir: Dir): void => {
  const rider = sim.riders.find((candidate) => candidate.id === playerId);
  if (rider && rider.alive && !opposite(rider.dir, dir)) rider.queuedDir = dir;
};

const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H;

const clearTrail = (sim: Sim, seat: number): void => {
  for (let i = 0; i < CELLS; i++) if (sim.trails[i] === seat) sim.trails[i] = -1;
};

const defeat = (sim: Sim, seat: number): void => {
  const rider = sim.riders[seat];
  if (!rider || !rider.alive) return;
  rider.alive = false;
  rider.respawnMs = RESPAWN_MS;
  clearTrail(sim, seat);
};

const capture = (sim: Sim, seat: number): void => {
  const blocked = new Uint8Array(CELLS);
  for (let i = 0; i < CELLS; i++) blocked[i] = sim.land[i] === seat || sim.trails[i] === seat ? 1 : 0;
  const outside = new Uint8Array(CELLS);
  const queue: number[] = [];
  const visit = (cell: number) => {
    if (!blocked[cell] && !outside[cell]) { outside[cell] = 1; queue.push(cell); }
  };
  for (let x = 0; x < W; x++) { visit(indexOf(x, 0)); visit(indexOf(x, H - 1)); }
  for (let y = 1; y < H - 1; y++) { visit(indexOf(0, y)); visit(indexOf(W - 1, y)); }
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head]!;
    const x = cell % W;
    const y = Math.floor(cell / W);
    for (const [dx, dy] of Object.values(DELTAS)) {
      const nx = x + dx;
      const ny = y + dy;
      if (inBounds(nx, ny)) visit(indexOf(nx, ny));
    }
  }
  for (let i = 0; i < CELLS; i++) if (!outside[i]) sim.land[i] = seat;
  clearTrail(sim, seat);
};

const respawn = (sim: Sim, rider: Rider): void => {
  const [x, y] = sim.spawns[rider.seat]!;
  rider.x = x;
  rider.y = y;
  rider.dir = rider.seat % 2 ? "left" : "right";
  rider.queuedDir = null;
  rider.alive = true;
};

export const stepSim = (sim: Sim, dtMs: number): void => {
  for (const rider of sim.riders) {
    if (!rider.alive) {
      rider.respawnMs -= dtMs;
      if (rider.respawnMs <= 0) respawn(sim, rider);
      continue;
    }
    if (rider.queuedDir) rider.dir = rider.queuedDir;
    rider.queuedDir = null;
    const [dx, dy] = DELTAS[rider.dir];
    const nx = rider.x + dx;
    const ny = rider.y + dy;
    if (!inBounds(nx, ny)) { defeat(sim, rider.seat); continue; }
    const next = indexOf(nx, ny);
    const trailOwner = sim.trails[next]!;
    if (trailOwner >= 0) {
      defeat(sim, trailOwner);
      if (trailOwner !== rider.seat) rider.knockouts++;
      if (trailOwner === rider.seat) continue;
    }
    rider.x = nx;
    rider.y = ny;
    if (sim.land[next] === rider.seat) {
      if (sim.trails.some((owner) => owner === rider.seat)) capture(sim, rider.seat);
    } else {
      sim.trails[next] = rider.seat;
    }
    for (const other of sim.riders) {
      if (other.id !== rider.id && other.alive && other.x === rider.x && other.y === rider.y) {
        defeat(sim, other.seat);
        rider.knockouts++;
      }
    }
  }
};

export const territoryFor = (sim: Sim, seat: number): number =>
  sim.land.reduce((total, owner) => total + Number(owner === seat), 0);
