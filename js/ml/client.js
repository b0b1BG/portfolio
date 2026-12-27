// The page's side of the language model: ask a question, get a promise.

let worker = null; let broken = false; let next = 0;
const waiting = new Map();

function start() {
  if (worker || broken) return;
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  } catch { broken = true; return; }
  worker.onmessage = ({ data }) => {
    const w = waiting.get(data.id); waiting.delete(data.id);
    if (data.error) w?.no(new Error(data.error)); else w?.yes(data.value);
  };
  // No module workers here, so the model runs on this thread after all.
  worker.onerror = () => {
    broken = true; worker.terminate(); worker = null;
    for (const { yes, no, question } of waiting.values()) here(question).then(yes, no);
    waiting.clear();
  };
}
const here = (question) => import('./worker.js').then((m) => m.answer(question));

export function ask(job, details) {
  const question = { ...details, job };
  start();
  if (broken) return here(question);
  return new Promise((yes, no) => {
    const id = next++;
    waiting.set(id, { yes, no, question });
    worker.postMessage({ ...question, id });
  });
}

let facts = null;
/** What data/model.json says: characters, checkpoints and the training loss. */
export function about() {
  facts ??= fetch(new URL('../../data/model.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error(`model.json: ${r.status}`); return r.json(); });
  facts.catch(() => { facts = null; });
  return facts;
}

export const oneLine = async () => ask('line', { file: (await about()).checkpoints.at(-1).file, temperature: 0.55 });

/** Show the recorded training loss, with a dot at one checkpoint. */
export const showLoss = (loss, info, i) => loss.set(info.history, Math.round(info.checkpoints[i].step / info.every) - 1);

export const checkpointName = (c) => (c.step ? `${c.step.toLocaleString('en-US')} steps` : 'untrained');
