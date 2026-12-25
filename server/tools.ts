import type {
  AgentEvent,
  DraftType,
  PlanStep,
  Priority,
  TaskCategory,
  TaskStatus,
} from "../shared/types.ts";
import {
  addLog,
  containsSensitiveSecret,
  createApproval,
  createAutomation,
  createDraft,
  createTask,
  deleteMemoryById,
  getState,
  makeId,
  saveMemory,
  setActivePlan,
  updateAutomation,
  updateDeviceApp,
  updateDeviceFile,
  updateDraft,
  updateSettings,
  updateTask,
} from "./store.ts";

export const FUNCTION_TOOLS = [
  {
    type: "function" as const,
    name: "set_execution_plan",
    description:
      "Create or update the step-by-step execution plan for a multi-step user request (such as organizing their day, researching and drafting, or managing files). Call this first for any non-trivial request.",
    parameters: {
      type: "object",
      properties: {
        steps: {
          type: "array",
          description: "Ordered list of concise, user-facing steps in the user's language.",
          items: {
            type: "object",
            properties: {
              title: { type: "string", description: "Short clear description of the step." },
              status: {
                type: "string",
                enum: ["pending", "running", "done", "awaiting_approval"],
              },
            },
            required: ["title", "status"],
          },
        },
      },
      required: ["steps"],
    },
  },
  {
    type: "function" as const,
    name: "manage_tasks",
    description:
      "List, create, update, complete, or request deletion of tasks, appointments, and reminders. Deleting a task always requires user approval.",
    parameters: {
      type: "object",
      properties: {
        operation: {
          type: "string",
          enum: ["list", "create", "update", "complete", "delete"],
        },
        taskId: { type: "string", description: "Required for update, complete, delete." },
        title: { type: "string", description: "Task title." },
        dueTime: { type: "string", description: "Time or date label, e.g. '10:00' or 'غداً 15:00'." },
        category: {
          type: "string",
          enum: ["work", "personal", "health", "study", "finance", "errand"],
        },
        priority: {
          type: "string",
          enum: ["urgent", "high", "medium", "low"],
        },
        status: {
          type: "string",
          enum: ["pending", "in_progress", "completed"],
        },
        notes: { type: "string", description: "Optional short notes." },
      },
      required: ["operation"],
    },
  },
  {
    type: "function" as const,
    name: "create_writing_draft",
    description:
      "Compose and save a draft email, message, social media post, or structured document. Does not send or publish automatically.",
    parameters: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["email", "message", "post", "document"] },
        title: { type: "string", description: "Short descriptive title for the draft." },
        recipient: { type: "string", description: "Optional recipient name or address." },
        subject: { type: "string", description: "Optional subject line for emails." },
        body: { type: "string", description: "Full polished content." },
        language: { type: "string", description: "Language code: ar, ary, fr, or en." },
      },
      required: ["type", "title", "body"],
    },
  },
  {
    type: "function" as const,
    name: "request_send_or_publish",
    description:
      "Submit an existing draft for explicit user approval before sending an email/message or publishing a post. NEVER send or publish without calling this.",
    parameters: {
      type: "object",
      properties: {
        draftId: { type: "string", description: "ID of the draft created by create_writing_draft." },
        summary: {
          type: "string",
          description: "Clear summary shown to the user before they approve (who, what, where).",
        },
      },
      required: ["draftId", "summary"],
    },
  },
  {
    type: "function" as const,
    name: "manage_memory",
    description:
      "List, save, or forget learned user preferences. NEVER store passwords, PINs, OTPs, or secrets. Saving a new preference asks for user approval unless autoApproveMemory is enabled.",
    parameters: {
      type: "object",
      properties: {
        operation: { type: "string", enum: ["list", "save", "forget"] },
        key: { type: "string", description: "Short preference label, e.g. 'لغة المراسلات'." },
        value: { type: "string", description: "The preference value." },
        category: { type: "string", description: "e.g. communication, schedule, work, general." },
        memoryId: { type: "string", description: "Required for forget." },
      },
      required: ["operation"],
    },
  },
  {
    type: "function" as const,
    name: "manage_automations",
    description:
      "List, create, toggle (enable/disable), or request deletion of recurring background automations.",
    parameters: {
      type: "object",
      properties: {
        operation: { type: "string", enum: ["list", "create", "toggle", "delete"] },
        automationId: { type: "string" },
        name: { type: "string" },
        description: { type: "string" },
        schedule: { type: "string", description: "Human readable schedule, e.g. 'يومياً · 08:30'." },
        intervalMinutes: { type: "number", description: "Interval in minutes (minimum 5)." },
        prompt: { type: "string", description: "Instruction the agent runs automatically." },
        enabled: { type: "boolean" },
      },
      required: ["operation"],
    },
  },
  {
    type: "function" as const,
    name: "manage_device_files",
    description:
      "List, organize into a folder, rename, or request deletion of workspace/device files. Respects user file permission. Deletion always requires user approval.",
    parameters: {
      type: "object",
      properties: {
        operation: { type: "string", enum: ["list", "move", "rename", "delete"] },
        fileId: { type: "string" },
        folder: { type: "string", description: "Target folder name for move." },
        newName: { type: "string", description: "New filename for rename." },
      },
      required: ["operation"],
    },
  },
  {
    type: "function" as const,
    name: "manage_device_apps_and_settings",
    description:
      "Inspect or update device settings (doNotDisturb, focusMode, batterySaver, notificationsEnabled, autoVoiceReply) and organize apps (group, pinned, muted). Respects permissions.",
    parameters: {
      type: "object",
      properties: {
        operation: { type: "string", enum: ["get", "update_settings", "update_app"] },
        doNotDisturb: { type: "boolean" },
        focusMode: { type: "boolean" },
        batterySaver: { type: "boolean" },
        notificationsEnabled: { type: "boolean" },
        autoVoiceReply: { type: "boolean" },
        appId: { type: "string" },
        group: { type: "string" },
        pinned: { type: "boolean" },
        muted: { type: "boolean" },
      },
      required: ["operation"],
    },
  },
  {
    type: "function" as const,
    name: "queue_followup_request",
    description:
      "When the user asks for several separate independent goals at once, enqueue secondary requests with an assigned priority so they execute right after the current goal.",
    parameters: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "The queued instruction." },
        priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
      },
      required: ["prompt", "priority"],
    },
  },
];

export const AGENT_TOOLS = [{ type: "google_search" as const }, ...FUNCTION_TOOLS];

export interface ToolExecutionContext {
  emit: (event: AgentEvent) => void;
  approvalIds: string[];
  currentPlan: PlanStep[];
}

export function getToolDisplayLabel(name: string): string {
  switch (name) {
    case "set_execution_plan":
      return "إعداد خطة التنفيذ";
    case "manage_tasks":
      return "إدارة المهام والمواعيد";
    case "create_writing_draft":
      return "صياغة مسودة";
    case "request_send_or_publish":
      return "طلب موافقة الإرسال أو النشر";
    case "manage_memory":
      return "الذاكرة والتفضيلات";
    case "manage_automations":
      return "الأتمتة التلقائية";
    case "manage_device_files":
      return "تنظيم الملفات";
    case "manage_device_apps_and_settings":
      return "التطبيقات وإعدادات الهاتف";
    case "queue_followup_request":
      return "ترتيب طلب في قائمة الانتظار";
    default:
      return name;
  }
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolExecutionContext
): Promise<{ output: Record<string, unknown>; status: "done" | "awaiting_approval" | "error"; summary: string }> {
  const state = getState();

  try {
    switch (name) {
      case "set_execution_plan": {
        const rawSteps = Array.isArray(args.steps) ? args.steps : [];
        const steps: PlanStep[] = rawSteps
          .map((s): PlanStep | null => {
            if (typeof s === "string" && s.trim()) {
              return { id: makeId("stp"), title: s.trim(), status: "running" };
            }
            if (s && typeof s === "object" && typeof (s as { title?: unknown }).title === "string") {
              const obj = s as { title: string; status?: PlanStep["status"] };
              const title = obj.title.trim();
              if (!title) return null;
              return {
                id: makeId("stp"),
                title,
                status:
                  obj.status && ["pending", "running", "done", "awaiting_approval"].includes(obj.status)
                    ? obj.status
                    : "pending",
              };
            }
            return null;
          })
          .filter((s): s is PlanStep => s !== null)
          .slice(0, 12);
        ctx.currentPlan.splice(0, ctx.currentPlan.length, ...steps);
        setActivePlan(steps);
        ctx.emit({ type: "plan", steps });
        addLog("tool", "خطة تنفيذ جديدة", `تم إعداد خطة من ${steps.length} خطوات.`, "info");
        return {
          output: { ok: true, stepCount: steps.length },
          status: "done",
          summary: `${steps.length} خطوات`,
        };
      }

      case "manage_tasks": {
        const op = String(args.operation ?? "list");
        if (op === "list") {
          return {
            output: { tasks: state.tasks },
            status: "done",
            summary: `${state.tasks.length} مهمة`,
          };
        }
        if (op === "create") {
          const title = String(args.title ?? "").trim();
          if (!title) {
            return { output: { error: "Missing title" }, status: "error", summary: "عنوان ناقص" };
          }
          const task = createTask({
            title,
            dueTime: typeof args.dueTime === "string" ? args.dueTime : undefined,
            category: (args.category as TaskCategory) || "personal",
            priority: (args.priority as Priority) || "medium",
            notes: typeof args.notes === "string" ? args.notes : undefined,
            status: "pending",
          });
          addLog("tool", "إنشاء مهمة", task.title, "success");
          return {
            output: { ok: true, task },
            status: "done",
            summary: task.title,
          };
        }
        if (op === "update" || op === "complete") {
          const taskId = String(args.taskId ?? "");
          const patch: Partial<{
            title: string;
            dueTime: string;
            category: TaskCategory;
            priority: Priority;
            status: TaskStatus;
            notes: string;
          }> = {};
          if (typeof args.title === "string") patch.title = args.title;
          if (typeof args.dueTime === "string") patch.dueTime = args.dueTime;
          if (typeof args.category === "string") patch.category = args.category as TaskCategory;
          if (typeof args.priority === "string") patch.priority = args.priority as Priority;
          if (typeof args.notes === "string") patch.notes = args.notes;
          if (op === "complete") patch.status = "completed";
          else if (typeof args.status === "string") patch.status = args.status as TaskStatus;

          const updated = updateTask(taskId, patch);
          if (!updated) {
            return { output: { error: "Task not found" }, status: "error", summary: "لم يتم العثور على المهمة" };
          }
          addLog("tool", op === "complete" ? "إكمال مهمة" : "تحديث مهمة", updated.title, "success");
          return { output: { ok: true, task: updated }, status: "done", summary: updated.title };
        }
        if (op === "delete") {
          const taskId = String(args.taskId ?? "");
          const target = state.tasks.find((t) => t.id === taskId);
          if (!target) {
            return { output: { error: "Task not found" }, status: "error", summary: "المهمة غير موجودة" };
          }
          const approval = createApproval({
            actionType: "delete_task",
            title: `حذف المهمة: ${target.title}`,
            summary: `سيتم حذف المهمة «${target.title}» نهائياً بعد موافقتك.`,
            riskLevel: "high",
            payload: { taskId: target.id },
          });
          ctx.approvalIds.push(approval.id);
          ctx.emit({ type: "approval_required", approval });
          return {
            output: { status: "awaiting_user_approval", approvalId: approval.id, taskTitle: target.title },
            status: "awaiting_approval",
            summary: "بانتظار موافقة الحذف",
          };
        }
        return { output: { error: "Unsupported operation" }, status: "error", summary: "عملية غير مدعومة" };
      }

      case "create_writing_draft": {
        const type = (["email", "message", "post", "document"].includes(String(args.type))
          ? args.type
          : "document") as DraftType;
        const title = String(args.title ?? "مسودة جديدة").trim();
        const body = String(args.body ?? "");
        const draft = createDraft({
          type,
          title,
          recipient: typeof args.recipient === "string" ? args.recipient : undefined,
          subject: typeof args.subject === "string" ? args.subject : undefined,
          body,
          language: typeof args.language === "string" ? args.language : "ar",
        });
        addLog("tool", "حفظ مسودة جديدة", `${draft.title} (${draft.type})`, "success");
        return { output: { ok: true, draft }, status: "done", summary: draft.title };
      }

      case "request_send_or_publish": {
        const draftId = String(args.draftId ?? "");
        const draft = state.drafts.find((d) => d.id === draftId);
        if (!draft) {
          return { output: { error: "Draft not found" }, status: "error", summary: "المسودة غير موجودة" };
        }
        const actionType =
          draft.type === "email"
            ? "send_email"
            : draft.type === "post"
            ? "publish_post"
            : "send_message";
        updateDraft(draft.id, { status: "awaiting_approval" });
        const summary =
          typeof args.summary === "string" && args.summary.trim()
            ? args.summary.trim()
            : `اعتماد ${draft.type === "post" ? "نشر" : "إرسال"} «${draft.title}»${
                draft.recipient ? ` إلى ${draft.recipient}` : ""
              }.`;
        const approval = createApproval({
          actionType,
          title:
            actionType === "publish_post"
              ? `نشر: ${draft.title}`
              : actionType === "send_email"
              ? `إرسال إيميل: ${draft.title}`
              : `إرسال رسالة: ${draft.title}`,
          summary,
          riskLevel: "high",
          payload: { draftId: draft.id, recipient: draft.recipient, type: draft.type },
        });
        ctx.approvalIds.push(approval.id);
        ctx.emit({ type: "approval_required", approval });
        return {
          output: { status: "awaiting_user_approval", approvalId: approval.id, draftId: draft.id },
          status: "awaiting_approval",
          summary: "بانتظار موافقة الإرسال",
        };
      }

      case "manage_memory": {
        const op = String(args.operation ?? "list");
        if (op === "list") {
          return {
            output: { memories: state.memories },
            status: "done",
            summary: `${state.memories.length} تفضيلات`,
          };
        }
        if (op === "forget") {
          const id = String(args.memoryId ?? "");
          const ok = deleteMemoryById(id);
          if (ok) addLog("tool", "حذف تفضيل من الذاكرة", id, "info");
          return {
            output: { ok },
            status: ok ? "done" : "error",
            summary: ok ? "تم الحذف" : "غير موجود",
          };
        }
        if (op === "save") {
          const key = String(args.key ?? "").trim();
          const value = String(args.value ?? "").trim();
          const category = String(args.category ?? "general");
          if (!key || !value) {
            return { output: { error: "Missing key or value" }, status: "error", summary: "بيانات ناقصة" };
          }
          if (containsSensitiveSecret(`${key} ${value}`)) {
            addLog("security", "حظر حفظ بيانات حساسة", "تم رفض تخزين معلومات تشبه كلمة مرور أو رمز سري.", "warning");
            return {
              output: { blocked: true, reason: "Sensitive credentials cannot be saved in memory." },
              status: "error",
              summary: "محظور أمنياً",
            };
          }
          if (state.permissions.autoApproveMemory) {
            const mem = saveMemory(key, value, category);
            addLog("tool", "حفظ تفضيل", `${mem.key}: ${mem.value}`, "success");
            return { output: { ok: true, memory: mem }, status: "done", summary: mem.key };
          }
          const approval = createApproval({
            actionType: "save_memory",
            title: `حفظ تفضيل: ${key}`,
            summary: `هل تسمح لي بتذكر «${key}: ${value}» لاستخدامه لاحقاً؟`,
            riskLevel: "medium",
            payload: { key, value, category },
          });
          ctx.approvalIds.push(approval.id);
          ctx.emit({ type: "approval_required", approval });
          return {
            output: { status: "awaiting_user_approval", approvalId: approval.id, key, value },
            status: "awaiting_approval",
            summary: "بانتظار إذن الحفظ",
          };
        }
        return { output: { error: "Unsupported operation" }, status: "error", summary: "عملية غير مدعومة" };
      }

      case "manage_automations": {
        const op = String(args.operation ?? "list");
        if (op === "list") {
          return {
            output: { automations: state.automations },
            status: "done",
            summary: `${state.automations.length} أتمتة`,
          };
        }
        if (op === "create") {
          const item = createAutomation({
            name: String(args.name ?? "مهمة تلقائية"),
            description: String(args.description ?? ""),
            schedule: String(args.schedule ?? "يومياً"),
            intervalMinutes: Number(args.intervalMinutes ?? 1440),
            prompt: String(args.prompt ?? ""),
            enabled: Boolean(args.enabled ?? false),
          });
          addLog("automation", "إنشاء أتمتة جديدة", item.name, "success");
          return { output: { ok: true, automation: item }, status: "done", summary: item.name };
        }
        if (op === "toggle") {
          const id = String(args.automationId ?? "");
          const existing = state.automations.find((a) => a.id === id);
          if (!existing) {
            return { output: { error: "Automation not found" }, status: "error", summary: "غير موجودة" };
          }
          const next = args.enabled !== undefined ? Boolean(args.enabled) : !existing.enabled;
          const updated = updateAutomation(id, { enabled: next });
          addLog("automation", next ? "تفعيل أتمتة" : "إيقاف أتمتة", existing.name, "info");
          return { output: { ok: true, automation: updated }, status: "done", summary: next ? "مفعّلة" : "متوقفة" };
        }
        if (op === "delete") {
          const id = String(args.automationId ?? "");
          const existing = state.automations.find((a) => a.id === id);
          if (!existing) {
            return { output: { error: "Automation not found" }, status: "error", summary: "غير موجودة" };
          }
          const approval = createApproval({
            actionType: "delete_automation",
            title: `حذف الأتمتة: ${existing.name}`,
            summary: `سيتم حذف المهمة التلقائية «${existing.name}» بعد موافقتك.`,
            riskLevel: "medium",
            payload: { automationId: existing.id },
          });
          ctx.approvalIds.push(approval.id);
          ctx.emit({ type: "approval_required", approval });
          return {
            output: { status: "awaiting_user_approval", approvalId: approval.id },
            status: "awaiting_approval",
            summary: "بانتظار موافقة الحذف",
          };
        }
        return { output: { error: "Unsupported operation" }, status: "error", summary: "عملية غير مدعومة" };
      }

      case "manage_device_files": {
        if (!state.permissions.files) {
          addLog("security", "صلاحية الملفات مغلقة", "تم رفض وصول المساعد للملفات لأن المستخدم أوقف الصلاحية.", "warning");
          return {
            output: { error: "Permission denied: files access is disabled by the user." },
            status: "error",
            summary: "الصلاحية مغلقة",
          };
        }
        const op = String(args.operation ?? "list");
        if (op === "list") {
          return {
            output: { files: state.files },
            status: "done",
            summary: `${state.files.length} ملفات`,
          };
        }
        if (op === "move") {
          const updated = updateDeviceFile(String(args.fileId ?? ""), {
            folder: String(args.folder ?? "عام"),
          });
          if (!updated) return { output: { error: "File not found" }, status: "error", summary: "ملف غير موجود" };
          addLog("tool", "نقل ملف", `${updated.name} -> ${updated.folder}`, "success");
          return { output: { ok: true, file: updated }, status: "done", summary: updated.folder };
        }
        if (op === "rename") {
          const updated = updateDeviceFile(String(args.fileId ?? ""), {
            name: String(args.newName ?? ""),
          });
          if (!updated) return { output: { error: "File not found" }, status: "error", summary: "ملف غير موجود" };
          addLog("tool", "إعادة تسمية ملف", updated.name, "success");
          return { output: { ok: true, file: updated }, status: "done", summary: updated.name };
        }
        if (op === "delete") {
          const target = state.files.find((f) => f.id === String(args.fileId ?? ""));
          if (!target) return { output: { error: "File not found" }, status: "error", summary: "ملف غير موجود" };
          const approval = createApproval({
            actionType: "delete_file",
            title: `حذف الملف: ${target.name}`,
            summary: `سيتم حذف الملف «${target.name}» من مجلد «${target.folder}» بعد موافقتك.`,
            riskLevel: "high",
            payload: { fileId: target.id },
          });
          ctx.approvalIds.push(approval.id);
          ctx.emit({ type: "approval_required", approval });
          return {
            output: { status: "awaiting_user_approval", approvalId: approval.id, fileName: target.name },
            status: "awaiting_approval",
            summary: "بانتظار موافقة الحذف",
          };
        }
        return { output: { error: "Unsupported operation" }, status: "error", summary: "عملية غير مدعومة" };
      }

      case "manage_device_apps_and_settings": {
        const op = String(args.operation ?? "get");
        if (op === "get") {
          return {
            output: { settings: state.settings, apps: state.apps, permissions: state.permissions },
            status: "done",
            summary: "قراءة الإعدادات",
          };
        }
        if (op === "update_settings") {
          if (!state.permissions.settings) {
            return {
              output: { error: "Permission denied: settings access is disabled by the user." },
              status: "error",
              summary: "صلاحية الإعدادات مغلقة",
            };
          }
          const patch: Partial<typeof state.settings> = {};
          if (typeof args.doNotDisturb === "boolean") patch.doNotDisturb = args.doNotDisturb;
          if (typeof args.focusMode === "boolean") patch.focusMode = args.focusMode;
          if (typeof args.batterySaver === "boolean") patch.batterySaver = args.batterySaver;
          if (typeof args.notificationsEnabled === "boolean") patch.notificationsEnabled = args.notificationsEnabled;
          if (typeof args.autoVoiceReply === "boolean") patch.autoVoiceReply = args.autoVoiceReply;
          const updated = updateSettings(patch);
          addLog("tool", "تحديث إعدادات الجهاز", JSON.stringify(patch), "success");
          return { output: { ok: true, settings: updated }, status: "done", summary: "تم التحديث" };
        }
        if (op === "update_app") {
          if (!state.permissions.apps) {
            return {
              output: { error: "Permission denied: apps access is disabled by the user." },
              status: "error",
              summary: "صلاحية التطبيقات مغلقة",
            };
          }
          const updated = updateDeviceApp(String(args.appId ?? ""), {
            group: typeof args.group === "string" ? args.group : undefined,
            pinned: typeof args.pinned === "boolean" ? args.pinned : undefined,
            muted: typeof args.muted === "boolean" ? args.muted : undefined,
          });
          if (!updated) return { output: { error: "App not found" }, status: "error", summary: "تطبيق غير موجود" };
          addLog("tool", "تنظيم تطبيق", updated.name, "success");
          return { output: { ok: true, app: updated }, status: "done", summary: updated.name };
        }
        return { output: { error: "Unsupported operation" }, status: "error", summary: "عملية غير مدعومة" };
      }

      case "queue_followup_request": {
        const prompt = String(args.prompt ?? "").trim();
        const priority = (["urgent", "high", "medium", "low"].includes(String(args.priority))
          ? args.priority
          : "medium") as Priority;
        if (!prompt) {
          return { output: { error: "Missing prompt" }, status: "error", summary: "نص ناقص" };
        }
        ctx.emit({ type: "queue_request", prompt, priority });
        addLog("request", "إضافة طلب لقائمة الانتظار", `${prompt} (${priority})`, "info");
        return { output: { ok: true, queued: prompt, priority }, status: "done", summary: "تمت الإضافة" };
      }

      default:
        return { output: { error: `Unknown tool: ${name}` }, status: "error", summary: "أداة غير معروفة" };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Tool execution failed";
    addLog("tool", `خطأ في الأداة: ${name}`, message, "error");
    return { output: { error: message }, status: "error", summary: "حدث خطأ" };
  }
}
