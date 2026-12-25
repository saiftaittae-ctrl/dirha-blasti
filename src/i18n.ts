import type {
  DraftStatus,
  DraftType,
  Language,
  LogCategory,
  NavSection,
  Priority,
  TaskCategory,
  TaskStatus,
} from "../shared/types";

export const RTL_LANGUAGES: Language[] = ["ar", "ary"];

export function isRtl(lang: Language): boolean {
  return RTL_LANGUAGES.includes(lang);
}

export interface Translations {
  brandLatin: string;
  brandArabic: string;
  nav: Record<NavSection, string>;
  newChat: string;
  idle: string;
  awaitingApproval: string;
  recording: string;
  transcribing: string;
  speaking: string;
  heroTitle: string;
  heroSubtitle: string;
  composerPlaceholder: string;
  send: string;
  queue: string;
  micStart: string;
  micStop: string;
  voiceReplyOn: string;
  voiceReplyOff: string;
  planPanel: string;
  currentPlan: string;
  noPlan: string;
  requestQueue: string;
  noQueue: string;
  pendingApprovals: string;
  approve: string;
  reject: string;
  approved: string;
  rejected: string;
  pending: string;
  highRisk: string;
  mediumRisk: string;
  sources: string;
  stepsExecuted: string;
  listen: string;
  stopAudio: string;
  copy: string;
  copied: string;
  clearQueue: string;
  remove: string;
  starters: Array<{ title: string; prompt: string; meta: string }>;
  priorities: Record<Priority, string>;
  taskStatuses: Record<TaskStatus, string>;
  taskCategories: Record<TaskCategory, string>;
  draftTypes: Record<DraftType, string>;
  draftStatuses: Record<DraftStatus, string>;
  logCategories: Record<LogCategory, string>;
  // Tasks view
  tasksTitle: string;
  tasksSubtitle: string;
  all: string;
  addTask: string;
  taskTitlePlaceholder: string;
  taskTimePlaceholder: string;
  taskNotesPlaceholder: string;
  save: string;
  cancel: string;
  searchPlaceholder: string;
  noTasks: string;
  completedCount: string;
  openCount: string;
  // Drafts view
  draftsTitle: string;
  draftsSubtitle: string;
  noDrafts: string;
  requestSend: string;
  requestPublish: string;
  recipient: string;
  subject: string;
  delete: string;
  confirmDelete: string;
  saved: string;
  // Automations & Memory
  automationsTitle: string;
  automationsSubtitle: string;
  routinesTab: string;
  memoryTab: string;
  addAutomation: string;
  automationName: string;
  automationSchedule: string;
  automationPrompt: string;
  runNow: string;
  running: string;
  enabled: string;
  paused: string;
  lastRun: string;
  never: string;
  noAutomations: string;
  addMemory: string;
  memoryKey: string;
  memoryValue: string;
  memoryNote: string;
  noMemories: string;
  forget: string;
  // Device view
  deviceTitle: string;
  deviceSubtitle: string;
  permissionsTitle: string;
  settingsTitle: string;
  filesTitle: string;
  appsTitle: string;
  importFiles: string;
  askAgentOrganize: string;
  requestDelete: string;
  pin: string;
  unpin: string;
  mute: string;
  unmute: string;
  permLabels: {
    files: string;
    settings: string;
    apps: string;
    notifications: string;
    autoApproveMemory: string;
  };
  settingLabels: {
    doNotDisturb: string;
    focusMode: string;
    batterySaver: string;
    notificationsEnabled: string;
    autoVoiceReply: string;
  };
  // Logs view
  logsTitle: string;
  logsSubtitle: string;
  exportJson: string;
  noLogs: string;
  // Toast / status
  queuedNotice: string;
  micUnsupported: string;
  micDenied: string;
}

const ar: Translations = {
  brandLatin: "DIRHA BLASTI",
  brandArabic: "ديرها بلاصتي",
  nav: {
    dashboard: "لوحة التحكم",
    chat: "المساعد",
    video: "استوديو الفيديو AI",
    images: "استوديو الصور AI",
    voice: "استوديو الصوت AI",
    games: "مركز الألعاب",
    tasks: "المهام",
    drafts: "المسودات",
    automations: "الأتمتة والذاكرة",
    projects: "مشاريعي",
    device: "مساعد الهاتف",
    logs: "سجل العمليات",
    settings: "الإعدادات",
  },
  newChat: "محادثة جديدة",
  idle: "جاهز للتنفيذ",
  awaitingApproval: "بانتظار موافقتك",
  recording: "يستمع للأمر الصوتي...",
  transcribing: "يحوّل الصوت إلى نص...",
  speaking: "يتحدث الآن...",
  heroTitle: "اطلب ما تريد، وسأنفذه نيابة عنك",
  heroSubtitle:
    "يفهم العربية والدارجة المغربية والفرنسية والإنجليزية — يخطط، يبحث، يدير مهامك، ويكتب مسوداتك بعد موافقتك.",
  composerPlaceholder: "اكتب أمرك هنا... مثلاً: نظم لي نهاري، أو اكتب إيميلاً، أو ابحث عن...",
  send: "تنفيذ",
  queue: "إضافة للقائمة",
  micStart: "أمر صوتي",
  micStop: "إيقاف التسجيل",
  voiceReplyOn: "الرد الصوتي مفعّل",
  voiceReplyOff: "الرد الصوتي متوقف",
  planPanel: "الخطة والقائمة",
  currentPlan: "خطة التنفيذ الحالية",
  noPlan: "تظهر هنا الخطوات عندما تحلل مهمة متعددة المراحل.",
  requestQueue: "قائمة الانتظار حسب الأولوية",
  noQueue: "لا توجد طلبات مؤجلة حالياً.",
  pendingApprovals: "طلبات تنتظر موافقتك",
  approve: "موافقة وتنفيذ",
  reject: "رفض",
  approved: "تمت الموافقة",
  rejected: "تم الرفض",
  pending: "قيد الانتظار",
  highRisk: "عملية حساسة",
  mediumRisk: "يتطلب إذناً",
  sources: "المصادر",
  stepsExecuted: "الخطوات المنفذة",
  listen: "استماع",
  stopAudio: "إيقاف الصوت",
  copy: "نسخ",
  copied: "تم النسخ",
  clearQueue: "مسح القائمة",
  remove: "إزالة",
  starters: [
    {
      title: "نظم لي نهاري",
      prompt: "نظم لي نهاري بناءً على مهامي الحالية وساعات عملي المفضلة، وأضف أي مهام ناقصة.",
      meta: "تخطيط · مهام",
    },
    {
      title: "كتابة إيميل احترافي",
      prompt: "اكتب لي إيميلاً مهنياً لتأجيل اجتماع الغد إلى يوم الخميس على الساعة 11 صباحاً واطلب موافقتي قبل الإرسال.",
      meta: "كتابة · موافقة",
    },
    {
      title: "بحث ذكي وملخص",
      prompt: "ابحث عن أبرز مستجدات الذكاء الاصطناعي هذا الأسبوع ولخصها في 4 نقاط عملية.",
      meta: "بحث في الويب",
    },
    {
      title: "ترتيب ملفاتي غير المصنفة",
      prompt: "راجع ملفاتي غير المصنفة في مساعد الهاتف وصنفها في مجلدات مناسبة.",
      meta: "مساعد الهاتف",
    },
  ],
  priorities: {
    urgent: "عاجل",
    high: "مهم",
    medium: "عادي",
    low: "منخفض",
  },
  taskStatuses: {
    pending: "قيد الانتظار",
    in_progress: "قيد التنفيذ",
    completed: "مكتملة",
  },
  taskCategories: {
    work: "العمل",
    personal: "شخصي",
    health: "الصحة",
    study: "الدراسة",
    finance: "المالية",
    errand: "مشاوير",
  },
  draftTypes: {
    email: "بريد إلكتروني",
    message: "رسالة",
    post: "منشور",
    document: "وثيقة",
  },
  draftStatuses: {
    draft: "مسودة",
    awaiting_approval: "بانتظار الموافقة",
    sent: "مُرسلة",
    published: "منشورة",
  },
  logCategories: {
    request: "طلبات",
    tool: "أدوات",
    search: "بحث",
    approval: "موافقات",
    automation: "أتمتة",
    security: "أمان",
    system: "نظام",
  },
  tasksTitle: "المهام والمواعيد",
  tasksSubtitle: "إدارة الواجبات اليومية، التذكيرات، والمهام المنفذة.",
  all: "الكل",
  addTask: "مهمة جديدة",
  taskTitlePlaceholder: "عنوان المهمة...",
  taskTimePlaceholder: "الوقت (مثلاً 14:30)",
  taskNotesPlaceholder: "ملاحظات اختيارية...",
  save: "حفظ",
  cancel: "إلغاء",
  searchPlaceholder: "بحث...",
  noTasks: "لا توجد مهام مطابقة حالياً.",
  completedCount: "مكتملة",
  openCount: "مفتوحة",
  draftsTitle: "المسودات والكتابة",
  draftsSubtitle: "الرسائل والإيميلات والمنشورات والوثائق المعدّة للمراجعة.",
  noDrafts: "لا توجد مسودات بعد. اطلب من المساعد كتابة رسالة أو وثيقة.",
  requestSend: "طلب موافقة الإرسال",
  requestPublish: "طلب موافقة النشر",
  recipient: "المستلم",
  subject: "الموضوع",
  delete: "حذف",
  confirmDelete: "تأكيد الحذف",
  saved: "تم الحفظ",
  automationsTitle: "الأتمتة والذاكرة",
  automationsSubtitle: "المهام المتكررة في الخلفية والتفضيلات التي تسمح بحفظها.",
  routinesTab: "العمل التلقائي",
  memoryTab: "الذاكرة والتفضيلات",
  addAutomation: "أتمتة جديدة",
  automationName: "اسم الروتين",
  automationSchedule: "التوقيت (مثلاً: يومياً · 09:00)",
  automationPrompt: "الأمر الذي ينفذه المساعد تلقائياً...",
  runNow: "تشغيل الآن",
  running: "جارٍ التشغيل...",
  enabled: "مفعّلة",
  paused: "متوقفة",
  lastRun: "آخر تشغيل",
  never: "لم تعمل بعد",
  noAutomations: "لا توجد مهام تلقائية مضافة.",
  addMemory: "إضافة تفضيل",
  memoryKey: "العنوان (مثلاً: لغة الرد)",
  memoryValue: "القيمة...",
  memoryNote: "لا يُحفظ أي تفضيل دون إذنك، ويمنع النظام تخزين كلمات المرور أو الرموز السرية.",
  noMemories: "الذاكرة فارغة حالياً.",
  forget: "نسيان",
  deviceTitle: "مساعد الهاتف",
  deviceSubtitle: "تنظيم الملفات والتطبيقات والإعدادات وفق الصلاحيات التي تمنحها فقط.",
  permissionsTitle: "صلاحيات المساعد",
  settingsTitle: "إعدادات الجهاز",
  filesTitle: "الملفات",
  appsTitle: "التطبيقات",
  importFiles: "استيراد ملفات للتنظيم",
  askAgentOrganize: "ترتيب تلقائي بالمساعد",
  requestDelete: "طلب حذف",
  pin: "تثبيت",
  unpin: "إلغاء التثبيت",
  mute: "كتم",
  unmute: "إلغاء الكتم",
  permLabels: {
    files: "تنظيم الملفات (الحذف يتطلب موافقة دائماً)",
    settings: "تعديل إعدادات الجهاز",
    apps: "تنظيم مجموعات التطبيقات",
    notifications: "إدارة التنبيهات والتذكيرات",
    autoApproveMemory: "حفظ التفضيلات تلقائياً دون تأكيد",
  },
  settingLabels: {
    doNotDisturb: "عدم الإزعاج",
    focusMode: "وضع التركيز",
    batterySaver: "توفير البطارية",
    notificationsEnabled: "الإشعارات",
    autoVoiceReply: "الرد الصوتي التلقائي",
  },
  logsTitle: "سجل العمليات",
  logsSubtitle: "سجل شفاف لجميع الأوامر، الأدوات المنفذة، الموافقات، وإجراءات الأمان.",
  exportJson: "تصدير JSON",
  noLogs: "لا توجد عمليات مسجلة مطابقة.",
  queuedNotice: "تمت إضافة الطلب إلى قائمة الانتظار حسب الأولوية.",
  micUnsupported: "المتصفح الحالي لا يدعم تسجيل الصوت.",
  micDenied: "تعذر الوصول إلى الميكروفون. يرجى السماح بالصلاحية من المتصفح.",
};

const ary: Translations = {
  ...ar,
  nav: {
    dashboard: "الرئيسية",
    chat: "المساعد",
    video: "استوديو الفيديو AI",
    images: "استوديو الصور AI",
    voice: "استوديو الصوت AI",
    games: "الألعاب",
    tasks: "المهام",
    drafts: "المسودات",
    automations: "الأتمتة والذاكرة",
    projects: "مشاريعي",
    device: "التيليفون",
    logs: "السجل",
    settings: "الإعدادات",
  },
  newChat: "هضرة جديدة",
  idle: "واجد نخدم",
  awaitingApproval: "كيتسنى الموافقة ديالك",
  recording: "كنسمع ليك...",
  transcribing: "كنحوّل الصوت لكتابة...",
  speaking: "كيهضر دابا...",
  heroTitle: "گوليا شنو باغي، وأنا نديرها بلاصتك",
  heroSubtitle:
    "كيفهم العربية والدارجة والفرونسي واللونغلي — كينظم ليك نهارك، كيقلب فالويب، وكيكتب ليك بموافقتك.",
  composerPlaceholder: "كتب ليا هنا... مثلاً: نظم لي نهاري، كتب إيميل، ولا رتب الفيشيات...",
  send: "صيفط",
  queue: "زيد فاللائحة",
  approve: "وافق ونفّذ",
  reject: "لا، رفض",
  starters: [
    {
      title: "نظم لي نهاري",
      prompt: "نظم لي نهاري على حساب المهام لي عندي وسوايع الخدمة ديالي، وزيد أي حاجة ناقصة.",
      meta: "تنظيم · مهام",
    },
    {
      title: "كتب ليا إيميل",
      prompt: "كتب ليا إيميل زوين ومهني نأجل بيه الاجتماع ديال غدا للخميس مع 11 وطلب موافقتي قبل ما تصيفطو.",
      meta: "كتابة · موافقة",
    },
    {
      title: "قلّب ليا على الجديد",
      prompt: "قلب ليا على آخر أخبار الذكاء الاصطناعي هاد السيمانة ولخصهم فـ 4 نقط ساهلين.",
      meta: "بحث فالويب",
    },
    {
      title: "رتّب ليا الفيشيات",
      prompt: "شوف الفيشيات لي مامرتبينش عندي وحط كل واحد فالدوسي المناسب.",
      meta: "التيليفون",
    },
  ],
  queuedNotice: "زدت الطلب فاللائحة على حساب الأولوية.",
};

const fr: Translations = {
  brandLatin: "DIRHA BLASTI",
  brandArabic: "ديرها بلاصتي",
  nav: {
    dashboard: "Tableau de bord",
    chat: "Assistant",
    video: "Studio Vidéo IA",
    images: "Studio Images IA",
    voice: "Studio Audio IA",
    games: "Centre de Jeux",
    tasks: "Tâches",
    drafts: "Brouillons",
    automations: "Automatisations",
    projects: "Mes Projets",
    device: "Téléphone",
    logs: "Journal",
    settings: "Paramètres",
  },
  newChat: "Nouvelle discussion",
  idle: "Prêt à agir",
  awaitingApproval: "Approbation requise",
  recording: "Écoute vocale...",
  transcribing: "Transcription...",
  speaking: "Lecture audio...",
  heroTitle: "Demandez, je m'en occupe à votre place",
  heroSubtitle:
    "Comprend l'arabe, la darija marocaine, le français et l'anglais — planifie, recherche, rédige et exécute avec votre accord.",
  composerPlaceholder: "Écrivez votre commande... ex : Organise ma journée, rédige un e-mail...",
  send: "Exécuter",
  queue: "Mettre en file",
  micStart: "Commande vocale",
  micStop: "Arrêter l'enregistrement",
  voiceReplyOn: "Réponse vocale active",
  voiceReplyOff: "Réponse vocale coupée",
  planPanel: "Plan & File",
  currentPlan: "Plan d'exécution",
  noPlan: "Les étapes apparaîtront ici pour les tâches complexes.",
  requestQueue: "File prioritaire",
  noQueue: "Aucune demande en attente.",
  pendingApprovals: "En attente d'approbation",
  approve: "Approuver",
  reject: "Refuser",
  approved: "Approuvé",
  rejected: "Refusé",
  pending: "En attente",
  highRisk: "Action sensible",
  mediumRisk: "Permission requise",
  sources: "Sources",
  stepsExecuted: "Étapes exécutées",
  listen: "Écouter",
  stopAudio: "Arrêter",
  copy: "Copier",
  copied: "Copié",
  clearQueue: "Vider",
  remove: "Retirer",
  starters: [
    {
      title: "Organise ma journée",
      prompt: "Organise ma journée selon mes tâches en cours et mes horaires préférés, et ajoute les tâches manquantes.",
      meta: "Plan · Tâches",
    },
    {
      title: "Rédiger un e-mail",
      prompt: "Rédige un e-mail professionnel pour reporter la réunion de demain à jeudi 11h et demande mon accord avant envoi.",
      meta: "Rédaction · Accord",
    },
    {
      title: "Recherche web rapide",
      prompt: "Recherche les dernières actualités majeures sur l'IA cette semaine et résume-les en 4 points.",
      meta: "Recherche web",
    },
    {
      title: "Ranger mes fichiers",
      prompt: "Vérifie mes fichiers non classés dans l'assistant téléphone et déplace-les dans des dossiers adaptés.",
      meta: "Téléphone",
    },
  ],
  priorities: { urgent: "Urgent", high: "Élevée", medium: "Normale", low: "Basse" },
  taskStatuses: { pending: "À faire", in_progress: "En cours", completed: "Terminée" },
  taskCategories: {
    work: "Travail",
    personal: "Personnel",
    health: "Santé",
    study: "Études",
    finance: "Finance",
    errand: "Courses",
  },
  draftTypes: { email: "E-mail", message: "Message", post: "Publication", document: "Document" },
  draftStatuses: {
    draft: "Brouillon",
    awaiting_approval: "En attente",
    sent: "Envoyé",
    published: "Publié",
  },
  logCategories: {
    request: "Demandes",
    tool: "Outils",
    search: "Recherche",
    approval: "Accords",
    automation: "Routines",
    security: "Sécurité",
    system: "Système",
  },
  tasksTitle: "Tâches et rendez-vous",
  tasksSubtitle: "Suivez vos priorités quotidiennes, rappels et tâches terminées.",
  all: "Tout",
  addTask: "Nouvelle tâche",
  taskTitlePlaceholder: "Titre de la tâche...",
  taskTimePlaceholder: "Heure (ex: 14:30)",
  taskNotesPlaceholder: "Notes optionnelles...",
  save: "Enregistrer",
  cancel: "Annuler",
  searchPlaceholder: "Rechercher...",
  noTasks: "Aucune tâche correspondante.",
  completedCount: "terminées",
  openCount: "ouvertes",
  draftsTitle: "Brouillons et rédaction",
  draftsSubtitle: "E-mails, messages, publications et documents prêts à relire.",
  noDrafts: "Aucun brouillon pour l'instant.",
  requestSend: "Demander l'envoi",
  requestPublish: "Demander la publication",
  recipient: "Destinataire",
  subject: "Objet",
  delete: "Supprimer",
  confirmDelete: "Confirmer",
  saved: "Enregistré",
  automationsTitle: "Automatisations et mémoire",
  automationsSubtitle: "Tâches récurrentes en arrière-plan et préférences autorisées.",
  routinesTab: "Routines",
  memoryTab: "Mémoire",
  addAutomation: "Nouvelle routine",
  automationName: "Nom de la routine",
  automationSchedule: "Fréquence (ex: Tous les jours · 09:00)",
  automationPrompt: "Instruction exécutée automatiquement...",
  runNow: "Lancer",
  running: "Exécution...",
  enabled: "Active",
  paused: "En pause",
  lastRun: "Dernier lancement",
  never: "Jamais",
  noAutomations: "Aucune routine configurée.",
  addMemory: "Ajouter une préférence",
  memoryKey: "Clé (ex: Langue)",
  memoryValue: "Valeur...",
  memoryNote: "Aucune préférence n'est enregistrée sans votre accord. Les mots de passe sont bloqués.",
  noMemories: "Aucune préférence enregistrée.",
  forget: "Oublier",
  deviceTitle: "Assistant téléphone",
  deviceSubtitle: "Organisez fichiers, applications et réglages selon vos permissions.",
  permissionsTitle: "Permissions",
  settingsTitle: "Réglages",
  filesTitle: "Fichiers",
  appsTitle: "Applications",
  importFiles: "Importer des fichiers",
  askAgentOrganize: "Classer avec l'assistant",
  requestDelete: "Demander suppression",
  pin: "Épingler",
  unpin: "Détacher",
  mute: "Muet",
  unmute: "Activer",
  permLabels: {
    files: "Gérer les fichiers (suppression toujours approuvée)",
    settings: "Modifier les réglages",
    apps: "Organiser les applications",
    notifications: "Gérer les alertes",
    autoApproveMemory: "Enregistrer les préférences sans confirmation",
  },
  settingLabels: {
    doNotDisturb: "Ne pas déranger",
    focusMode: "Mode concentration",
    batterySaver: "Économie d'énergie",
    notificationsEnabled: "Notifications",
    autoVoiceReply: "Réponse vocale auto",
  },
  logsTitle: "Journal d'activité",
  logsSubtitle: "Historique complet des demandes, outils, accords et événements de sécurité.",
  exportJson: "Exporter JSON",
  noLogs: "Aucune entrée correspondante.",
  queuedNotice: "Demande ajoutée à la file prioritaire.",
  micUnsupported: "L'enregistrement audio n'est pas supporté par ce navigateur.",
  micDenied: "Accès au microphone refusé.",
};

const en: Translations = {
  brandLatin: "DIRHA BLASTI",
  brandArabic: "ديرها بلاصتي",
  nav: {
    dashboard: "Dashboard",
    chat: "Assistant",
    video: "AI Video Studio",
    images: "AI Image Studio",
    voice: "AI Voice Studio",
    games: "Games Center",
    tasks: "Tasks",
    drafts: "Drafts",
    automations: "Automations",
    projects: "My Projects",
    device: "Phone Helper",
    logs: "Activity Log",
    settings: "Settings",
  },
  newChat: "New chat",
  idle: "Ready",
  awaitingApproval: "Approval needed",
  recording: "Listening...",
  transcribing: "Transcribing audio...",
  speaking: "Speaking...",
  heroTitle: "Ask once, I will get it done",
  heroSubtitle:
    "Understands Arabic, Moroccan Darija, French, and English — plans, searches, manages tasks, and drafts with your approval.",
  composerPlaceholder: "Type a command... e.g. Organize my day, draft an email, search the web...",
  send: "Run",
  queue: "Add to queue",
  micStart: "Voice command",
  micStop: "Stop recording",
  voiceReplyOn: "Voice reply on",
  voiceReplyOff: "Voice reply off",
  planPanel: "Plan & Queue",
  currentPlan: "Execution plan",
  noPlan: "Steps appear here when running multi-step requests.",
  requestQueue: "Priority queue",
  noQueue: "No queued requests.",
  pendingApprovals: "Awaiting your approval",
  approve: "Approve & run",
  reject: "Reject",
  approved: "Approved",
  rejected: "Rejected",
  pending: "Pending",
  highRisk: "Sensitive action",
  mediumRisk: "Needs permission",
  sources: "Sources",
  stepsExecuted: "Executed steps",
  listen: "Listen",
  stopAudio: "Stop audio",
  copy: "Copy",
  copied: "Copied",
  clearQueue: "Clear",
  remove: "Remove",
  starters: [
    {
      title: "Organize my day",
      prompt: "Organize my day based on my open tasks and preferred work hours, and add any missing blocks.",
      meta: "Plan · Tasks",
    },
    {
      title: "Draft an email",
      prompt: "Draft a professional email moving tomorrow's meeting to Thursday at 11 AM and ask my approval before sending.",
      meta: "Writing · Approval",
    },
    {
      title: "Search & summarize",
      prompt: "Search for the biggest AI updates this week and summarize them into 4 concise points.",
      meta: "Web search",
    },
    {
      title: "Sort unsorted files",
      prompt: "Review my unsorted files in Phone Helper and move them into fitting folders.",
      meta: "Phone Helper",
    },
  ],
  priorities: { urgent: "Urgent", high: "High", medium: "Medium", low: "Low" },
  taskStatuses: { pending: "Pending", in_progress: "In progress", completed: "Completed" },
  taskCategories: {
    work: "Work",
    personal: "Personal",
    health: "Health",
    study: "Study",
    finance: "Finance",
    errand: "Errands",
  },
  draftTypes: { email: "Email", message: "Message", post: "Post", document: "Document" },
  draftStatuses: {
    draft: "Draft",
    awaiting_approval: "Awaiting approval",
    sent: "Sent",
    published: "Published",
  },
  logCategories: {
    request: "Requests",
    tool: "Tools",
    search: "Search",
    approval: "Approvals",
    automation: "Automations",
    security: "Security",
    system: "System",
  },
  tasksTitle: "Tasks & Schedule",
  tasksSubtitle: "Manage daily priorities, reminders, and completed tasks.",
  all: "All",
  addTask: "New task",
  taskTitlePlaceholder: "Task title...",
  taskTimePlaceholder: "Time (e.g. 14:30)",
  taskNotesPlaceholder: "Optional notes...",
  save: "Save",
  cancel: "Cancel",
  searchPlaceholder: "Search...",
  noTasks: "No matching tasks.",
  completedCount: "completed",
  openCount: "open",
  draftsTitle: "Drafts & Writing",
  draftsSubtitle: "Emails, messages, posts, and documents ready for review.",
  noDrafts: "No drafts yet. Ask the assistant to write something.",
  requestSend: "Request send",
  requestPublish: "Request publish",
  recipient: "Recipient",
  subject: "Subject",
  delete: "Delete",
  confirmDelete: "Confirm",
  saved: "Saved",
  automationsTitle: "Automations & Memory",
  automationsSubtitle: "Recurring background routines and preferences you allow saving.",
  routinesTab: "Automations",
  memoryTab: "Memory",
  addAutomation: "New automation",
  automationName: "Routine name",
  automationSchedule: "Schedule (e.g. Daily · 09:00)",
  automationPrompt: "Instruction to run automatically...",
  runNow: "Run now",
  running: "Running...",
  enabled: "Enabled",
  paused: "Paused",
  lastRun: "Last run",
  never: "Never",
  noAutomations: "No automations configured.",
  addMemory: "Add preference",
  memoryKey: "Label (e.g. Language)",
  memoryValue: "Value...",
  memoryNote: "Nothing is saved without your permission. Passwords and secrets are blocked.",
  noMemories: "Memory is empty.",
  forget: "Forget",
  deviceTitle: "Phone Helper",
  deviceSubtitle: "Organize files, apps, and settings within the permissions you grant.",
  permissionsTitle: "Permissions",
  settingsTitle: "Device settings",
  filesTitle: "Files",
  appsTitle: "Apps",
  importFiles: "Import files to organize",
  askAgentOrganize: "Auto-organize with AI",
  requestDelete: "Request delete",
  pin: "Pin",
  unpin: "Unpin",
  mute: "Mute",
  unmute: "Unmute",
  permLabels: {
    files: "Organize files (deletion always requires approval)",
    settings: "Change device settings",
    apps: "Organize app groups",
    notifications: "Manage reminders and alerts",
    autoApproveMemory: "Save preferences without confirmation",
  },
  settingLabels: {
    doNotDisturb: "Do Not Disturb",
    focusMode: "Focus Mode",
    batterySaver: "Battery Saver",
    notificationsEnabled: "Notifications",
    autoVoiceReply: "Auto voice reply",
  },
  logsTitle: "Activity Log",
  logsSubtitle: "Full audit trail of requests, tool actions, approvals, and security events.",
  exportJson: "Export JSON",
  noLogs: "No matching entries.",
  queuedNotice: "Added to priority queue.",
  micUnsupported: "Audio recording is not supported in this browser.",
  micDenied: "Microphone permission was denied.",
};

export const DICTIONARY: Record<Language, Translations> = { ar, ary, fr, en };

export function formatTime(iso: string, lang: Language): string {
  try {
    const locale = lang === "fr" ? "fr-FR" : lang === "en" ? "en-US" : "ar-MA";
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function formatDateTime(iso: string, lang: Language): string {
  try {
    const locale = lang === "fr" ? "fr-FR" : lang === "en" ? "en-US" : "ar-MA";
    return new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
