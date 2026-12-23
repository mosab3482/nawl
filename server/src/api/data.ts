import { randomUUID } from "node:crypto";
import { z } from "zod";
import { completeTask, createTask, deleteTask, reopenTask, restoreTask, setTags, setWait, type Moment } from "../../../shared/actions.ts";
import { dayIn } from "../../../shared/dates.ts";
import { DYES, MOTIFS, SETTINGS_ID } from "../../../shared/fields.ts";
import type { Change, Entity, Fields } from "../../../shared/merge.ts";
import { projectsOf, tasksOf, toProject, toSettings, type Project, type Task } from "../../../shared/model.ts";
import { between } from "../../../shared/order.ts";
import { closesCircle, openBlockers, resolveLinks, type Links } from "../../../shared/plan.ts";
import { parseQuickAdd, projectKey } from "../../../shared/quickAdd.ts";
import { notFound, Problem } from "../errors.ts";
import type { Services } from "../services.ts";
import { endpoint, type Caller } from "./endpoint.ts";
import * as schemas from "./schemas.ts";

/** A workspace as one request sees it. At most 20,000 small documents, all needed to know what is blocked. */
class Workspace {
  readonly tasks: Map<string, Task>;
  readonly projects: Project[];
  readonly links: Links;
  readonly moment: Moment;
  /** The time of day where the person is. */
  readonly time: string;
  #services: Services;
  #caller: Caller;

  private constructor(services: Services, caller: Caller, entities: Entity[]) {
    this.#services = services;
    this.#caller = caller;
    this.tasks = new Map(tasksOf(entities).map((task) => [task.id, task]));
    this.projects = projectsOf(entities);
    this.links = resolveLinks(entities);
    const timeZone = toSettings(entities.find((entity) => entity.id === SETTINGS_ID)).timeZone ?? "UTC";
    const now = new Date();
    this.moment = { now: now.toISOString(), today: dayIn(timeZone, now) };
    this.time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  }

  static async open(services: Services, caller: Caller): Promise<Workspace> {
    return new Workspace(services, caller, (await services.log.snapshot(caller.userId)).entities);
  }

  task(id: string | undefined): Task {
    const task = this.tasks.get(id ?? "");
    if (!task) throw notFound("task");
    return task;
  }

  project(id: string | undefined): Project {
    const project = this.projects.find((candidate) => candidate.id === id && !candidate.deletedAt);
    if (!project) throw notFound("project");
    return project;
  }

  view(task: Task) {
    return { ...task, waitsFor: this.links.waitsFor.get(task.id) ?? [], blocked: openBlockers(task.id, this.links, this.tasks).length > 0 };
  }

  /** Every id that a change points at has to exist. */
  check({ projectId, parentId, waitsFor = [] }: { projectId?: string | null | undefined; parentId?: string | null | undefined; waitsFor?: string[] | undefined }, id?: string): void {
    if (projectId) this.project(projectId);
    if (parentId && this.task(parentId).parentId) throw new Problem(422, "invalid_input", "A step cannot have steps of its own.");
    for (const blocker of waitsFor) {
      this.task(blocker);
      if (id && closesCircle(this.links, id, blocker)) throw new Problem(409, "circle", "These tasks would end up waiting for each other.", { task: blocker });
    }
  }

  nextOrder(items: { order: string }[]): string {
    return between(items.reduce<string | null>((last, { order }) => (last === null || order > last ? order : last), null), null);
  }

  async commit(changes: Change[]): Promise<void> {
    await this.#services.log.commit(this.#caller.userId, changes, this.#caller.label);
  }

  async commitTask(id: string, changes: Change[]) {
    await this.commit(changes);
    return (await Workspace.open(this.#services, this.#caller)).reload(id);
  }

  reload(id: string) {
    return this.view(this.task(id));
  }
}

const oneTask = { status: 200, description: "The task", schema: schemas.taskView };
const unknownTask = { not_found: "There is no such task" };
const defined = <T extends object>(value: T) => Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as Fields;

export const dataEndpoints = [
  endpoint({
    method: "get", path: "/tasks", tag: "Tasks", access: "data",
    summary: "List tasks",
    description: "Newest first. Steps are listed as tasks with a parentId.",
    query: schemas.taskFilter,
    success: { status: 200, description: "A page of tasks", schema: z.object({ tasks: z.array(schemas.taskView), next: z.string().nullable().describe("Pass it as “after” to get the next page") }) },
    async handle({ services, caller, query }) {
      const workspace = await Workspace.open(services, caller);
      const search = query.search && projectKey(query.search);
      const matching = [...workspace.tasks.values()]
        .filter((task) => (query.state === "deleted" ? task.deletedAt : !task.deletedAt && !!task.doneAt === (query.state === "done")))
        .filter((task) => !query.project || task.projectId === query.project)
        .filter((task) => !query.tag || task.tags.includes(query.tag))
        .filter((task) => !query.dueBefore || (task.due !== null && task.due <= query.dueBefore))
        .filter((task) => !search || projectKey(`${task.title} ${task.notes}`).includes(search))
        .sort((a, b) => (`${a.createdAt} ${a.id}` > `${b.createdAt} ${b.id}` ? -1 : 1));
      const start = query.after ? matching.findIndex((task) => task.id === query.after) + 1 : 0;
      const page = matching.slice(start, start + query.limit);
      return { tasks: page.map((task) => workspace.view(task)), next: start + query.limit < matching.length ? page.at(-1)!.id : null };
    },
  }),
  endpoint({
    method: "post", path: "/tasks", tag: "Tasks", access: "data",
    summary: "Add a task",
    description: "Send either the fields, or one line of text to be read the way the app reads it. A #project that does not exist yet is created.",
    body: z.union([schemas.quickTask, schemas.newTask]),
    success: { status: 201, description: "The new task", schema: schemas.taskView },
    async handle({ services, caller, body }) {
      const workspace = await Workspace.open(services, caller);
      const id = randomUUID();
      const order = workspace.nextOrder([...workspace.tasks.values()]);
      if ("text" in body) {
        const { projectName, tokens: _, ...fields } = parseQuickAdd(body.text, { today: workspace.moment.today, time: workspace.time });
        const changes: Change[] = [];
        let projectId: string | null = null;
        if (projectName) {
          const known = workspace.projects.find((project) => !project.deletedAt && projectKey(project.name) === projectKey(projectName));
          projectId = known?.id ?? randomUUID();
          if (!known) changes.push(newProject(workspace, projectId, { name: projectName.replaceAll("_", " ") }));
        }
        return workspace.commitTask(id, [...changes, createTask(id, { ...fields, projectId, order }, workspace.moment)]);
      }
      workspace.check(body);
      const { waitsFor = [], tags = [], ...fields } = body;
      return workspace.commitTask(id, [createTask(id, { ...(defined(fields) as { title: string }), tags, order }, workspace.moment), ...waitsFor.map((blocker) => setWait(id, blocker, true))]);
    },
  }),
  endpoint({
    method: "get", path: "/tasks/:id", tag: "Tasks", access: "data",
    summary: "Get a task",
    success: oneTask, problems: unknownTask,
    handle: async ({ services, caller, params }) => (await Workspace.open(services, caller)).reload(params.id!),
  }),
  endpoint({
    method: "patch", path: "/tasks/:id", tag: "Tasks", access: "data",
    summary: "Change a task",
    description: "Only the fields you send change. Lists replace the previous list.",
    body: schemas.taskPatch,
    success: oneTask, problems: { ...unknownTask, circle: "The tasks would wait for each other" },
    async handle({ services, caller, params, body: { tags, waitsFor, ...fields } }) {
      const workspace = await Workspace.open(services, caller);
      const task = workspace.task(params.id);
      workspace.check({ projectId: fields.projectId, waitsFor }, task.id);
      const changes: Change[] = [{ kind: "task", id: task.id, set: defined(fields) }];
      if (tags) changes.push(setTags(task, tags));
      if (waitsFor) {
        for (const blocker of waitsFor) if (!task.waitsFor.includes(blocker)) changes.push(setWait(task.id, blocker, true));
        for (const blocker of task.waitsFor) if (!waitsFor.includes(blocker)) changes.push(setWait(task.id, blocker, false));
      }
      return workspace.commitTask(task.id, changes.filter((change) => Object.keys(change.set).length > 0));
    },
  }),
  endpoint({
    method: "delete", path: "/tasks/:id", tag: "Tasks", access: "data",
    summary: "Move a task to the trash",
    success: { status: 204, description: "Moved" }, problems: unknownTask,
    async handle({ services, caller, params }) {
      const workspace = await Workspace.open(services, caller);
      await workspace.commit([deleteTask(workspace.task(params.id).id, workspace.moment)]);
    },
  }),
  endpoint({
    method: "post", path: "/tasks/:id/restore", tag: "Tasks", access: "data",
    summary: "Take a task out of the trash",
    success: oneTask, problems: unknownTask,
    async handle({ services, caller, params }) {
      const workspace = await Workspace.open(services, caller);
      return workspace.commitTask(params.id!, [restoreTask(workspace.task(params.id).id)]);
    },
  }),
  endpoint({
    method: "post", path: "/tasks/:id/complete", tag: "Tasks", access: "data",
    summary: "Finish a task",
    description: "Its steps are finished with it. A repeating task gets its next round.",
    success: oneTask, problems: unknownTask,
    async handle({ services, caller, params }) {
      const workspace = await Workspace.open(services, caller);
      const task = workspace.task(params.id);
      if (task.doneAt) return workspace.view(task);
      return workspace.commitTask(task.id, completeTask(task, workspace.tasks.values(), workspace.moment));
    },
  }),
  endpoint({
    method: "post", path: "/tasks/:id/reopen", tag: "Tasks", access: "data",
    summary: "Open a finished task again",
    success: oneTask, problems: unknownTask,
    async handle({ services, caller, params }) {
      const workspace = await Workspace.open(services, caller);
      const task = workspace.task(params.id);
      if (!task.doneAt) return workspace.view(task);
      return workspace.commitTask(task.id, reopenTask(task, workspace.tasks.values(), workspace.moment));
    },
  }),
  endpoint({
    method: "get", path: "/tasks/:id/history", tag: "Tasks", access: "data",
    summary: "Everything that changed about a task",
    success: { status: 200, description: "The changes, newest first", schema: z.array(z.object({ at: z.string(), by: z.string(), set: z.record(z.string(), z.unknown()) })) },
    async handle({ services, caller, params }) {
      const history = await services.log.history(caller.userId, params.id!);
      if (history.length === 0) throw notFound("task");
      return history;
    },
  }),

  endpoint({
    method: "get", path: "/projects", tag: "Projects", access: "data",
    summary: "List projects",
    success: { status: 200, description: "The projects, in the order you gave them", schema: z.array(schemas.projectView) },
    handle: async ({ services, caller }) => (await Workspace.open(services, caller)).projects.filter((project) => !project.deletedAt),
  }),
  endpoint({
    method: "post", path: "/projects", tag: "Projects", access: "data",
    summary: "Add a project",
    body: schemas.newProject,
    success: { status: 201, description: "The new project", schema: schemas.projectView },
    async handle({ services, caller, body }) {
      const workspace = await Workspace.open(services, caller);
      const id = randomUUID();
      await workspace.commit([newProject(workspace, id, body)]);
      return toProject((await services.log.find(caller.userId, [id]))[0]!);
    },
  }),
  endpoint({
    method: "patch", path: "/projects/:id", tag: "Projects", access: "data",
    summary: "Change a project",
    body: schemas.projectPatch,
    success: { status: 200, description: "The project", schema: schemas.projectView }, problems: { not_found: "There is no such project" },
    async handle({ services, caller, params, body: { archived, ...fields } }) {
      const workspace = await Workspace.open(services, caller);
      const { id } = workspace.project(params.id);
      await workspace.commit([{ kind: "project", id, set: { ...defined(fields), ...(archived === undefined ? {} : { archivedAt: archived ? workspace.moment.now : null }) } }]);
      return toProject((await services.log.find(caller.userId, [id]))[0]!);
    },
  }),
  endpoint({
    method: "delete", path: "/projects/:id", tag: "Projects", access: "data",
    summary: "Delete a project",
    description: "Its tasks stay, without a project.",
    success: { status: 204, description: "Deleted" }, problems: { not_found: "There is no such project" },
    async handle({ services, caller, params }) {
      const workspace = await Workspace.open(services, caller);
      const { id } = workspace.project(params.id);
      const tasks = [...workspace.tasks.values()].filter((task) => task.projectId === id);
      await workspace.commit([...tasks.map((task): Change => ({ kind: "task", id: task.id, set: { projectId: null } })), { kind: "project", id, set: { deletedAt: workspace.moment.now } }]);
    },
  }),

  endpoint({
    method: "post", path: "/sync", tag: "Sync", access: "account",
    summary: "Exchange changes",
    description: "Sends the changes of this device and returns what happened elsewhere since the cursor. Sending a batch twice stores it once.",
    body: schemas.syncRequest,
    success: { status: 200, description: "The changes of the other devices", schema: schemas.syncResponse },
    problems: { clock_ahead: "The device's clock is more than two minutes ahead. The answer contains the right time." },
    handle: ({ services, caller, body }) => services.log.sync(caller.userId, body, caller.label),
  }),
  endpoint({
    method: "get", path: "/sync/live", tag: "Sync", access: "account",
    summary: "Hear about changes as they happen",
    description: "Server-sent events: “changed” when there is something to fetch, “signed-out” when the session was ended.",
    success: { status: 200, description: "A stream that stays open" },
    async handle({ services, caller, response }) {
      response.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" });
      response.write(": connected\n\n");
      services.hub.open(caller.userId, { sessionId: caller.sessionId!, response });
    },
  }),
];

/** A project gets the first dye and pattern that no other project uses. */
function newProject(workspace: Workspace, id: string, input: { name: string; dye?: Project["dye"] | undefined; motif?: Project["motif"] | undefined }): Change {
  const open = workspace.projects.filter((project) => !project.deletedAt);
  const unused = <T>(values: readonly T[], used: T[]): T => values.find((value) => !used.includes(value)) ?? values[open.length % values.length]!;
  return {
    kind: "project",
    id,
    set: {
      name: input.name,
      dye: input.dye ?? unused(DYES, open.map((project) => project.dye)),
      motif: input.motif ?? unused(MOTIFS, open.map((project) => project.motif)),
      order: workspace.nextOrder(open),
      createdAt: workspace.moment.now,
    },
  };
}
