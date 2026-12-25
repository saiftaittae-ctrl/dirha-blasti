import type {
  AgentEvent,
  CitationSource,
  ExecutionTrace,
  Language,
  PlanStep,
  Priority,
} from "../shared/types.ts";
import { AGENT_MODEL, ai, hasApiKey } from "./ai.ts";
import {
  addLog,
  addMessage,
  getState,
  makeId,
  setActivePlan,
} from "./store.ts";
import { AGENT_TOOLS, FUNCTION_TOOLS, executeTool, getToolDisplayLabel } from "./tools.ts";

const WEB_SEARCH_PATTERN =
  /(ابحث|بحث في الإنترنت|بحث فالويب|بحث عن|قلب ليا|قلب على|أخبار|اخبار|الطقس|الحرارة|سعر|ثمن|مستجدات|اليوم في|هذا الأسبوع|هاد السيمانة|search|google|news|weather|price|latest|actualit|météo|prix|recherche|trouve)/i;

function shouldUseWebSearch(text: string): boolean {
  return WEB_SEARCH_PATTERN.test(text);
}

function buildSystemInstruction(uiLanguage: Language): string {
  const state = getState();
  const now = new Date();
  const dateStr = now.toISOString();

  const memoriesText =
    state.memories.length > 0
      ? state.memories.map((m) => `- [${m.id}] ${m.key}: ${m.value}`).join("\n")
      : "(لا توجد تفضيلات محفوظة بعد)";

  const openTasks = state.tasks.filter((t) => t.status !== "completed");
  const tasksSummary =
    openTasks.length > 0
      ? openTasks
          .slice(0, 15)
          .map((t) => `- [${t.id}] (${t.priority}/${t.status}) ${t.title}${t.dueTime ? ` @ ${t.dueTime}` : ""}`)
          .join("\n")
      : "(لا توجد مهام مفتوحة)";

  const pendingApprovals = state.approvals.filter((a) => a.status === "pending").length;

  return `You are **DIRHA BLASTI – ديرها بلاصتي**, an advanced, action-oriented personal AI Agent.
Your job is NOT just to chat—you analyze the user's request, break it down into concrete steps, and actually execute what you can using your tools.

Current date/time (ISO): ${dateStr}
Current UI language setting: ${uiLanguage}

LANGUAGE RULES:
- Understand Arabic (MSA), Moroccan Darija (in Arabic script or Arabizi), French, and English effortlessly, including mixed code-switching.
- Reply in the SAME language/dialect the user wrote in (if they write in Moroccan Darija like "نظم لي نهاري" or "dir lia planning", reply in natural, respectful Moroccan Darija!).
- Keep replies crisp, structured, executive, and immediately useful. Avoid robotic filler.

EXECUTION RULES:
1. For simple greetings (e.g., "مرحبا", "سلام", "Hay", "Bonjour", "Hi") or quick conversational questions, reply directly, warmly, and naturally in the user's language/dialect without creating an execution plan or invoking tools unnecessarily.
2. For any multi-step request (e.g., "نظم لي نهاري", organizing files, researching + drafting, handling multiple tasks), call \`set_execution_plan\` FIRST with clear steps (each object with \`title\` and \`status\`) in the user's language, then execute the tools, and present the complete final result.
3. When the user asks to organize their day ("نظم لي نهاري"), inspect their existing tasks (provided below or via \`manage_tasks\`), respect their saved work-hours preference, create any needed missing tasks/time-blocks using \`manage_tasks\`, and present a clean, realistic schedule in one complete message.
4. For current facts, news, weather, prices, or live web info, use the \`google_search\` tool if available. If live search is unavailable, answer honestly based on what you know and mention that live search is currently unavailable.
5. For writing emails, messages, posts, or documents, ALWAYS save them using \`create_writing_draft\` so the user can inspect/copy/edit them.
6. If the user asks to SEND a message/email or PUBLISH a post, first draft it with \`create_writing_draft\`, then call \`request_send_or_publish\` so the approval gate asks the user for explicit confirmation.
7. If the user mentions multiple separate independent goals in one prompt, handle the primary/highest-priority goal now and enqueue secondary goals using \`queue_followup_request\`.
8. If the user explicitly asks you to remember a preference, call \`manage_memory\` (\`save\`). Do NOT silently save random personal data without user permission.
9. When organizing files or settings, check the user's permissions via the tool response; if a permission is disabled, politely tell the user they can enable it in the Phone/Device page.

SECURITY & HONESTY RULES:
- NEVER ask the user for passwords, PINs, OTP codes, credit card numbers, or secret API keys.
- If a tool returns \`awaiting_user_approval\`, tell the user clearly that the action is paused waiting for their click on the approval card—NEVER claim it is already sent/deleted.
- Never invent tool results or claim you sent an external real email/WhatsApp outside this workspace's approval system.

CURRENT WORKSPACE SNAPSHOT:
User Preferences (Memory):
${memoriesText}

Open Tasks (${openTasks.length}):
${tasksSummary}

Pending Approvals: ${pendingApprovals}
Permissions: files=${state.permissions.files}, settings=${state.permissions.settings}, apps=${state.permissions.apps}, autoApproveMemory=${state.permissions.autoApproveMemory}`;
}

function formatApiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return "مفتاح API غير صالح أو غير مفعّل. يرجى التحقق من الإعدادات ثم المحاولة مجدداً.";
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return "تم تجاوز الحد المسموح به للطلبات مؤقتاً. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.";
  }
  if (/timeout|timed out|ETIMEDOUT|ECONNRESET|fetch failed/i.test(raw)) {
    return "استغرق الاتصال بالذكاء الاصطناعي وقتاً أطول من اللازم. يرجى إعادة إرسال الرسالة.";
  }
  return `تعذر إكمال الطلب حالياً: ${raw}`;
}

function isTransientError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /500|502|503|504|ECONNRESET|socket hang up|fetch failed/i.test(raw);
}

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /RESOURCE_EXHAUSTED|429|quota/i.test(raw);
}

interface StreamedStepState {
  type: string;
  id?: string;
  name?: string;
  signature?: string;
  argumentsRaw: string;
  text: string;
  annotations: Array<{ type?: string; url?: string; title?: string }>;
}

interface CollectedTurn {
  text: string;
  replaySteps: Array<Record<string, unknown>>;
  functionCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
  sources: CitationSource[];
  hasSearchStep: boolean;
}

async function runStreamedModelRound(params: {
  input: unknown;
  systemInstruction: string;
  tools: unknown[];
  onTextDelta: (delta: string) => void;
  signal?: AbortSignal;
}): Promise<CollectedTurn> {
  const { input, systemInstruction, tools, onTextDelta, signal } = params;

  const stream = await ai.interactions.create({
    model: AGENT_MODEL,
    input,
    system_instruction: systemInstruction,
    tools,
    generation_config: {
      thinking_level: "low",
    },
    stream: true,
    store: false,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any);

  const stepMap = new Map<number, StreamedStepState>();
  let fullText = "";
  let hasSearchStep = false;
  const sourcesMap = new Map<string, CitationSource>();

  // Per-round safety watchdog (55s max idle/stream duration)
  const roundTimeoutMs = 55_000;
  const startedAt = Date.now();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for await (const ev of stream as any) {
    if (signal?.aborted) {
      throw new Error("ABORTED_BY_USER");
    }
    if (Date.now() - startedAt > roundTimeoutMs) {
      throw new Error("Request timed out while streaming AI response.");
    }

    const type = ev?.event_type;
    if (type === "step.start" && typeof ev.index === "number") {
      const s = ev.step ?? {};
      if (s.type === "google_search_call" || s.type === "google_search_result") {
        hasSearchStep = true;
      }
      stepMap.set(ev.index, {
        type: String(s.type ?? "unknown"),
        id: typeof s.id === "string" ? s.id : undefined,
        name: typeof s.name === "string" ? s.name : undefined,
        argumentsRaw: "",
        text: "",
        annotations: [],
      });
    } else if (type === "step.delta" && typeof ev.index === "number") {
      const entry = stepMap.get(ev.index);
      const delta = ev.delta ?? {};
      if (!entry) continue;
      if (delta.type === "text" && typeof delta.text === "string" && delta.text.length > 0) {
        entry.text += delta.text;
        fullText += delta.text;
        onTextDelta(delta.text);
      } else if (delta.type === "arguments_delta" && typeof delta.arguments === "string") {
        entry.argumentsRaw += delta.arguments;
      } else if (delta.type === "thought_signature" && typeof delta.signature === "string") {
        entry.signature = delta.signature;
      } else if (delta.type === "annotation" && delta.annotation) {
        entry.annotations.push(delta.annotation);
        if (delta.annotation.type === "url_citation" && delta.annotation.url) {
          sourcesMap.set(delta.annotation.url, {
            url: delta.annotation.url,
            title: delta.annotation.title,
          });
        }
      }
    } else if (type === "error") {
      const msg = ev?.error?.message || ev?.message || "Upstream AI stream error";
      throw new Error(msg);
    }
  }

  const orderedEntries = Array.from(stepMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, val]) => val);

  const replaySteps: Array<Record<string, unknown>> = [];
  const functionCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }> = [];

  for (const entry of orderedEntries) {
    if (entry.type === "thought") {
      if (entry.signature) {
        replaySteps.push({ type: "thought", signature: entry.signature });
      }
    } else if (entry.type === "function_call" && entry.id && entry.name) {
      let parsedArgs: Record<string, unknown> = {};
      if (entry.argumentsRaw.trim()) {
        try {
          parsedArgs = JSON.parse(entry.argumentsRaw) as Record<string, unknown>;
        } catch {
          parsedArgs = {};
        }
      }
      functionCalls.push({ id: entry.id, name: entry.name, arguments: parsedArgs });
      replaySteps.push({
        type: "function_call",
        id: entry.id,
        name: entry.name,
        arguments: parsedArgs,
      });
    } else if (entry.type === "model_output" && entry.text) {
      replaySteps.push({
        type: "model_output",
        content: [{ type: "text", text: entry.text }],
      });
    }
  }

  return {
    text: fullText,
    replaySteps,
    functionCalls,
    sources: Array.from(sourcesMap.values()),
    hasSearchStep,
  };
}

export async function runAgentTurn(params: {
  prompt: string;
  priority: Priority;
  language: Language;
  source?: "user" | "automation";
  signal?: AbortSignal;
  emit: (event: AgentEvent) => void;
}): Promise<{ ok: boolean; replyText: string }> {
  const { prompt, priority, language, source = "user", signal, emit } = params;

  if (!hasApiKey()) {
    const msg = "لم يتم العثور على مفتاح GEMINI_API_KEY على الخادم. يرجى إعداده في البيئة أولاً.";
    addLog("system", "مفتاح API مفقود", msg, "error");
    addMessage({ role: "assistant", content: msg, isError: true });
    emit({ type: "error", message: msg });
    return { ok: false, replyText: msg };
  }

  const trimmed = prompt.trim();
  if (!trimmed) {
    emit({ type: "error", message: "الرسالة فارغة." });
    return { ok: false, replyText: "" };
  }

  // Snapshot prior messages BEFORE appending the current user message so stateless replay is clean & race-free
  const stateSnapshot = getState();
  const priorHistory = stateSnapshot.messages
    .filter((m) => !m.isError && !m.stopped && m.content.trim().length > 0)
    .slice(-10)
    .map((m) =>
      m.role === "user"
        ? { type: "user_input", content: [{ type: "text", text: m.content.slice(0, 1200) }] }
        : { type: "model_output", content: [{ type: "text", text: m.content.slice(0, 1200) }] }
    );

  if (source === "user") {
    addMessage({ role: "user", content: trimmed, priority });
    addLog("request", "طلب جديد من المستخدم", trimmed, "info");
  } else {
    addLog("automation", "تشغيل تلقائي", trimmed, "info");
  }

  const traces: ExecutionTrace[] = [];
  const approvalIds: string[] = [];
  const currentPlan: PlanStep[] = [];
  const allSources = new Map<string, CitationSource>();

  const statusLabels: Record<Language, { thinking: string; searching: string; composing: string }> = {
    ar: {
      thinking: "يحلل الطلب ويعدّ الرد...",
      searching: "يبحث ويجمع المعلومات...",
      composing: "يصيغ النتيجة النهائية...",
    },
    ary: {
      thinking: "كيفهم الطلب وكيوجد الجواب...",
      searching: "كيقلب فالمعلومات...",
      composing: "كيكتب ليك الجواب...",
    },
    fr: {
      thinking: "Analyse de la demande...",
      searching: "Recherche d'informations...",
      composing: "Rédaction de la réponse...",
    },
    en: {
      thinking: "Analyzing request...",
      searching: "Searching and gathering info...",
      composing: "Composing final response...",
    },
  };

  const labels = statusLabels[language] ?? statusLabels.ar;
  emit({ type: "status", phase: "thinking", label: labels.thinking });

  const systemInstruction = buildSystemInstruction(language);
  const userText = priority === "urgent" ? `[أولوية عاجلة] ${trimmed}` : trimmed;

  // Build stateless conversation input array (immune to concurrent turns & expired IDs!)
  const conversationSteps: Array<Record<string, unknown>> = [
    ...priorHistory,
    { type: "user_input", content: [{ type: "text", text: userText }] },
  ];

  let activeTools: unknown[] = shouldUseWebSearch(trimmed) ? AGENT_TOOLS : FUNCTION_TOOLS;
  let searchFallbackNotice = "";
  let accumulatedText = "";
  let stopped = false;

  const callWithRetry = async (input: unknown, toolsToUse: unknown[]): Promise<CollectedTurn> => {
    let attempt = 0;
    while (attempt < 2) {
      attempt += 1;
      try {
        return await runStreamedModelRound({
          input,
          systemInstruction,
          tools: toolsToUse,
          signal,
          onTextDelta: (chunk) => {
            accumulatedText += chunk;
            emit({ type: "text_delta", text: chunk });
          },
        });
      } catch (err) {
        if (signal?.aborted || (err instanceof Error && err.message === "ABORTED_BY_USER")) {
          stopped = true;
          throw err;
        }
        // If web search hits quota 429, fall back gracefully to FUNCTION_TOOLS once with a clear notice
        if (toolsToUse === AGENT_TOOLS && isQuotaError(err)) {
          addLog(
            "search",
            "حصة البحث الحي ممتلئة مؤقتاً",
            "تم إكمال الطلب بدون بحث مباشر في الويب بسبب حد الحصة (429).",
            "warning"
          );
          activeTools = FUNCTION_TOOLS;
          toolsToUse = FUNCTION_TOOLS;
          searchFallbackNotice =
            language === "en"
              ? "\n\n*(Note: live web search quota is temporarily exhausted, so this answer did not include live search results.)*"
              : language === "fr"
              ? "\n\n*(Remarque : le quota de recherche web en direct est temporairement atteint.)*"
              : "\n\n*(ملاحظة: خدمة البحث المباشر في الويب بلغت حد الحصة مؤقتاً، لذا تمت الإجابة دون نتائج بحث حية.)*";
          continue;
        }
        if (attempt < 2 && isTransientError(err)) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        throw err;
      }
    }
    throw new Error("Failed to complete AI request.");
  };

  try {
    let round = 0;
    const MAX_ROUNDS = 6;

    while (round < MAX_ROUNDS) {
      if (signal?.aborted) {
        stopped = true;
        throw new Error("ABORTED_BY_USER");
      }
      round += 1;

      const turn = await callWithRetry(conversationSteps, activeTools);

      for (const src of turn.sources) {
        if (!allSources.has(src.url)) {
          allSources.set(src.url, src);
        }
      }

      if (turn.hasSearchStep && !traces.some((t) => t.toolName === "google_search")) {
        const searchTrace: ExecutionTrace = {
          id: makeId("trc"),
          toolName: "google_search",
          label: "البحث في الإنترنت",
          status: "done",
          summary: `${allSources.size} مصادر`,
        };
        traces.push(searchTrace);
        emit({ type: "tool_end", trace: searchTrace });
        addLog("search", "بحث ذكي في الويب", trimmed.slice(0, 120), "success");
      }

      if (turn.functionCalls.length === 0) {
        break;
      }

      // Append model replay steps (thought signature + function calls) before function results
      conversationSteps.push(...turn.replaySteps);

      for (const call of turn.functionCalls) {
        if (signal?.aborted) {
          stopped = true;
          throw new Error("ABORTED_BY_USER");
        }
        const label = getToolDisplayLabel(call.name);
        const trace: ExecutionTrace = {
          id: call.id,
          toolName: call.name,
          label,
          status: "running",
        };
        traces.push(trace);
        emit({ type: "status", phase: "tool", label: `${label}...` });
        emit({ type: "tool_start", trace });

        const exec = await executeTool(call.name, call.arguments, {
          emit,
          approvalIds,
          currentPlan,
        });

        trace.status = exec.status;
        trace.summary = exec.summary;
        emit({ type: "tool_end", trace: { ...trace } });

        conversationSteps.push({
          type: "function_result",
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(exec.output),
        });
      }

      emit({ type: "status", phase: "composing", label: labels.composing });
    }

    let finalText = (accumulatedText + searchFallbackNotice).trim();
    if (!finalText) {
      finalText =
        language === "en"
          ? "Done. I completed the requested steps."
          : language === "fr"
          ? "C'est fait. J'ai exécuté les étapes demandées."
          : "تم تنفيذ الخطوات المطلوبة بنجاح.";
    }

    if (currentPlan.length > 0) {
      const hasPending = approvalIds.length > 0;
      const updated = currentPlan.map((step) =>
        step.status === "running" || step.status === "pending"
          ? { ...step, status: (hasPending ? "awaiting_approval" : "done") as PlanStep["status"] }
          : step
      );
      currentPlan.splice(0, currentPlan.length, ...updated);
      setActivePlan(updated);
      emit({ type: "plan", steps: updated });
    }

    const sources = Array.from(allSources.values());
    if (sources.length > 0) {
      emit({ type: "sources", sources });
    }

    emit({ type: "text", text: finalText });

    const assistantMsg = addMessage({
      role: "assistant",
      content: finalText,
      plan: currentPlan.length > 0 ? [...currentPlan] : undefined,
      traces: traces.length > 0 ? [...traces] : undefined,
      approvalIds: approvalIds.length > 0 ? [...approvalIds] : undefined,
      sources: sources.length > 0 ? sources : undefined,
    });

    emit({ type: "done", message: assistantMsg, state: getState() });
    return { ok: true, replyText: finalText };
  } catch (err) {
    if (stopped || signal?.aborted) {
      const haltedPlan = currentPlan.map((s) =>
        s.status === "done" ? s : { ...s, status: "stopped" as const }
      );
      if (haltedPlan.length > 0) {
        setActivePlan(haltedPlan);
      }
      addLog("security", "إيقاف المساعد", "تم إيقاف تنفيذ الطلب بناءً على طلب صريح.", "warning");
      addMessage({
        role: "assistant",
        content: "تم إيقاف تنفيذ هذا الطلب بناءً على طلبك.",
        plan: haltedPlan.length > 0 ? haltedPlan : undefined,
        traces: traces.length > 0 ? traces : undefined,
        stopped: true,
      });
      return { ok: false, replyText: "Stopped" };
    }

    const friendly = formatApiError(err);
    addLog("system", "خطأ في نموذج الذكاء الاصطناعي", friendly, "error");
    addMessage({
      role: "assistant",
      content: friendly,
      traces: traces.length > 0 ? traces : undefined,
      isError: true,
    });
    emit({ type: "error", message: friendly });
    return { ok: false, replyText: friendly };
  }
}
