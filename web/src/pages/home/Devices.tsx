import { CircleCheck, CircleDashed, Laptop, Scissors, Smartphone, Unplug, WandSparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { completeTask, createTask, momentOf, reopenTask } from "../../../../shared/actions.ts";
import { clothRows, weave } from "../../../../shared/cloth.ts";
import { addDays } from "../../../../shared/dates.ts";
import { MemoryLog } from "../../../../shared/protocol.ts";
import type { Task } from "../../../../shared/model.ts";
import { Cloth } from "../../components/Cloth.tsx";
import { ICON } from "../../components/ui.tsx";
import { useView } from "../../context.tsx";
import { home } from "../../i18n/home.ts";
import { usePrefs, type Lang } from "../../prefs.tsx";
import { SAMPLE, sampleDone, sampleProjects } from "../../sample.ts";
import { MemoryStorage } from "../../store/storage.ts";
import { Store } from "../../store/store.ts";
import { SyncClient } from "../../store/sync.ts";

type Name = "laptop" | "phone";
interface Device {
  store: Store;
  sync: SyncClient;
}

const NETWORK_MS = 160;
const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

/** Two complete devices and a server, all in this page. Only the network between them is pretend. */
function connect(lang: Lang): Record<Name, Device> {
  const log = new MemoryLog();
  const make = (other: Name): Device => {
    const store = new Store(new MemoryStorage());
    const sync = new SyncClient(store, async (request) => {
      await wait(NETWORK_MS);
      const answer = await log.sync(request);
      if (request.batch) devices[other].sync.soon(NETWORK_MS);
      return answer;
    });
    store.onLocal(() => sync.soon());
    return { store, sync };
  };
  const devices: Record<Name, Device> = { laptop: make("phone"), phone: make("laptop") };
  const moment = momentOf();
  devices.laptop.store.run(
    ...sampleProjects(lang),
    ...sampleDone(lang, addDays(moment.today, -1), 4),
    ...home[lang].devices.tasks.map((title, index) => createTask(`demo-task-${index}`, { title, order: `V${index + 1}`, projectId: `${SAMPLE}${["studio", "thesis", "home"][index]}`, due: moment.today }, moment)),
  );
  return devices;
}

interface Clash {
  field: string;
  title: string;
  winner: Name;
}

/** The fields that both devices changed while apart, and whose change came later. */
function clashes({ laptop, phone }: Record<Name, Device>): Clash[] {
  const changed = ({ store }: Device) => new Map([...store.queue.values()].flatMap((op) => Object.keys(op.set).map((field) => [`${op.id} ${field}`, op.at])));
  const there = changed(phone);
  return [...changed(laptop)].flatMap(([key, at]) => {
    const other = there.get(key);
    const [id, field] = key.split(" ") as [string, string];
    if (!other || !(field === "title" || field === "doneAt")) return [];
    const winner = other > at ? "phone" : "laptop";
    return [{ field, winner, title: (winner === "phone" ? phone : laptop).store.view.byId.get(id)!.title }];
  });
}

export function Devices() {
  const { lang } = usePrefs();
  return <Pair key={lang} />;
}

function Pair() {
  const { lang, f, t } = usePrefs();
  const copy = home[lang].devices;
  const [devices] = useState(() => connect(lang));
  const { laptop, phone } = devices;
  const [apart, setApart] = useState(false);
  const [outcome, setOutcome] = useState<Clash[] | null>(null);
  const [playing, setPlaying] = useState(false);
  const alive = useRef(true);

  const left = useView(laptop.store);
  const right = useView(phone.store);
  const states = [useSyncExternalStore(laptop.sync.subscribe, laptop.sync.getState), useSyncExternalStore(phone.sync.subscribe, phone.sync.getState)];
  const settled = states.every((state) => state === "synced");
  /** There is nothing to cut before the phone has heard of the tasks. */
  const ready = right.byId.has("demo-task-0");

  useEffect(() => {
    alive.current = true;
    void laptop.sync.resume();
    void phone.sync.resume();
    return () => {
      alive.current = false;
      laptop.sync.set("paused");
      phone.sync.set("paused");
    };
  }, [laptop, phone]);

  const cut = () => {
    setOutcome(null);
    setApart(true);
    laptop.sync.set("paused");
    phone.sync.set("paused");
  };
  const tie = () => {
    if (laptop.store.queue.size + phone.store.queue.size > 0) setOutcome(clashes(devices));
    setApart(false);
    void laptop.sync.resume();
    void phone.sync.resume();
  };
  const play = async () => {
    setPlaying(true);
    const [first, second, third] = [0, 1, 2].map((index) => `demo-task-${index}`) as [string, string, string];
    const rename = (device: Name) => devices[device].store.run({ kind: "task", id: first, set: { title: copy.rename[device] } });
    const finish = (device: Name, id: string) => {
      const task = devices[device].store.view.byId.get(id)!;
      if (!task.doneAt) devices[device].store.run(...completeTask(task, [], momentOf()));
    };
    const steps: [number, () => void][] = [[0, cut], [800, () => rename("laptop")], [900, () => finish("laptop", second)], [900, () => rename("phone")], [900, () => finish("phone", third)], [1_400, tie]];
    for (const [pause, step] of steps) {
      await wait(pause);
      if (!alive.current) return;
      step();
    }
    setPlaying(false);
  };

  const cloths = [useMemo(() => clothRows(weave(left.tasks, left.projects)).slice(0, ROWS), [left]), useMemo(() => clothRows(weave(right.tasks, right.projects)).slice(0, ROWS), [right])] as const;
  const same = JSON.stringify(cloths[0]) === JSON.stringify(cloths[1]);

  return (
    <div className="devices" data-apart={apart || undefined}>
      <DeviceView name="laptop" device={devices.laptop} cloth={cloths[0]} apart={apart} locked={playing} />
      <div className="thread">
        <svg viewBox="0 0 160 48" preserveAspectRatio="none" aria-hidden="true">
          {apart ? <path d="M0 20H52q12 0 14 22M160 20h-52q-12 0-14 22" /> : <path d="M0 20H160" />}
        </svg>
        <p role="status">{apart ? copy.separate : copy.connected}</p>
        <button type="button" className="button" disabled={playing || !ready} onClick={apart ? tie : cut}>
          {apart ? <Unplug {...ICON} /> : <Scissors {...ICON} />}
          {apart ? copy.tie : copy.cut}
        </button>
        {!apart && (
          <button type="button" className="button is-quiet" disabled={playing || !ready} onClick={play}>
            <WandSparkles {...ICON} />
            {copy.show}
          </button>
        )}
      </div>
      <DeviceView name="phone" device={devices.phone} cloth={cloths[1]} apart={apart} locked={playing} />
      <div className="devices-outcome" role="status">
        <p data-same={same || undefined}>
          {same ? <CircleCheck {...ICON} /> : <CircleDashed {...ICON} />}
          {same ? copy.same : copy.differ}
        </p>
        {settled && same && outcome?.map((clash) => <p key={clash.field + clash.title}>{copy.won(copy.fields[clash.field]!(clash.title), copy.winner[clash.winner])}</p>)}
        {settled && same && outcome?.length === 0 && <p>{copy.merged}</p>}
        {apart && laptop.store.queue.size + phone.store.queue.size > 0 && <p>{copy.waiting(f.count(laptop.store.queue.size + phone.store.queue.size, t.count.changes))}</p>}
      </div>
    </div>
  );
}

const CELL = { width: 5, height: 4 };
/** Enough to compare the two at a glance: the newest work is at the top. */
const ROWS = 66;

function DeviceView({ name, device: { store }, cloth, apart, locked }: { name: Name; device: Device; cloth: ReturnType<typeof clothRows>; apart: boolean; locked: boolean }) {
  const { lang, t, f } = usePrefs();
  const copy = home[lang].devices;
  const { tasks } = useView(store);
  const shown = tasks.filter((task) => task.id.startsWith("demo-"));
  const toggle = (task: Task) => store.run(...(task.doneAt ? reopenTask(task, [], momentOf()) : completeTask(task, [], momentOf())));
  return (
    <section className={`device is-${name}`} aria-label={copy[name]}>
      <h3>
        {name === "laptop" ? <Laptop {...ICON} /> : <Smartphone {...ICON} />}
        {copy[name]}
        {apart && store.queue.size > 0 && <span className="hint">{copy.waiting(f.number(store.queue.size))}</span>}
      </h3>
      <ul>
        {shown.map((task) => (
          <li key={task.id} data-done={!!task.doneAt || undefined}>
            <input type="checkbox" disabled={locked} checked={!!task.doneAt} aria-label={task.doneAt ? t.task.reopen(task.title) : t.task.complete(task.title)} onChange={() => toggle(task)} />
            <input className="bare" dir="auto" disabled={locked} aria-label={t.panel.title} value={task.title} maxLength={80} onChange={(event) => store.run({ kind: "task", id: task.id, set: { title: event.target.value } })} />
          </li>
        ))}
      </ul>
      <Cloth rows={cloth} cell={CELL} seed="pair" />
    </section>
  );
}
