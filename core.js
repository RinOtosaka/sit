export const INIT = "com.exemplo.sit/init", FX = "com.exemplo.sit/fx", STATE = "com.exemplo.sit/state", END = "com.exemplo.sit/fim", NAME = "com.exemplo.sit/nome";
const key = (e) => [e.value, e.mod, e.tie ?? 0];
export const compare = (a, b) => key(b).reduce((r, v, i) => r || v - key(a)[i], 0) || a.name.localeCompare(b.name);
export const tied = (list, e) => list.filter((x) => String(key(x)) === String(key(e)));
// Passa (dir=1) ou volta (dir=-1) um turno
export function step(list, s, dir) {
  if (!list.length) return null;
  if (!s.turn) return dir > 0 ? { round: 1, turn: list[0].id, pos: 0 } : null;
  const i = list.findIndex((e) => e.id === s.turn);
  let j = i >= 0 ? i + dir : dir > 0 ? s.pos : s.pos - 1, round = s.round;
  if (j >= list.length) { j = 0; round++; }
  if (j < 0) { if (round <= 1) return null; j = list.length - 1; round--; }
  return { round, turn: list[j].id, pos: j };
}

export const CMD = "com.exemplo.sit/cmd";
export async function read(OBR) {
  const items = await OBR.scene.items.getItems((i) => i.metadata[INIT] || i.metadata[FX]?.length);
  const all = items.map((i) => ({ ...i.metadata[INIT], id: i.id, name: i.metadata[NAME] || i.metadata["com.exemplo.ficha/sheet"]?.name || i.text?.plainText || i.name,
    inList: !!i.metadata[INIT], fx: i.metadata[FX] ?? [], hidden: !i.visible || !!i.metadata[INIT]?.secret }));
  const state = (await OBR.scene.getMetadata())[STATE] ?? { round: 1, turn: null, pos: 0 };
  return { all, list: all.filter((e) => e.inList).sort(compare), state };
}

// Executa uma ação da tabela. Roda sempre no navegador do mestre, que pode alterar qualquer token.
export async function run(OBR, cmd) {
  const edit = (ids, change) => OBR.scene.items.updateItems(ids, (items) => items.forEach(change));
  const init = (item, values) => item.metadata[INIT] && (item.metadata[INIT] = { ...item.metadata[INIT], ...values });
  if (cmd.type === "set") return edit([cmd.id], (item) => init(item, { [cmd.field]: cmd.value, tie: 0 }));
  if (cmd.type === "tie") return edit(Object.keys(cmd.rolls), (item) => init(item, { tie: cmd.rolls[item.id] }));
  // nome só do SIT; vazio volta ao nome da ficha ou do token
  if (cmd.type === "name") return edit([cmd.id], (item) => {
    if (cmd.name) item.metadata[NAME] = cmd.name;
    else delete item.metadata[NAME];
  });
  if (cmd.type === "fx") {
    const turn = (await OBR.scene.getMetadata())[STATE]?.turn;
    // D&D 5e 2014: a duração conta rodadas inteiras a partir do momento em que o efeito começou,
    // então ele desce sempre que a iniciativa volta a quem estava na vez
    const fx = { ...cmd.fx, ancora: turn ?? cmd.id, left: cmd.fx.total };
    return edit([cmd.id], (item) =>
      (item.metadata[FX] = [...(item.metadata[FX] ?? []).filter((f) => f.name.toLowerCase() !== fx.name.toLowerCase()), fx]));
  }
  if (cmd.type === "unfx") return edit([cmd.id], (item) => (item.metadata[FX] = (item.metadata[FX] ?? []).filter((f) => f.id !== cmd.fx)));
  const { all, list, state } = await read(OBR);
  if (cmd.type === "reset") {
    // zera valores e efeitos, mas os tokens continuam na lista
    if (all.length) await edit(all.map((e) => e.id), (item) => { init(item, { value: 0, tie: 0, secret: false }); delete item.metadata[FX]; });
    return OBR.scene.setMetadata({ [STATE]: undefined });
  }
  // se a vez já mudou desde o clique (dois cliques juntos), ignora
  if (cmd.turn !== state.turn) return;
  const next = step(list, state, cmd.dir);
  if (!next) return;
  const ended = [];
  if (state.turn) { // começar o combate não gasta duração
    const started = cmd.dir > 0 ? next.turn : state.turn; // ao voltar, desfaz o início do turno atual
    const wrap = next.round !== state.round;
    for (const entry of all) {
      // sem âncora (efeitos da ficha): o turno do próprio token; fora da lista: a virada da rodada
      const counts = (f) => {
        const ref = list.some((e) => e.id === f.ancora) ? f.ancora : entry.inList ? entry.id : null;
        return ref ? ref === started : wrap;
      };
      if (!entry.fx.some(counts)) continue;
      const fx = entry.fx.map((f) => (counts(f) ? { ...f, left: f.left - cmd.dir } : f));
      fx.forEach((f) => counts(f) && cmd.dir > 0 && f.left === 0 && ended.push({ text: `${f.name} de ${entry.name} acabou!`, hidden: entry.hidden }));
      await edit([entry.id], (item) => (item.metadata[FX] = fx));
    }
  }
  await OBR.scene.setMetadata({ [STATE]: next });
  for (const e of ended) {
    await OBR.notification.show(e.text, "WARNING");
    if (!e.hidden) await OBR.broadcast.sendMessage(END, e.text, { destination: "REMOTE" });
  }
}
