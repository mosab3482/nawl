import type { Lang } from "../prefs.tsx";

const en = {
  open: "Open Nawl",
  title: "Finish a task, weave a thread",
  intro: "Nawl is a task manager in Arabic and English. It works without a connection and without an account, and weaves everything you finish into cloth.",
  free: "Free and open source.",
  loom: { label: "Try it: finish a task", again: "Start over", empty: "All done. This is your day." },

  devices: {
    title: "Two devices, one cloth",
    text: "Cut the thread, change something on both sides, and tie it again. This runs the same sync code as the app, with the server inside this page.",
    laptop: "Laptop",
    phone: "Phone",
    cut: "Cut the thread",
    tie: "Tie it again",
    show: "Do it for me",
    connected: "Connected",
    separate: "Working apart",
    waiting: (count: string) => `${count} not sent yet`,
    same: "Both devices weave the same cloth.",
    differ: "The two cloths are different now.",
    won: (field: string, winner: string) => `Both changed ${field}. The change on the ${winner} came later, so both devices keep it.`,
    merged: "The changes did not touch each other, so both devices keep all of them.",
    fields: { title: (title: string) => `the title of “${title}”`, doneAt: (title: string) => `whether “${title}” is finished` } as Record<string, (title: string) => string>,
    winner: { laptop: "laptop", phone: "phone" },
    tasks: ["Reply to the museum", "Order wool", "Water the plants"],
    rename: { laptop: "Reply to the museum before noon", phone: "Call the museum" },
  },

  write: {
    title: "Write it the way you say it",
    text: "The day, the time, the project and the duration are read from the line itself. Arabic and English can be mixed.",
    try: "Try one of these",
    examples: ["Water the plants every Sunday 10am", "Pay the rent on the 1st of every month !!", "اجتماع مع لينا بكرة الساعة 3 العصر ~45د", "Draft the talk friday #thesis for 2h"],
    list: "What Nawl understood",
  },

  day: {
    title: "A day holds only so much",
    text: "Give tasks a duration and Nawl shows what fits today, in a sensible order. A task that waits for another never comes before it.",
    slider: "Your day holds",
    fits: "Today",
    over: "Tomorrow",
  },

  read: {
    title: "Your work, in patterns",
    one: ["One task, one band", "The pattern and the colour belong to the project. You choose both."],
    wide: ["An hour or more", "Longer tasks are woven twice, mirrored, so big work takes more room."],
    line: ["A new day", "The checked line marks where one day ends and the next begins."],
  },

  account: {
    title: "An account is optional",
    text: "Open the page and start. Your tasks stay in this browser until you decide otherwise.",
    without: "Without an account",
    with: "With an account",
    yes: "Yes",
    no: "No",
    rows: [
      ["Opens and works without a connection", true, true],
      ["Undo, search, projects, repeating tasks", true, true],
      ["Save everything to a file", true, true],
      ["The same tasks on every device", false, true],
      ["What changed, when and where", false, true],
      ["Your tasks in Google, Outlook or Apple Calendar", false, true],
      ["API keys for your own scripts", false, true],
    ] as [string, boolean, boolean][],
  },

  developers: {
    title: "For developers",
    points: [
      ["One merge, two places", "The browser and the server run the same function. Each field keeps the change with the latest clock, so the order in which changes arrive makes no difference."],
      ["Safe to repeat", "A batch that is sent twice is stored once. A connection that breaks halfway loses nothing and doubles nothing."],
      ["Documented by its own code", "Every endpoint is defined once. The validation and the OpenAPI document both come from that definition."],
    ] as [string, string][],
    docs: "Read the API documentation",
    source: "Read the source on GitHub",
    sample: "Add a task from the command line",
  },

  end: { title: "Your loom is ready", text: "No form to fill in. The first task is one line away." },
  footer: { license: "MIT licence", made: "Made by", with: "with contributions from", fonts: "Set in Handjet and Rubik", docs: "API", app: "The app", nav: "More" },
};

const ar: typeof en = {
  open: "افتح نَوْل",
  title: "أنجز، والقماش ينسج نفسه",
  intro: "نَوْل مدير مهام بالعربية والإنجليزية، يعمل من دون اتصال ومن دون حساب، وينسج كل ما تنجزه قماشًا.",
  free: "مجاني ومفتوح المصدر.",
  loom: { label: "جرّب: أنهِ مهمة", again: "ابدأ من جديد", empty: "انتهى كل شيء. هذا يومك." },

  devices: {
    title: "جهازان وقماش واحد",
    text: "اقطع الخيط، وغيّر شيئًا على الجهتين، ثم اربطه من جديد. هنا يعمل كود المزامنة نفسه الذي في التطبيق، والخادم داخل هذه الصفحة.",
    laptop: "الحاسوب",
    phone: "الهاتف",
    cut: "اقطع الخيط",
    tie: "اربطه من جديد",
    show: "افعلها عني",
    connected: "متصلان",
    separate: "كلٌّ يعمل وحده",
    waiting: (count) => `لم يُرسل بعد: ${count}`,
    same: "الجهازان ينسجان القماش نفسه.",
    differ: "القماشان مختلفان الآن.",
    won: (field, winner) => `تغيّر ${field} على الجهازين. التغيير الأحدث كان على ${winner}، فاحتفظ به الاثنان.`,
    merged: "لم يتعارض تغيير مع آخر، فاحتفظ الجهازان بها كلها.",
    fields: { title: (title) => `عنوان «${title}»`, doneAt: (title) => `إنجاز «${title}»` },
    winner: { laptop: "الحاسوب", phone: "الهاتف" },
    tasks: ["الرد على المتحف", "طلب الصوف", "سقي النباتات"],
    rename: { laptop: "الرد على المتحف قبل الظهر", phone: "الاتصال بالمتحف" },
  },

  write: {
    title: "اكتبها كما تقولها",
    text: "يُقرأ اليوم والوقت والمشروع والمدة من السطر نفسه، ويمكنك خلط العربية بالإنجليزية.",
    try: "جرّب واحدة من هذه",
    examples: ["سقي النباتات كل جمعة 10 الصبح", "اجتماع مع لينا بكرة الساعة 3 العصر ~45د", "دفع الإيجار يوم 1 من كل شهر !!", "Draft the talk friday #thesis for 2h"],
    list: "ما فهمه نَوْل",
  },

  day: {
    title: "لليوم طاقة محدودة",
    text: "حدّد مدة لكل مهمة ليريك نَوْل ما يتسع له يومك وبأي ترتيب. والمهمة التي تنتظر غيرها لا تسبقه أبدًا.",
    slider: "يتسع يومك لـ",
    fits: "اليوم",
    over: "غدًا",
  },

  read: {
    title: "عملك في نقوش",
    one: ["لكل مهمة شريط", "النقشة واللون للمشروع، وأنت من يختارهما."],
    wide: ["ساعة فأكثر", "المهام الأطول تُنسج مرتين متقابلتين، فيأخذ العمل الكبير مساحة أكبر."],
    line: ["يوم جديد", "الخط المربّع يفصل بين نهاية يوم وبداية الذي يليه."],
  },

  account: {
    title: "الحساب اختياري",
    text: "افتح الصفحة وابدأ. تبقى مهامك في هذا المتصفح إلى أن تقرر غير ذلك.",
    without: "من دون حساب",
    with: "بحساب",
    yes: "نعم",
    no: "لا",
    rows: [
      ["يفتح ويعمل من دون اتصال", true, true],
      ["التراجع والبحث والمشاريع والمهام المتكررة", true, true],
      ["حفظ كل شيء في ملف", true, true],
      ["المهام نفسها على كل أجهزتك", false, true],
      ["ماذا تغيّر ومتى وأين", false, true],
      ["مهامك في تقويم Google أو Outlook أو Apple", false, true],
      ["مفاتيح API لبرامجك", false, true],
    ],
  },

  developers: {
    title: "للمبرمجين",
    points: [
      ["دمج واحد في مكانين", "يشغّل المتصفح والخادم الدالة نفسها. يحتفظ كل حقل بالتغيير صاحب أحدث ساعة، فلا يهم ترتيب وصول التغييرات."],
      ["التكرار آمن", "الدفعة التي تُرسل مرتين تُحفظ مرة واحدة. وإن انقطع الاتصال في منتصف الطريق فلا يضيع شيء ولا يتكرر."],
      ["توثيق من الكود نفسه", "تُعرَّف كل نقطة في الـ API مرة واحدة، ومن تعريفها يأتي التحقق من المدخلات ومستند OpenAPI معًا."],
    ],
    docs: "اقرأ توثيق الـ API",
    source: "اقرأ الكود على GitHub",
    sample: "أضف مهمة من سطر الأوامر",
  },

  end: { title: "نَوْلك جاهز", text: "لا نماذج لتملأها. بينك وبين أول مهمة سطر واحد." },
  footer: { license: "رخصة MIT", made: "من عمل", with: "بمساهمة", fonts: "الخطوط: Handjet وRubik", docs: "الـ API", app: "التطبيق", nav: "المزيد" },
};

export const home: Record<Lang, typeof en> = { en, ar };
