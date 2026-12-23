import type { Copy } from "./en.ts";

export const ar: Copy = {
  name: "نَوْل",
  count: {
    tasks: { zero: "لا مهام", one: "مهمة واحدة", two: "مهمتان", few: "# مهام", many: "# مهمة", other: "# مهمة" },
    open: { zero: "لا شيء مفتوح", one: "واحدة مفتوحة", two: "اثنتان مفتوحتان", few: "# مفتوحة", many: "# مفتوحة", other: "# مفتوحة" },
    days: { zero: "لا أيام", one: "يوم واحد", two: "يومين", few: "# أيام", many: "# يومًا", other: "# يوم" },
    steps: { zero: "لا خطوات", one: "خطوة واحدة", two: "خطوتان", few: "# خطوات", many: "# خطوة", other: "# خطوة" },
    changes: { zero: "لا تغييرات", one: "تغيير واحد", two: "تغييران", few: "# تغييرات", many: "# تغييرًا", other: "# تغيير" },
  },

  nav: { label: "الصفحات", today: "اليوم", next: "الأيام القادمة", all: "كل المهام", cloth: "القماش", trash: "المهملات", settings: "الإعدادات", projects: "المشاريع", newProject: "مشروع جديد", archived: "المؤرشفة", home: "عن نَوْل", menu: "القائمة", skip: "انتقل إلى المهام", search: "ابحث أو نفّذ أمرًا", more: "المزيد" },

  add: {
    label: "أضف مهمة",
    placeholder: "أرسل التقرير بكرة 4م #العمل ~45د",
    button: "أضف",
    keep: (text) => `اترك «${text}» في العنوان`,
    many: (count) => `أضف ${count}`,
    help: "يمكنك كتابة يوم، أو وقت، أو #مشروع، أو @وسم، أو مدة مثل ~45د، أو ! و!! للأولوية، أو «كل اثنين».",
    noDate: "بلا تاريخ",
    newProject: (name) => `مشروع جديد ${name}`,
    what: "ماذا يمكنني أن أكتب؟",
    added: (title) => `أُضيفت «${title}»`,
    addedMany: (count) => `أُضيفت ${count}`,
  },

  task: {
    complete: (title) => `أنهِ «${title}»`,
    reopen: (title) => `أعد فتح «${title}»`,
    select: "حدّد",
    open: "افتح",
    more: (title) => `المزيد عن «${title}»`,
    tomorrow: "انقل إلى الغد",
    today: "انقل إلى اليوم",
    moveUp: "انقل لأعلى",
    moveDown: "انقل لأسفل",
    delete: "احذف",
    late: (day) => `متأخرة منذ ${day}`,
    waitsFor: (titles) => `تنتظر ${titles}`,
    high: "أولوية عالية",
    urgent: "عاجلة",
    done: (title) => `أُنجزت «${title}»`,
    doneMany: (count) => `أُنجزت ${count}`,
    reopened: (title) => `أُعيد فتح «${title}»`,
    deleted: (title) => `حُذفت «${title}»`,
    deletedMany: (count) => `حُذفت ${count}`,
    moved: (day) => `نُقلت إلى ${day}`,
    drag: "اسحب",
    steps: (done, all) => `${done} من ${all} خطوات`,
    drags: { help: "اضغط المسافة لالتقاط المهمة، ثم الأسهم لتحريكها، ثم المسافة لإفلاتها، أو Escape للإلغاء.", picked: "التُقطت.", over: (place) => `فوق ${place}.`, dropped: "أُفلتت.", cancelled: "أُلغي التحريك." },
  },

  panel: {
    label: "المهمة", close: "أغلق", title: "العنوان", notes: "ملاحظات", notesHint: "روابط أو تفاصيل أو أي شيء ستحتاج إليه",
    project: "المشروع", noProject: "بلا مشروع", due: "الموعد", none: "بلا", today: "اليوم", tomorrow: "غدًا", nextWeek: "بعد أسبوع", pickDay: "اختر يومًا",
    time: "الوقت", estimate: "المدة", estimateCustom: "بالدقائق", priority: "الأولوية", normal: "عادية", high: "عالية", urgent: "عاجلة",
    repeat: "التكرار", never: "لا تتكرر", everyDay: "كل يوم", weekdays: "أيام العمل", everyWeek: "كل أسبوع", everyMonth: "كل شهر",
    tags: "الوسوم", addTag: "أضف وسمًا", removeTag: (tag) => `أزل ${tag}`,
    steps: "الخطوات", addStep: "أضف خطوة",
    waits: "تنتظر", addWait: "اختر مهمة", noWait: "لا توجد مهام مفتوحة أخرى", removeWait: (title) => `لا تنتظر «${title}»`, circleHint: (count) => `المهام التي تنتظر هذه المهمة لا تظهر هنا: ${count}.`,
    history: "السجل", showHistory: "اعرض ما تغيّر", historyLocal: "سجّل الدخول لترى التغييرات من كل أجهزتك.", historyFailed: "عرض السجل يحتاج إلى اتصال.", restoreNotes: "استخدم هذه النسخة",
    created: (when) => `أُضيفت ${when}`, finish: "أنهِ المهمة", reopen: "أعد فتحها",
  },

  field: { title: "العنوان", notes: "الملاحظات", projectId: "المشروع", parentId: "خطوة في", due: "الموعد", time: "الوقت", estimate: "المدة", priority: "الأولوية", repeat: "التكرار", order: "الموضع", doneAt: "الإنجاز", deletedAt: "المهملات", tag: "وسم", after: "تنتظر" },
  change: { set: (field, value) => `${field}: ${value}`, cleared: (field) => `أُزيل: ${field}`, finished: "أُنجزت", reopened: "أُعيد فتحها", deleted: "نُقلت إلى المهملات", restored: "أُعيدت من المهملات", moved: "تغيّر موضعها في القائمة" },

  today: {
    empty: "لا شيء مخطط لليوم",
    emptyHint: "أضف مهمة بالأعلى، أو خذ واحدة من الأيام القادمة.",
    allDone: "أنهيت كل مهام اليوم",
    planned: (used, capacity) => `${used} من ${capacity}`,
    free: (minutes) => `متبقٍّ ${minutes}`,
    over: "لا يتسع لها اليوم",
    overHint: (minutes) => `يزيد اليوم عن طاقته بمقدار ${minutes}.`,
    moveOver: (count) => `انقل ${count} إلى الغد`,
    waiting: "تنتظر شيئًا آخر",
    woven: "نُسج اليوم",
    capacity: "امتلاء اليوم",
    done: "منجز",
  },

  next: { title: "الأيام القادمة", late: "متأخرة", later: "لاحقًا", empty: "فارغ", hint: "اسحب المهمة إلى يوم آخر.", full: "ممتلئ" },

  all: {
    title: "كل المهام", filter: "ابحث بالكلمات", project: "المشروع", tag: "الوسم", any: "الكل", show: "اعرض", open: "المفتوحة", done: "المنجزة",
    sort: "الترتيب", byOrder: "ترتيبي", byDue: "الموعد", byPriority: "الأولوية", byAge: "الأحدث",
    none: "لا توجد مهمة مطابقة", noneHint: "غيّر البحث أو امسحه.", clear: "امسح البحث", empty: "لا مهام بعد",
    selected: (count) => `المحدد: ${count}`, selectNone: "ألغِ التحديد", finish: "أنهِ", move: "انقل إلى", delete: "احذف", noProject: "بلا مشروع",
  },

  project: {
    name: "الاسم", dye: "الصبغة", motif: "النقشة", edit: "عدّل المشروع", save: "احفظ", cancel: "إلغاء", create: "أنشئ المشروع", archive: "أرشف", unarchive: "أعده من الأرشيف", delete: "احذف المشروع",
    deleteTitle: (name) => `أتحذف «${name}»؟`, deleteText: "تبقى مهامه بلا مشروع، وتفقد أشرطتها المنسوجة نقشته.",
    deleted: (name) => `حُذف «${name}»`, archived: (name) => `أُرشف «${name}»`,
    empty: "لا مهام مفتوحة في هذا المشروع", finished: "المنجزة", missing: "هذا المشروع غير موجود", openCount: "مفتوحة", doneCount: "منجزة",
  },

  dyes: { madder: "أحمر الفُوّة", rust: "صدئي", weld: "أصفر", leaf: "أخضر", sky: "سماوي", indigo: "نيلي", rose: "وردي", walnut: "جوزي" },
  motifs: { eye: "العين", teeth: "الأسنان", waves: "الموج", glass: "الساعة الرملية", steps: "الدرج", grain: "الحَب", comb: "المشط", star: "النجمة", fish: "عظم السمكة" },

  cloth: {
    title: "القماش", empty: "لم يُنسج شيء بعد", emptyHint: "أنهِ مهمة ليظهر شريطها هنا.",
    summary: (tasks, days) => `أُنجزت ${tasks} في ${days}.`, best: (day) => `أكثر إنجازك يوم ${day}.`,
    range: "الفترة", ranges: { month: "4 أسابيع", quarter: "12 أسبوعًا", all: "الكل" }, project: "المشروع", allProjects: "كل المشاريع",
    save: "احفظه صورة", asList: "اعرضه قائمة", asCloth: "اعرضه قماشًا", byProject: "حسب المشروع", byWeekday: "حسب أيام الأسبوع",
    band: (title, when) => `${title}، ${when}`, read: "كيف تقرؤه",
    readText: "كل مهمة منجزة شريط واحد. نقشته هي نقشة المشروع، والمهمة التي تستغرق ساعة فأكثر تُنسج مرتين متقابلتين. الخط المربّع بين الأشرطة بداية يوم جديد، والأحدث في الأعلى.",
    noProject: "بلا مشروع",
  },

  trash: { title: "المهملات", empty: "المهملات فارغة", emptyHint: "تبقى المهام المحذوفة هنا إلى أن تزيلها نهائيًا.", restore: "أعدها", forever: "احذف نهائيًا", emptyAll: "أفرغ المهملات", confirmTitle: (count) => `حذف ${count} نهائيًا؟`, confirmText: "ستُزال من كل الأجهزة ومن السجل. لا يمكن التراجع عن ذلك.", restored: (title) => `أُعيدت «${title}»`, cancel: "إلغاء" },

  palette: { label: "ابحث أو نفّذ أمرًا", placeholder: "مهمة أو مشروع أو أمر", none: "لا نتائج", tasks: "المهام", projects: "المشاريع", commands: "الأوامر", undo: "تراجع", redo: "أعد التنفيذ", theme: "بدّل بين الفاتح والداكن", language: "Switch to English", shortcuts: "اختصارات لوحة المفاتيح", signIn: "سجّل الدخول أو أنشئ حسابًا", pause: "اعمل دون اتصال", resume: "اتصل من جديد" },

  shortcuts: {
    title: "اختصارات لوحة المفاتيح", close: "أغلق",
    list: [["N", "أضف مهمة"], ["Ctrl K", "ابحث أو نفّذ أمرًا"], ["J / K", "المهمة التالية أو السابقة"], ["Space", "أنهِ المهمة"], ["Enter", "افتح المهمة"], ["T", "انقل إلى الغد"], ["Alt ↑ / ↓", "حرّكها في القائمة"], ["X", "حدّد"], ["Del", "احذف"], ["Ctrl Z", "تراجع"], ["Ctrl Shift Z", "أعد التنفيذ"], ["G ثم T أو N أو A أو C", "اذهب إلى اليوم أو الأيام القادمة أو كل المهام أو القماش"], ["?", "هذه القائمة"]],
  },

  sync: {
    local: "في هذا المتصفح فقط", localHint: "أنشئ حسابًا لتجد مهامك على كل أجهزتك.", syncing: "تجري المزامنة", synced: "كل شيء محدّث", offline: "لا يوجد اتصال", paused: "تعمل دون اتصال", "signed-out": "سُجّل خروجك", failed: "لم تكتمل المزامنة",
    waiting: (count) => `بانتظار الإرسال: ${count}`, pause: "اعمل دون اتصال", resume: "اتصل من جديد", retry: "حاول مجددًا", signIn: "سجّل الدخول مجددًا",
    notDurable: "هذا المتصفح لا يحفظ البيانات. ستضيع المهام عند إغلاقه.", failedHint: "رفض الخادم أحد التغييرات. مهامك محفوظة في هذا المتصفح.",
  },

  sample: { title: "النَّوْل فارغ", text: "أضف مهمتك الأولى بالأعلى، أو تجوّل مع نموذج جاهز: أربعة مشاريع وخمسة أسابيع من العمل المنجز.", load: "حمّل النموذج", loaded: "النموذج جاهز", notice: "هذه مهام نموذجية للتجربة.", remove: "أزل النموذج", removed: "أُزيل النموذج" },

  auth: {
    create: "أنشئ حسابًا", signIn: "تسجيل الدخول", reset: "نسيت كلمة المرور",
    createIntro: "بالحساب تبقى مهامك واحدة على كل أجهزتك، وتنتقل إليه المهام الموجودة في هذا المتصفح.", signInIntro: "تظهر مهامك هنا فور دخولك.", resetIntro: "نرسل رمزًا إلى بريدك، وبه تختار كلمة مرور جديدة.",
    email: "البريد الإلكتروني", password: "كلمة المرور", newPassword: "كلمة المرور الجديدة", passwordHint: "عشرة أحرف على الأقل. بضع كلمات أسهل حفظًا من الرموز.",
    code: "الرمز المكوّن من ستة أرقام", codeSent: (email) => `إن كان ${email} صالحًا للاستخدام فستصله رسالة فيها رمز.`, codeHint: "الرمز صالح لمدة 10 دقائق.",
    openInbox: "افتح صندوق التجربة", testServer: "هذا خادم تجريبي، ورسائله تصل إلى صندوق تجريبي:", another: "أرسل رمزًا آخر", back: "رجوع",
    submitCreate: "أرسل لي رمزًا", submitCode: "متابعة", submitSignIn: "دخول", submitReset: "أرسل لي رمزًا", show: "أظهر", hide: "أخفِ", haveAccount: "لديّ حساب", noAccount: "أنشئ حسابًا",
    noMail: "هذا الخادم لا يرسل بريدًا، فلا يمكنه إنشاء حسابات. يعمل نَوْل من دون حساب.", welcome: (email) => `دخلت باسم ${email}`, continueWithout: "تابع من دون حساب",
  },

  settings: {
    title: "الإعدادات", day: "يومك", capacity: "ما يتسع له اليوم من عمل", capacityHint: "ينبّهك نَوْل حين يزيد اليوم عن ذلك.", defaultEstimate: "تُحسب المهمة التي بلا مدة بمقدار", weekStart: "يبدأ الأسبوع يوم",
    look: "المظهر", language: "اللغة", theme: "الألوان", themes: { system: "مثل الجهاز", light: "فاتح", dark: "داكن" },
    account: "الحساب", signedInAs: "دخلت باسم", signOut: "تسجيل الخروج", signOutTitle: "أتسجّل الخروج من هذا المتصفح؟", signOutText: "تُزال مهامك من هذا المتصفح وتبقى في حسابك.", signOutUnsent: (count) => `لم يُرسل بعد: ${count}، وستضيع إن خرجت الآن.`,
    devices: "الأجهزة المتصلة بالحساب", thisDevice: "هذا الجهاز", seen: (when) => `آخر ظهور ${when}`, end: "أخرجه",
    password: "كلمة المرور", currentPassword: "كلمة المرور الحالية", changePassword: "غيّر كلمة المرور", passwordChanged: "تغيّرت كلمة المرور، وسُجّل خروج الأجهزة الأخرى.",
    calendar: "التقويم", calendarText: "اشترك في مهامك من تقويم Google أو Outlook أو Apple.", calendarMake: "أنشئ رابطًا", calendarNew: "استبدل الرابط", calendarStop: "أوقفه", calendarOnce: "انسخه الآن، فلن يظهر مرة أخرى. كل من يملكه يستطيع قراءة مهامك المفتوحة.", calendarActive: "يوجد رابط يعمل.", calendarStopped: "لم يعد الرابط يعمل",
    keys: "مفاتيح API", keysText: "لتضيف البرامج مهامك وتقرأها.", keysDocs: "اقرأ توثيق الـ API", keyName: "الاسم", keyScope: "يستطيع", read: "القراءة", write: "القراءة والتعديل", keyMake: "أنشئ مفتاحًا", keyOnce: "انسخ المفتاح الآن، فلن يظهر مرة أخرى.", keyUsed: (when) => `آخر استخدام ${when}`, keyUnused: "لم يُستخدم", keyRemove: "أزل", copy: "انسخ", copied: "نُسخ",
    data: "بياناتك", exportJson: "احفظ كل شيء (JSON)", exportCsv: "احفظ المهام جدولًا (CSV)", import: "افتح ملفًا محفوظًا", imported: (count) => `أُضيفت من الملف ${count}`, importFailed: "هذا ليس ملفًا محفوظًا من نَوْل.",
    deleteAccount: "احذف الحساب", deleteTitle: "أتحذف حسابك؟", deleteText: "يُزال الحساب وكل المهام وسجلها من الخادم ومن هذا المتصفح. لا يمكن التراجع عن ذلك.", deleteButton: "احذف كل شيء", deleted: "حُذف الحساب",
    minutes: "دقيقة", hours: "ساعات", needsConnection: "هذا القسم يحتاج إلى اتصال.",
    noAccount: "مهامك محفوظة في هذا المتصفح فقط. بالحساب تبقى واحدة على كل أجهزتك.",
    columns: ["العنوان", "المشروع", "الموعد", "الوقت", "الدقائق", "الأولوية", "الوسوم", "التكرار", "أُنجزت", "ملاحظات"],
  },

  errors: {
    network: "تعذّر الاتصال بالخادم. حاول بعد قليل.", invalid_input: "راجع البريد وكلمة المرور.", wrong_code: "الرمز خاطئ أو انتهت صلاحيته. بعد خمس محاولات خاطئة تحتاج إلى رمز جديد.", wrong_credentials: "البريد أو كلمة المرور غير صحيحة.", wrong_password: "كلمة المرور الحالية غير صحيحة.",
    account_exists: "صار لهذا البريد حساب. سجّل الدخول بدلًا من ذلك.", too_many_requests: "محاولات كثيرة. انتظر بضع دقائق.", no_mail: "هذا الخادم لا يرسل بريدًا، فلا يمكنه إنشاء حسابات.", signed_out: "سُجّل خروجك. سجّل الدخول مجددًا.", too_many_keys: "الحد الأقصى 20 مفتاحًا. أزل واحدًا أولًا.", other: "لم ينجح ذلك. حاول مجددًا.",
  },

  common: { undo: "تراجع", dismiss: "أغلق", notFound: "هذه الصفحة غير موجودة", notFoundHint: "ربما كان الرابط قديمًا أو فيه خطأ.", toToday: "اذهب إلى اليوم", crash: "تعطّل شيء في هذه الصفحة", crashHint: "مهامك محفوظة. أعد التحميل للمتابعة.", reload: "أعد التحميل", updated: "توجد نسخة جديدة جاهزة.", update: "حدّث" },
};
