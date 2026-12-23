import { createTask, momentOf } from "../../shared/actions.ts";
import { hash } from "../../shared/cloth.ts";
import { addDays, weekdayOf, type Day } from "../../shared/dates.ts";
import type { Dye, Motif } from "../../shared/fields.ts";
import type { Change } from "../../shared/merge.ts";
import type { Lang } from "./prefs.tsx";

/** Every id of the sample starts like this, so it can be removed again without touching anything else. */
export const SAMPLE = "sample-";

interface SampleProject {
  key: string;
  name: string;
  dye: Dye;
  motif: Motif;
  done: string[];
}

const PROJECTS: Record<Lang, SampleProject[]> = {
  en: [
    { key: "studio", name: "Studio", dye: "madder", motif: "eye", done: ["Send the quote to Lina", "Prepare the workshop", "Photograph the new rugs", "Reply to the museum", "Order wool", "Update the price list", "Check the loom", "Pack the Berlin order"] },
    { key: "thesis", name: "Thesis", dye: "indigo", motif: "star", done: ["Read two papers", "Write the method section", "Fix the citations", "Meet the supervisor", "Clean the data", "Draw figure three", "Outline chapter two"] },
    { key: "home", name: "Home", dye: "weld", motif: "waves", done: ["Pay the electricity bill", "Fix the kitchen tap", "Call the landlord", "Buy a ladder", "Water the plants", "Take the bike to the shop"] },
    { key: "health", name: "Health", dye: "leaf", motif: "steps", done: ["Run 5 km", "Swim", "Book the dentist", "Stretch", "Cook for the week"] },
  ],
  ar: [
    { key: "studio", name: "المشغل", dye: "madder", motif: "eye", done: ["إرسال عرض السعر إلى لينا", "تجهيز الورشة", "تصوير السجاد الجديد", "الرد على المتحف", "طلب الصوف", "تحديث قائمة الأسعار", "فحص النول", "تغليف طلبية جدة"] },
    { key: "thesis", name: "الرسالة", dye: "indigo", motif: "star", done: ["قراءة ورقتين", "كتابة قسم المنهجية", "مراجعة المراجع", "مقابلة المشرف", "تنظيف البيانات", "رسم الشكل الثالث", "مخطط الفصل الثاني"] },
    { key: "home", name: "البيت", dye: "weld", motif: "waves", done: ["دفع فاتورة الكهرباء", "إصلاح صنبور المطبخ", "الاتصال بالمالك", "شراء سلّم", "سقي النباتات", "إصلاح الدراجة"] },
    { key: "health", name: "الصحة", dye: "leaf", motif: "steps", done: ["جري 5 كم", "سباحة", "حجز موعد الأسنان", "تمارين إطالة", "طبخ وجبات الأسبوع"] },
  ],
};

interface OpenTask {
  key: string;
  title: string;
  project: string | null;
  due?: number;
  time?: string;
  estimate?: number;
  priority?: 0 | 1 | 2;
  repeat?: (today: Day) => string;
  tags?: string[];
  notes?: string;
  steps?: string[];
  after?: string;
}

const OPEN: Record<Lang, OpenTask[]> = {
  en: [
    { key: "catalogue", title: "Finish the spring catalogue", project: "studio", due: 0, estimate: 120, priority: 2, tags: ["design"], notes: "Eight pages. The printer needs a PDF with bleed.", steps: ["Choose the photos", "Write the captions", "Check the colours"] },
    { key: "printer", title: "Send the catalogue to the printer", project: "studio", due: 0, time: "16:00", estimate: 20, after: "catalogue" },
    { key: "reading", title: "Read the paper on natural dyes", project: "thesis", due: 0, estimate: 60 },
    { key: "plants", title: "Water the plants", project: "home", due: 0, estimate: 10, repeat: () => "days:3" },
    { key: "run", title: "Run 6 km", project: "health", due: 0, time: "18:30", estimate: 45, repeat: (today) => `week:${weekdayOf(today)}` },
    { key: "tax", title: "Send the tax documents", project: "home", due: -2, estimate: 30, priority: 1, tags: ["paper"] },
    { key: "chapter", title: "Draft chapter three", project: "thesis", due: 1, estimate: 180, priority: 1 },
    { key: "lina", title: "Call Lina about the exhibition", project: "studio", due: 1, time: "11:00", estimate: 20, tags: ["phone"] },
    { key: "supervisor", title: "Meeting with the supervisor", project: "thesis", due: 2, time: "10:00", estimate: 60, after: "chapter" },
    { key: "wool", title: "Order indigo wool", project: "studio", due: 3, estimate: 15 },
    { key: "shelves", title: "Put up the shelves", project: "home", due: 4, estimate: 90 },
    { key: "museum", title: "Ideas for the museum workshop", project: "studio", estimate: 45 },
    { key: "loom", title: "Learn to warp the big loom", project: null },
  ],
  ar: [
    { key: "catalogue", title: "إنهاء كتالوج الربيع", project: "studio", due: 0, estimate: 120, priority: 2, tags: ["تصميم"], notes: "ثماني صفحات. تحتاج المطبعة إلى ملف PDF بحواف زائدة.", steps: ["اختيار الصور", "كتابة التعليقات", "مراجعة الألوان"] },
    { key: "printer", title: "إرسال الكتالوج إلى المطبعة", project: "studio", due: 0, time: "16:00", estimate: 20, after: "catalogue" },
    { key: "reading", title: "قراءة الورقة عن الصبغات الطبيعية", project: "thesis", due: 0, estimate: 60 },
    { key: "plants", title: "سقي النباتات", project: "home", due: 0, estimate: 10, repeat: () => "days:3" },
    { key: "run", title: "جري 6 كم", project: "health", due: 0, time: "18:30", estimate: 45, repeat: (today) => `week:${weekdayOf(today)}` },
    { key: "tax", title: "إرسال أوراق الضرائب", project: "home", due: -2, estimate: 30, priority: 1, tags: ["أوراق"] },
    { key: "chapter", title: "مسودة الفصل الثالث", project: "thesis", due: 1, estimate: 180, priority: 1 },
    { key: "lina", title: "الاتصال بلينا بخصوص المعرض", project: "studio", due: 1, time: "11:00", estimate: 20, tags: ["هاتف"] },
    { key: "supervisor", title: "اجتماع مع المشرف", project: "thesis", due: 2, time: "10:00", estimate: 60, after: "chapter" },
    { key: "wool", title: "طلب صوف نيلي", project: "studio", due: 3, estimate: 15 },
    { key: "shelves", title: "تركيب الأرفف", project: "home", due: 4, estimate: 90 },
    { key: "museum", title: "أفكار لورشة المتحف", project: "studio", estimate: 45 },
    { key: "loom", title: "تعلّم تسدية النول الكبير", project: null },
  ],
};

export function sampleProjects(lang: Lang): Change[] {
  return PROJECTS[lang].map(({ key, name, dye, motif }, index) => ({ kind: "project", id: `${SAMPLE}${key}`, set: { name, dye, motif, order: `V${index + 1}`, createdAt: momentOf().now } }));
}

/** Finished tasks over the last weeks: more on some days, none on others, and always the same ones. */
export function sampleDone(lang: Lang, today: Day, days = 35): Change[] {
  const projects = PROJECTS[lang];
  const changes: Change[] = [];
  for (let back = days; back >= 0; back--) {
    const day = addDays(today, -back);
    const chance = hash(`day${back}`);
    const count = back === 0 ? 2 : chance % 5 === 0 ? 0 : 1 + (chance % 4);
    for (let index = 0; index < count; index++) {
      const pick = hash(`${back}/${index}`);
      const project = projects[[0, 1, 2, 0, 3, 1, 0, 2, 1, 3][(pick >>> 12) % 10]!]!;
      const id = `${SAMPLE}done-${back}-${index}`;
      const at = `${day}T${String(8 + index * 2).padStart(2, "0")}:${String(pick % 60).padStart(2, "0")}:00.000Z`;
      const title = project.done[(pick >>> 4) % project.done.length]!;
      changes.push(createTask(id, { title, order: "V1", projectId: `${SAMPLE}${project.key}`, due: day, estimate: [15, 30, 45, 60, 90][(pick >>> 8) % 5]!, doneAt: at, doneOn: day }, { now: at, today: day }));
    }
  }
  return changes;
}

export function sampleOpen(lang: Lang, today: Day): Change[] {
  const moment = { now: momentOf().now, today };
  return OPEN[lang].flatMap(({ key, project, due, repeat, steps = [], after, title, ...rest }, index) => {
    const id = `${SAMPLE}${key}`;
    const task = createTask(id, { title, ...rest, order: `V${String.fromCharCode(66 + index)}`, projectId: project && `${SAMPLE}${project}`, due: due === undefined ? null : addDays(today, due), repeat: repeat?.(today) ?? null }, moment);
    if (after) task.set[`after:${SAMPLE}${after}`] = true;
    return [task, ...steps.map((step, position) => createTask(`${id}-${position}`, { title: step, parentId: id, order: `V${position + 1}`, ...(position === 0 ? { doneAt: moment.now, doneOn: today } : {}) }, moment))];
  });
}

export const sampleWorkspace = (lang: Lang, today: Day): Change[] => [...sampleProjects(lang), ...sampleDone(lang, today), ...sampleOpen(lang, today)];
