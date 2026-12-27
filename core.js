export const INIT = "com.exemplo.sit/init", FX = "com.exemplo.sit/fx", STATE = "com.exemplo.sit/state", END = "com.exemplo.sit/fim";
const key = (e) => [e.value, e.mod, e.tie ?? 0];
export const compare = (a, b) => key(b).reduce((r, v, i) => r || v - key(a)[i], 0) || a.name.localeCompare(b.name);
export const tied = (list, e) => list.filter((x) => String(key(x)) === String(key(e)));
// Passa (dir=1) ou volta (dir=-1) um turno. ticks = [id do token, quanto somar nos efeitos]
export function step(list, s, dir, others = []) {
  if (!list.length) return null;
  if (!s.turn) return dir > 0 ? { state: { round: 1, turn: list[0].id, pos: 0 }, ticks: [] } : null;
  const i = list.findIndex((e) => e.id === s.turn);
  let j = i >= 0 ? i + dir : dir > 0 ? s.pos : s.pos - 1, round = s.round, wrap = false;
  if (j >= list.length) { j = 0; round++; wrap = true; }
  if (j < 0) { if (round <= 1) return null; j = list.length - 1; round--; wrap = true; }
  const ticks = dir > 0 ? [[list[j].id, -1]] : i >= 0 ? [[s.turn, 1]] : [];
  if (wrap) ticks.push(...others.map((id) => [id, -dir]));
  return { state: { round, turn: list[j].id, pos: j }, ticks };
}
