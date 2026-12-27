"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { sendEmailVerification } from "firebase/auth";
import { AuthPanel } from "@/components/auth-panel";
import { GenerationProgressCard } from "@/components/generation-progress-card";
import { LessonForm } from "@/components/lesson-form";
import { LessonPreview } from "@/components/lesson-preview";
import { PedagogyAuditCard } from "@/components/pedagogy-audit-card";
import { PreviewToolbar } from "@/components/preview-toolbar";
import {
  FeaturesFullScreenSection,
  GuideFullScreenSection,
  IntroFullScreenSection,
  PUBLIC_SECTION_PATHS,
  PUBLIC_SECTION_TITLES,
  resolvePublicSectionFromPathname,
  type PublicLandingSection,
} from "@/components/public-nav-sections";
import { SiteFooter } from "@/components/site-footer";
import { StudioHeroBanner } from "@/components/studio-hero-banner";
import type { SelectedLessonSummary } from "@/components/studio-empty-preview";
import { type AppUser, UserMenu } from "@/components/user-menu";
import { PlansModal } from "@/components/plans-modal";
import { defaultLessonInput, gradeOptions, subjectOptions } from "@/lib/defaults";
import { normalizeMathThinkingFocus } from "@/lib/thinking-development";
import { SHOW_PLANS_MANAGEMENT_UI } from "@/lib/feature-flags";
import { SAMPLE_DEMO_AUDIT, SAMPLE_DEMO_LESSON } from "@/lib/sample-lesson";
import { normalizedPeriods } from "@/lib/lesson-document-model";
import { exportLessonToDocx } from "@/lib/export-docx";
import { accountBlockedMessage } from "@/lib/account-block";
import { getEmailActionSettings, getFirebaseClientAuth, hasFirebaseClientConfig } from "@/lib/firebase-client";
import { hasBlockingErrors, validateLessonInput } from "@/lib/lesson-validation";
import { MAX_GENERATION_REQUEST_BYTES, serializeGenerationInput } from "@/lib/client-image-processing";
import {
  clearActiveStagedGeneration,
  readActiveStagedGeneration,
  saveActiveStagedGeneration,
} from "@/lib/generation/client-job-storage";
import {
  StagedGenerationTerminalError,
  cancelStagedGenerationJobClient,
  isJobBlockedByNonRetryableError,
  resumeStagedGeneration,
  startStagedGeneration,
  type ClientGenerationJob,
  type StagedGenerationResult,
} from "@/lib/generation/client-orchestrator";
import {
  ClientGenerationConfigError,
  configuredClientGenerationPipelineMode,
  loadEffectiveClientGenerationPipelineMode,
} from "@/lib/generation/client-pipeline-mode";
import { lessonNeedsAdjustment } from "@/lib/lesson-validation-status";
import { stagedJobToLiveProgress, type LiveGenerationProgressEvent } from "@/lib/generation/live-progress";
import type { FormErrors, LessonInput, LessonPlan, LessonStyle, PedagogyAudit } from "@/types/lesson";

const DRAFT_KEY = "eduplan-ai.lesson-input.v1";
const ZALO_SUPPORT_GROUP_URL = "https://zalo.me/g/iunsqm93yttvc2wx99cq";
const VISIT_COUNTED_KEY = "__eduplanVisitCountedForLoad";
const CLIENT_GENERATION_PIPELINE_MODE = configuredClientGenerationPipelineMode();


function generationUsageLabel(user: AppUser) {
  const { activePlan, planStatus, cards, free, credits, trials } = user.subscription;
  const planName = activePlan === "plus" ? "Trả phí" : "Miễn phí";

  if (activePlan === "free") {
    return `Miễn phí · dùng 1 lượt (còn ${free.remaining} hôm nay)`;
  }

  if (planStatus === "trial") {
    const remaining = trials.plusRemaining;
    return `Dùng thử ${planName} · dùng 1 lượt (còn ${remaining})`;
  }

  const activeCard = cards.find((card) => card.id === activePlan);
  if (planStatus === "paid" && activeCard) {
    return `Gói ${planName} · ${activeCard.generationCost} tín dụng (còn ${credits.total})`;
  }

  return `Gói ${planName} hiện không khả dụng`;
}



function normalizeDraftGrade(grade?: string) {
  const trimmed = (grade || "").trim();
  if (!trimmed) return "";
  const numeric = trimmed.match(/^(\d)$/)?.[1];
  const normalized = numeric ? `Lớp ${numeric}` : trimmed;
  return gradeOptions.includes(normalized as (typeof gradeOptions)[number]) ? normalized : trimmed;
}

function normalizeDraftSubject(subject?: string) {
  const trimmed = (subject || "").trim();
  const aliases: Record<string, string> = {
    "Địa lý": "Lịch sử và Địa lí",
    "Địa lí": "Lịch sử và Địa lí",
    "Mỹ thuật": "Mĩ thuật",
    "Thể dục": "Giáo dục thể chất",
    "Tiếng Anh/Ngoại ngữ 1": "Tiếng Anh",
    "Ngoại ngữ 1": "Tiếng Anh",
  };
  const normalized = aliases[trimmed] || trimmed;
  return subjectOptions.includes(normalized) ? normalized : trimmed;
}

function normalizeDraftStyle(raw: Partial<LessonInput> & { qualityLevel?: string; creativeLessonMode?: boolean; customStyle?: string }): LessonStyle {
  const source = `${raw.style || ""} ${raw.qualityLevel || ""} ${raw.creativeLessonMode ? "sáng tạo" : ""} ${raw.customStyle || ""}`;
  if (/sáng tạo|sinh động|dự giờ|thi giảng|sáng tạo cao/i.test(source)) return "Sáng tạo, sinh động";
  if (/dạy thật|chi tiết|nhiều hoạt động|thực tế/i.test(source)) return "Dạy thật trên lớp";
  return "Cơ bản";
}

function normalizeDraftBook(_book?: string): string {
  return "Bộ sách Thống nhất";
}

function migrateDraft(raw: unknown): LessonInput {
  const parsed = raw as Partial<LessonInput>;
  return {
    ...defaultLessonInput,
    subject: normalizeDraftSubject(parsed.subject),
    grade: normalizeDraftGrade(parsed.grade),
    lessonTitle: parsed.lessonTitle || "",
    book: normalizeDraftBook(parsed.book),
    bookVolume: parsed.bookVolume || "auto",
    periods: parsed.periods || defaultLessonInput.periods,
    duration: parsed.duration || defaultLessonInput.duration,
    hometownProvince: parsed.hometownProvince || "auto",
    localityNote: parsed.localityNote || "",
    studentProfile: parsed.studentProfile || "auto",
    teachingEnvironment: parsed.teachingEnvironment || "auto",
    facilities: parsed.facilities || "auto",
    style: normalizeDraftStyle(parsed),
    specialRequest: parsed.specialRequest || "",
    allowAiInference: parsed.allowAiInference ?? defaultLessonInput.allowAiInference,
    enableDigitalCompetency: parsed.enableDigitalCompetency ?? defaultLessonInput.enableDigitalCompetency,
    enableThinkingDevelopment: parsed.enableThinkingDevelopment ?? defaultLessonInput.enableThinkingDevelopment ?? false,
    mathThinkingFocus: normalizeMathThinkingFocus(parsed.mathThinkingFocus),
    useTeacherGuide: parsed.useTeacherGuide ?? defaultLessonInput.useTeacherGuide ?? true,
    selectedLessonId: typeof parsed.selectedLessonId === "string" ? parsed.selectedLessonId : undefined,
    uploadedAssets: parsed.uploadedAssets || [],
  };
}

function serializableDraft(input: LessonInput): LessonInput {
  return {
    subject: input.subject,
    grade: input.grade,
    lessonTitle: input.lessonTitle,
    book: input.book,
    bookVolume: input.bookVolume,
    periods: input.periods,
    duration: input.duration,
    hometownProvince: input.hometownProvince,
    localityNote: input.localityNote,
    studentProfile: input.studentProfile,
    teachingEnvironment: input.teachingEnvironment,
    facilities: input.facilities,
    style: input.style,
    specialRequest: input.specialRequest,
    allowAiInference: input.allowAiInference,
    enableDigitalCompetency: input.enableDigitalCompetency,
    enableThinkingDevelopment: Boolean(input.enableThinkingDevelopment),
    mathThinkingFocus: normalizeMathThinkingFocus(input.mathThinkingFocus),
    useTeacherGuide: input.useTeacherGuide,
    selectedLessonId: input.selectedLessonId,
    uploadedAssets: [],
  };
}

export default function Home() {
  const [input, setInput] = useState<LessonInput>(defaultLessonInput);
  const [lesson, setLesson] = useState<LessonPlan | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [pedagogyAudit, setPedagogyAudit] = useState<PedagogyAudit | null>(null);
  const [user, setUser] = useState<AppUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [isSendingVerification, setIsSendingVerification] = useState(false);
  const [todayVisits, setTodayVisits] = useState<number | null>(null);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<PublicLandingSection>("home");
  const [isPlansVisible, setIsPlansVisible] = useState(false);
  const [mobileTab, setMobileTab] = useState<"form" | "preview">("form");
  const [selectedLessonSummary, setSelectedLessonSummary] = useState<SelectedLessonSummary | null>(null);
  const [isSamplePreview, setIsSamplePreview] = useState(false);
  const [showSgkComparison, setShowSgkComparison] = useState(false);
  const [generationJob, setGenerationJob] = useState<ClientGenerationJob | null>(null);
  const [liveProgress, setLiveProgress] = useState<LiveGenerationProgressEvent | null>(null);
  const [liveProgressHistory, setLiveProgressHistory] = useState<Array<LiveGenerationProgressEvent & { elapsedSeconds: number }>>([]);
  const [isCancellingGeneration, setIsCancellingGeneration] = useState(false);
  const [generationPipelineMode, setGenerationPipelineMode] = useState<"legacy" | "staged">("legacy");
  const [pipelineConfigLoaded, setPipelineConfigLoaded] = useState(
    CLIENT_GENERATION_PIPELINE_MODE === "legacy",
  );
  const generationRunnerRef = useRef<AbortController | null>(null);
  const generationStartedAtRef = useRef<number>(Date.now());
  const resumedUserRef = useRef<string | null>(null);

  async function loadCurrentUser() {
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      const result = (await response.json()) as { user?: AppUser | null; error?: string };
      if (!response.ok) throw new Error(result.error || "Không thể đồng bộ tài khoản.");
      setUser(result.user ?? null);
    } finally {
      setAuthLoaded(true);
    }
  }

  useEffect(() => {
    loadCurrentUser().catch(() => setAuthLoaded(true));
    const saved = window.localStorage.getItem(DRAFT_KEY);
    if (saved) {
      try {
        setInput(migrateDraft(JSON.parse(saved)));
      } catch {
        window.localStorage.removeItem(DRAFT_KEY);
      }
    }
    setDraftLoaded(true);
  }, []);

  useEffect(() => {
    if (!draftLoaded) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(serializableDraft(input)));
    } catch {
      window.localStorage.removeItem(DRAFT_KEY);
    }
  }, [draftLoaded, input]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!authLoaded || !user?.emailVerified) return;
    if (typeof window !== "undefined") {
      const initial = resolvePublicSectionFromPathname(window.location.pathname);
      setActiveSection(initial);
      document.title = PUBLIC_SECTION_TITLES[initial];
    }

    const onPopState = () => {
      const next = resolvePublicSectionFromPathname(window.location.pathname);
      setActiveSection(next);
      document.title = PUBLIC_SECTION_TITLES[next];
    };
    window.addEventListener("popstate", onPopState);

    async function recordVisit() {
      const windowWithVisitFlag = window as typeof window & Record<typeof VISIT_COUNTED_KEY, boolean | undefined>;
      const method = windowWithVisitFlag[VISIT_COUNTED_KEY] ? "GET" : "POST";
      windowWithVisitFlag[VISIT_COUNTED_KEY] = true;

      try {
        const response = await fetch("/api/analytics/visit", { method });
        const result = (await response.json()) as { visits?: number };
        if (response.ok && typeof result.visits === "number") setTodayVisits(result.visits);
      } catch {
        setTodayVisits(null);
      }
    }

    void recordVisit();
    return () => window.removeEventListener("popstate", onPopState);
  }, [authLoaded, user?.emailVerified]);

  useEffect(() => {
    if (!user?.uid || user.disabled) return;

    const sendHeartbeat = () => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: "online" }),
        cache: "no-store",
        keepalive: true,
      }).catch(() => undefined);
    };

    sendHeartbeat();
    const interval = window.setInterval(sendHeartbeat, 60_000);
    document.addEventListener("visibilitychange", sendHeartbeat);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", sendHeartbeat);
    };
  }, [user?.uid, user?.disabled]);

  function handleChange(next: LessonInput) {
    setInput(next);
    if (Object.keys(errors).length) setErrors(validateLessonInput(next));
  }

  function isTerminalGenerationJob(job: ClientGenerationJob) {
    return job.status === "completed" || job.status === "failed" || job.status === "cancelled";
  }

  function pushLiveProgress(progressEvent: LiveGenerationProgressEvent) {
    setLiveProgress(progressEvent);
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - generationStartedAtRef.current) / 1000));
    setLiveProgressHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.stage === progressEvent.stage && last.label === progressEvent.label) {
        return [...prev.slice(0, -1), { ...progressEvent, elapsedSeconds }];
      }
      return [...prev, { ...progressEvent, elapsedSeconds }];
    });
  }

  function handleStagedJobUpdate(job: ClientGenerationJob) {
    setGenerationJob(job);
    pushLiveProgress(
      stagedJobToLiveProgress(job, {
        subject: input.subject,
        lessonTitle: input.lessonTitle,
        periods: input.periods,
      }),
    );
    if (!user) return;
    if (isTerminalGenerationJob(job)) {
      clearActiveStagedGeneration(user.uid, job.id);
    } else {
      saveActiveStagedGeneration(user.uid, job);
    }
  }

  async function finishStagedGeneration(result: StagedGenerationResult) {
    setGenerationJob(result.job);
    setLesson(result.lesson);
    setPedagogyAudit(null);
    if (user) clearActiveStagedGeneration(user.uid, result.job.id);
    await loadCurrentUser();
    setToastMessage(lessonNeedsAdjustment(result.lesson)
      ? "Đã tạo và lưu bản nháp cần điều chỉnh vào lịch sử trong 7 ngày."
      : "Đã tạo và lưu giáo án vào lịch sử trong 7 ngày.");
  }

  async function resolveFirebaseIdToken(): Promise<string | undefined> {
    const auth = getFirebaseClientAuth();
    if (!auth.currentUser && typeof auth.authStateReady === "function") {
      await Promise.race([
        auth.authStateReady().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    }
    return auth.currentUser?.getIdToken();
  }

  async function handleResumeStagedGeneration(jobId: string) {
    if (!user || generationRunnerRef.current) return;
    const controller = new AbortController();
    generationRunnerRef.current = controller;
    generationStartedAtRef.current = Date.now();
    setIsGenerating(true);
    setGenerationError("");
    if (generationJob && generationJob.id === jobId) {
      const resumedEvent = stagedJobToLiveProgress(generationJob, {
        subject: input.subject,
        lessonTitle: input.lessonTitle,
        periods: input.periods,
      });
      setLiveProgress(resumedEvent);
      setLiveProgressHistory([{ ...resumedEvent, elapsedSeconds: 0 }]);
    }

    try {
      const token = await resolveFirebaseIdToken();
      if (!token) throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      const result = await resumeStagedGeneration({
        jobId,
        authToken: token,
        ocrAssets: input.uploadedAssets,
        signal: controller.signal,
        onJob: handleStagedJobUpdate,
      });
      await finishStagedGeneration(result);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof StagedGenerationTerminalError) {
        handleStagedJobUpdate(error.job);
      }
      setGenerationError(error instanceof Error ? error.message : "Không thể tiếp tục tạo giáo án.");
    } finally {
      if (generationRunnerRef.current === controller) generationRunnerRef.current = null;
      setIsGenerating(false);
    }
  }

  async function handleCancelStagedGeneration() {
    if (!user || !generationJob || isTerminalGenerationJob(generationJob)) return;
    setIsCancellingGeneration(true);
    generationRunnerRef.current?.abort();
    generationRunnerRef.current = null;
    try {
      const token = await resolveFirebaseIdToken();
      if (!token) throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      const cancelled = await cancelStagedGenerationJobClient(generationJob.id, {
        authToken: token,
      });
      handleStagedJobUpdate(cancelled);
      clearActiveStagedGeneration(user.uid, generationJob.id);
      setGenerationError("");
      setToastMessage("Đã hủy yêu cầu và hoàn lại lượt sử dụng.");
      await loadCurrentUser();
    } catch (error) {
      setGenerationError(error instanceof Error ? error.message : "Không thể hủy yêu cầu tạo giáo án.");
    } finally {
      setIsGenerating(false);
      setIsCancellingGeneration(false);
    }
  }

  const [pipelineConfigError, setPipelineConfigError] = useState<string>("");

  useEffect(() => {
    return () => generationRunnerRef.current?.abort();
  }, []);

  // Always attempt to restore a running/saved staged job for the current user,
  // regardless of subsequent flag changes, so progress and ID/version are preserved.
  useEffect(() => {
    if (!user) {
      resumedUserRef.current = null;
      return;
    }
    if (!user.emailVerified || user.disabled || resumedUserRef.current === user.uid) return;
    resumedUserRef.current = user.uid;
    const stored = readActiveStagedGeneration(user.uid);
    if (!stored) return;
    setGenerationJob(stored.job);
    if (isTerminalGenerationJob(stored.job)) {
      clearActiveStagedGeneration(user.uid, stored.job.id);
      return;
    }
    // Only auto-resume if the job is not non-retryable
    if (!stored.job.error || stored.job.error.retryable !== false) {
      void handleResumeStagedGeneration(stored.job.id);
    }
  }, [user]);

  useEffect(() => {
    if (CLIENT_GENERATION_PIPELINE_MODE !== "staged") {
      setGenerationPipelineMode("legacy");
      setPipelineConfigLoaded(true);
      setPipelineConfigError("");
      return;
    }
    if (!user?.emailVerified || user.disabled) {
      setGenerationPipelineMode("legacy");
      setPipelineConfigLoaded(false);
      setPipelineConfigError("");
      return;
    }

    const controller = new AbortController();
    setPipelineConfigLoaded(false);
    setPipelineConfigError("");
    void loadEffectiveClientGenerationPipelineMode({
      publicMode: CLIENT_GENERATION_PIPELINE_MODE,
      signal: controller.signal,
    })
      .then((mode) => {
        if (controller.signal.aborted) return;
        setGenerationPipelineMode(mode);
        setPipelineConfigLoaded(true);
        setPipelineConfigError("");
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const msg =
          err instanceof ClientGenerationConfigError
            ? err.message
            : "Không thể tải cấu hình quy trình tạo giáo án nhiều bước. Vui lòng kiểm tra kết nối và thử lại.";
        setPipelineConfigError(msg);
        setPipelineConfigLoaded(false);
      });
    return () => controller.abort();
  }, [user?.uid, user?.emailVerified, user?.disabled]);

  async function handleGenerate() {
    if (generationRunnerRef.current) return;
    if (CLIENT_GENERATION_PIPELINE_MODE === "staged" && !pipelineConfigLoaded) {
      setGenerationError("Đang tải cấu hình quy trình tạo giáo án. Vui lòng thử lại sau giây lát.");
      return;
    }
    const nextErrors = validateLessonInput(input);
    setErrors(nextErrors);
    if (hasBlockingErrors(nextErrors)) return;
    if (!user) {
      setGenerationError("Vui lòng đăng nhập trước khi tạo giáo án.");
      return;
    }

    setIsGenerating(true);
    setGenerationError("");
    setPedagogyAudit(null);
    setIsSamplePreview(false);
    setShowSgkComparison(false);
    setMobileTab("preview");
    const genStartedAt = Date.now();
    generationStartedAtRef.current = genStartedAt;
    const initialProgressEvent: LiveGenerationProgressEvent = {
      stage: "ocr",
      percent: 6,
      label: "Khởi động quy trình soạn bài EduPlan AI",
      detail: input.uploadedAssets.length
        ? `Đang gửi ${input.uploadedAssets.length} trang SGK cho hệ thống quét OCR...`
        : `Đang khởi tạo ngữ liệu chuẩn cho bài ${input.lessonTitle || input.subject}...`,
      totalPeriods: input.periods,
      subject: input.subject,
      lessonTitle: input.lessonTitle,
    };
    setLiveProgress(initialProgressEvent);
    setLiveProgressHistory([{ ...initialProgressEvent, elapsedSeconds: 0 }]);
    if (generationPipelineMode === "legacy") setGenerationJob(null);
    let stagedController: AbortController | null = null;

    try {
      const token = await resolveFirebaseIdToken();
      if (!token) throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      const requestId = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `generate-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const { payload, bytes: payloadBytes } = serializeGenerationInput(input);
      if (payloadBytes > MAX_GENERATION_REQUEST_BYTES) {
        throw new Error("Tổng dung lượng ảnh SGK vẫn quá lớn. Vui lòng xóa bớt ảnh hoặc chụp gần phần nội dung bài học hơn.");
      }
      if (generationPipelineMode === "staged") {
        stagedController = new AbortController();
        generationRunnerRef.current = stagedController;
        const result = await startStagedGeneration({
          payload,
          idempotencyKey: requestId,
          authToken: token,
          signal: stagedController.signal,
          onJob: handleStagedJobUpdate,
        });
        await finishStagedGeneration(result);
        return;
      }
      const response = await fetch("/api/lesson/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "Idempotency-Key": requestId,
          "X-Eduplan-Stream": "1",
        },
        body: payload,
      });

      let result: {
        error?: string;
        lesson?: LessonPlan;
        pedagogyAudit?: PedagogyAudit;
      } = {};

      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamError = "";

        const handleSseBlock = (rawBlock: string) => {
          const lines = rawBlock.split(/\r?\n/);
          let eventName = "message";
          const dataLines: string[] = [];
          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trim());
            }
          }
          if (!dataLines.length) return;
          const rawData = dataLines.join("\n");
          try {
            const parsed = JSON.parse(rawData) as Record<string, unknown>;
            if (eventName === "progress") {
              const progressEvent = parsed as unknown as LiveGenerationProgressEvent;
              setLiveProgress(progressEvent);
              const elapsedSeconds = Math.max(0, Math.floor((Date.now() - genStartedAt) / 1000));
              setLiveProgressHistory((prev) => {
                const last = prev[prev.length - 1];
                if (last && last.stage === progressEvent.stage && last.label === progressEvent.label) {
                  return [...prev.slice(0, -1), { ...progressEvent, elapsedSeconds }];
                }
                return [...prev, { ...progressEvent, elapsedSeconds }];
              });
            } else if (eventName === "complete") {
              result = parsed as typeof result;
            } else if (eventName === "error") {
              streamError = String(parsed.error || "Không thể tạo giáo án lúc này.");
            }
          } catch {
            // Ignore malformed SSE comment/chunk
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || "";
          for (const block of blocks) {
            if (block.trim()) handleSseBlock(block);
          }
        }
        if (buffer.trim()) handleSseBlock(buffer);
        if (streamError) {
          throw new Error(streamError);
        }
      } else {
        const responseText = await response.text();
        if (responseText) {
          try {
            result = JSON.parse(responseText) as typeof result;
          } catch {
            const timedOut = response.status === 504 || /timeout|timed out|an error occurred/i.test(responseText);
            result = {
              error: response.status === 413
                ? "Ảnh SGK vượt giới hạn dung lượng máy chủ. Vui lòng xóa bớt ảnh hoặc tải lại ảnh để hệ thống tối ưu rồi thử lại."
                : timedOut
                  ? "Máy chủ đã hết thời gian xử lý giáo án. Lượt sử dụng không bị tính; vui lòng thử lại."
                  : `Máy chủ trả phản hồi không hợp lệ (HTTP ${response.status}). Vui lòng tải lại trang và thử lại.`,
            };
          }
        }
        if (!response.ok || !result.lesson) {
          throw new Error(result.error || `Không thể tạo giáo án (HTTP ${response.status}).`);
        }
      }

      if (!result.lesson) {
        throw new Error(result.error || "Không nhận được giáo án hoàn chỉnh từ máy chủ. Vui lòng thử lại.");
      }
      setLesson(result.lesson);
      setPedagogyAudit(result.pedagogyAudit || null);
      setIsSamplePreview(false);
      await loadCurrentUser();
      setToastMessage("Đã tạo và lưu giáo án vào lịch sử trong 7 ngày.");
    } catch (error) {
      if (stagedController?.signal.aborted) return;
      if (error instanceof StagedGenerationTerminalError) {
        handleStagedJobUpdate(error.job);
      }
      setGenerationError(error instanceof Error ? error.message : "Không thể tạo giáo án lúc này.");
    } finally {
      if (generationRunnerRef.current === stagedController) generationRunnerRef.current = null;
      setIsGenerating(false);
    }
  }


  function safeFileName() {
    return (lesson?.generalInfo.lessonTitle || "giao-an-eduplan-ai").replace(/[\\/:*?"<>|]/g, "-").slice(0, 80);
  }

  async function handleExportWord() {
    if (!lesson) return;
    try {
      await exportLessonToDocx(lesson, safeFileName());
      setGenerationError("");
      setToastMessage("Đã xuất file Word (.docx) có thể chỉnh sửa.");
    } catch (error) {
      setGenerationError(error instanceof Error ? error.message : "Không thể xuất file Word lúc này.");
    }
  }

  function handleOpenLesson(nextLesson: LessonPlan, _lessonId: string) {
    setLesson(nextLesson);
    setPedagogyAudit(null);
    setIsSamplePreview(false);
    setToastMessage("Đã mở giáo án từ lịch sử.");
    setMobileTab("preview");
    navigateWorkspaceSection("home");
  }

  function handleLoadSampleLesson() {
    setLesson(SAMPLE_DEMO_LESSON);
    setPedagogyAudit(SAMPLE_DEMO_AUDIT);
    setIsSamplePreview(true);
    setShowSgkComparison(false);
    setMobileTab("preview");
  }

  function handleCloseSampleLesson() {
    setLesson(null);
    setPedagogyAudit(null);
    setIsSamplePreview(false);
    setShowSgkComparison(false);
  }

  async function handleResendVerification() {
    setVerificationError("");
    setVerificationMessage("");
    if (!hasFirebaseClientConfig()) {
      setVerificationError("Thiếu Firebase Web App config nên chưa gửi được email xác minh.");
      return;
    }
    setIsSendingVerification(true);
    try {
      const current = getFirebaseClientAuth().currentUser;
      if (!current) throw new Error("Phiên Firebase đã hết hạn. Vui lòng đăng xuất rồi đăng nhập lại.");
      await sendEmailVerification(current, getEmailActionSettings());
      setVerificationMessage(`Đã gửi email xác minh tới ${user?.email || current.email}. Vui lòng kiểm tra Inbox, Spam hoặc Promotions.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error || "");
      if (/too-many-requests/i.test(message)) {
        setVerificationError("Firebase đang giới hạn gửi email do bấm quá nhiều lần. Vui lòng thử lại sau ít phút.");
      } else {
        setVerificationError(message || "Không thể gửi email xác minh lúc này.");
      }
    } finally {
      setIsSendingVerification(false);
    }
  }

  function navigateWorkspaceSection(section: PublicLandingSection) {
    setIsSupportOpen(false);
    setIsPlansVisible(false);
    setActiveSection(section);
    if (typeof window !== "undefined") {
      const targetPath = PUBLIC_SECTION_PATHS[section];
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ section }, "", targetPath);
      }
      document.title = PUBLIC_SECTION_TITLES[section];
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function openFeedbackWidget() {
    setIsSupportOpen(false);
    window.dispatchEvent(new Event("eduplan:open-feedback"));
  }

  function openGuide() {
    navigateWorkspaceSection("guide");
  }

  function goHome() {
    navigateWorkspaceSection("home");
  }

  function openFeatures() {
    navigateWorkspaceSection("features");
  }

  function openPlans() {
    setIsSupportOpen(false);
    setIsPlansVisible(true);
  }

  function openIntro() {
    navigateWorkspaceSection("intro");
  }

  /* ── Loading auth ── */
  if (!authLoaded) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="animate-fade-in glass-card rounded-2xl px-8 py-6 text-center shadow-soft">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-[3px] border-brand-200 border-t-brand-600" />
          <p className="text-sm font-semibold text-slate-600">Đang kiểm tra phiên đăng nhập...</p>
        </div>
      </main>
    );
  }

  /* ── Not logged in ── */
  if (!user) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC]">
        <AuthPanel onSessionReady={loadCurrentUser} />
      </div>
    );
  }

  /* ── Account disabled ── */
  if (user.disabled) {
    return (
      <div className="flex min-h-screen flex-col justify-between">
        <main className="flex flex-1 items-center justify-center px-4 py-8">
          <div className="animate-scale-in w-full max-w-xl rounded-3xl border border-red-100 bg-white p-8 text-center shadow-soft sm:p-10">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-red-600">EduPlan AI</p>
            <h1 className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">Tài khoản đã bị khóa</h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">
              {accountBlockedMessage(user.blockedReason, user.blockedReasonDetail)}
            </p>
            <button className="btn-secondary mt-7" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.reload(); }}>Đăng xuất</button>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  /* ── Email not verified ── */
  if (!user.emailVerified) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="animate-scale-in w-full max-w-xl rounded-3xl border border-slate-100 bg-white p-8 text-center shadow-soft sm:p-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-600">EduPlan AI</p>
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">Vui lòng xác minh email</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-500">
            Tài khoản <strong className="text-slate-700">{user.email}</strong> cần xác minh email trước khi tạo giáo án. Sau khi bấm link trong email, quay lại đây và bấm kiểm tra lại.
          </p>
          {verificationError ? (
            <div className="animate-slide-up mx-auto mt-5 max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold leading-5 text-red-700">{verificationError}</div>
          ) : null}
          {verificationMessage ? (
            <div className="animate-slide-up mx-auto mt-5 max-w-md rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold leading-5 text-emerald-700">{verificationMessage}</div>
          ) : null}
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button className="btn-primary" onClick={loadCurrentUser}>Tôi đã xác minh</button>
            <button className="btn-secondary disabled:opacity-50" disabled={isSendingVerification} onClick={handleResendVerification}>
              {isSendingVerification ? "Đang gửi..." : "Gửi lại email xác minh"}
            </button>
            <button className="btn-ghost text-slate-600" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.reload(); }}>Đăng xuất</button>
          </div>
        </div>
      </main>
    );
  }

  /* ── Main app ── */
  const isHomeSection = activeSection === "home";

  return (
    <main
      className={`app-shell animate-studio-enter min-h-screen bg-[#F4F7FB] pb-5 pt-[40px] ${
        isHomeSection ? "xl:flex xl:h-screen xl:flex-col xl:overflow-hidden xl:pb-3" : "flex flex-col"
      }`}
    >
      {/* ── SLIM 1/2-HEIGHT HEADER (40px) ── */}
      <header className="app-topbar">
        <div className="app-topbar-inner">
          <button type="button" className="app-brand-mark" onClick={goHome} aria-label="Về giao diện Soạn KHBD EduPlan AI">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white shadow-2xs ring-1 ring-slate-900/10">
              <Image
                src="/icon.png"
                alt="Logo EduPlan AI"
                width={24}
                height={24}
                sizes="24px"
                className="h-full w-full object-cover"
                priority
              />
            </div>
            <div className="flex items-center gap-1.5 text-left">
              <span>EduPlan AI</span>
              <small className="hidden md:inline">· CV 2345 · GDPT 2018</small>
            </div>
          </button>

          <nav className="support-nav" aria-label="Thanh điều hướng EduPlan AI">
            <button
              type="button"
              className={`support-nav-item ${isHomeSection && (!SHOW_PLANS_MANAGEMENT_UI || !isPlansVisible) ? "support-nav-active" : ""}`}
              title="Giao diện Soạn Kế hoạch bài dạy (KHBD)"
              onClick={goHome}
            >
              Soạn KHBD
              {isGenerating && !isHomeSection ? (
                <span className="ml-1.5 inline-flex h-2 w-2 rounded-full bg-brand-600 animate-pulse" aria-label="Đang soạn ở nền" />
              ) : null}
            </button>
            <button
              type="button"
              className={`support-nav-item ${activeSection === "features" ? "support-nav-active" : ""}`}
              title="Khám phá tính năng thực tế của EduPlan AI"
              onClick={openFeatures}
            >
              Tính năng
            </button>
            {SHOW_PLANS_MANAGEMENT_UI ? (
              <button type="button" className={`support-nav-item ${isPlansVisible ? "support-nav-active" : ""}`} title="Xem và quản lý các gói EduPlan AI" onClick={openPlans}>
                Quản lý gói
              </button>
            ) : null}
            <button
              type="button"
              className={`support-nav-item ${activeSection === "intro" ? "support-nav-active" : ""}`}
              title="Giới thiệu EduPlan AI"
              onClick={openIntro}
            >
              Giới thiệu
            </button>
            <div className="support-menu-wrap">
              <button
                type="button"
                className={`support-nav-item support-menu-button ${activeSection === "guide" ? "support-nav-active" : ""}`}
                aria-haspopup="menu"
                aria-expanded={isSupportOpen}
                onClick={() => setIsSupportOpen((current) => !current)}
              >
                Hỗ trợ
              </button>
              {isSupportOpen ? (
                <div className="support-menu-popover" role="menu" aria-label="Hỗ trợ EduPlan AI">
                  <p>Hỗ trợ & Hướng dẫn</p>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsSupportOpen(false);
                      openGuide();
                    }}
                  >
                    <strong>Hướng dẫn sử dụng</strong>
                    <span>Xem lại các bước từ tạo bài đến xuất Word</span>
                  </button>
                  <a href={ZALO_SUPPORT_GROUP_URL} target="_blank" rel="noreferrer" role="menuitem">
                    <strong>Nhóm Zalo hỗ trợ</strong>
                    <span>Cộng đồng hỗ trợ sử dụng tool</span>
                  </a>
                  <button type="button" role="menuitem" onClick={openFeedbackWidget}>
                    <strong>Gửi góp ý</strong>
                    <span>Mở hòm thư phản hồi</span>
                  </button>
                </div>
              ) : null}
            </div>
          </nav>

          <div className="app-topbar-actions">
            <div className="app-visit-pill">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-45" />
                <span className="relative block h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <p>Truy cập hôm nay:</p>
              <strong>
                {todayVisits === null ? "..." : todayVisits.toLocaleString("vi-VN")}{" "}
                <span>lượt</span>
              </strong>
            </div>

            <span className="hidden h-3.5 w-px bg-slate-200 lg:inline-block" aria-hidden="true" />

            <UserMenu user={user} onUserChange={loadCurrentUser} onOpenLesson={handleOpenLesson} />
          </div>
        </div>
      </header>

      {SHOW_PLANS_MANAGEMENT_UI ? (
        <PlansModal isOpen={isPlansVisible} onClose={() => setIsPlansVisible(false)} user={user} onUserChange={loadCurrentUser} />
      ) : null}

      {/* ── NON-INTERRUPTING LIVE GENERATION STATUS BAR (when browsing full-page sections while AI is working) ── */}
      {!isHomeSection && (isGenerating || toastMessage) ? (
        <div className="mx-auto mt-3 w-full max-w-[1440px] px-4 sm:px-6 lg:px-7">
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-sm ring-1 ${
              isGenerating
                ? "bg-brand-50 text-brand-900 ring-brand-200"
                : "bg-emerald-50 text-emerald-900 ring-emerald-200"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {isGenerating ? (
                <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
              ) : (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-black text-white">
                  ✓
                </span>
              )}
              <span className="truncate">
                {isGenerating
                  ? `AI vẫn đang soạn giáo án ở nền (${liveProgress?.percent ?? 15}% · ${liveProgress?.label || "Đang xử lý"}) — không bị gián đoạn`
                  : toastMessage}
              </span>
            </div>
            <button
              type="button"
              onClick={goHome}
              className="min-h-[34px] shrink-0 rounded-xl bg-brand-600 px-3.5 py-1 text-xs font-bold text-white shadow-xs transition hover:bg-brand-700 active:scale-[0.98]"
            >
              {isGenerating ? "Quay lại xem tiến trình ➔" : "Xem giáo án A4 ➔"}
            </button>
          </div>
        </div>
      ) : null}

      {/* ── FULL-SCREEN NAV SECTIONS (Tính năng / Hướng dẫn / Giới thiệu) ── */}
      {activeSection === "features" ? (
        <div className="flex flex-1 flex-col">
          <FeaturesFullScreenSection onNavigate={navigateWorkspaceSection} />
        </div>
      ) : null}
      {activeSection === "guide" ? (
        <div className="flex flex-1 flex-col">
          <GuideFullScreenSection onNavigate={navigateWorkspaceSection} />
        </div>
      ) : null}
      {activeSection === "intro" ? (
        <div className="flex flex-1 flex-col">
          <IntroFullScreenSection onNavigate={navigateWorkspaceSection} />
        </div>
      ) : null}

      {/* ── PERSISTENT STUDIO WORKSPACE (kept mounted with CSS hidden so active generation NEVER interrupts!) ── */}
      <div className={isHomeSection ? "flex min-h-0 flex-1 flex-col" : "hidden"} aria-hidden={!isHomeSection}>
        {/* ── FULL-BLEED 4-LAYER STUDIO HERO BANNER WITH ROTATING DONG SON DRUM (GPT DESIGN) ── */}
        <StudioHeroBanner />

        <div className="mx-auto w-full max-w-[1680px] px-3 pt-1 sm:px-4 lg:px-5 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col">

        {/* Mobile View Switcher (< xl) */}
        <div className="mb-3 flex xl:hidden items-center rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-900/5">
          <button
            type="button"
            className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 active:scale-[0.98] ${
              mobileTab === "form"
                ? "bg-brand-600 text-white shadow-sm shadow-brand-600/25"
                : "text-slate-500 hover:text-slate-900"
            }`}
            onClick={() => setMobileTab("form")}
          >
            <span>📝</span>
            <span>Soạn giáo án</span>
          </button>
          <button
            type="button"
            className={`relative flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-200 active:scale-[0.98] ${
              mobileTab === "preview"
                ? "bg-brand-600 text-white shadow-sm shadow-brand-600/25"
                : "text-slate-500 hover:text-slate-900"
            }`}
            onClick={() => setMobileTab("preview")}
          >
            <span>📄</span>
            <span>Xem giáo án A4</span>
            {lesson ? (
              <span className="flex h-2 w-2 rounded-full bg-emerald-400" />
            ) : isGenerating ? (
              <span className="h-2 w-2 animate-ping rounded-full bg-amber-400" />
            ) : null}
          </button>
        </div>

        {/* ── BODY: Form + Preview ── */}
        <div className="grid gap-4 xl:min-h-0 xl:flex-1 xl:grid-cols-[420px_1fr] xl:gap-5 xl:overflow-hidden">
          {/* Left: Form */}
          <div className={`xl:block xl:min-h-0 xl:overflow-hidden xl:pr-1 ${mobileTab === "form" ? "block" : "hidden"}`}>
            <LessonForm
              input={input}
              errors={errors}
              isGenerating={isGenerating}
              generationUsageLabel={generationUsageLabel(user)}
              onChange={handleChange}
              onGenerate={handleGenerate}
              onSelectedLessonMetaChange={(summary) => {
                setSelectedLessonSummary(summary);
                if (isSamplePreview && summary) {
                  setLesson(null);
                  setPedagogyAudit(null);
                  setIsSamplePreview(false);
                }
              }}
            />
          </div>

          {/* Right: Preview */}
          <div className={`fixed-preview-pane xl:flex xl:min-h-0 xl:flex-col xl:overflow-hidden ${mobileTab === "preview" ? "block" : "hidden"}`}>
            {/* Config error banner */}
            {pipelineConfigError ? (
              <div className="toast-banner mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold leading-5 text-amber-900 shadow-sm">
                <span className="flex-1">{pipelineConfigError}</span>
                <button
                  type="button"
                  className="rounded-lg border border-amber-400 bg-white px-3 py-1 text-xs font-bold text-amber-800 shadow-xs hover:bg-amber-100"
                  onClick={() => {
                    setPipelineConfigError("");
                    setPipelineConfigLoaded(false);
                    void loadEffectiveClientGenerationPipelineMode({
                      publicMode: CLIENT_GENERATION_PIPELINE_MODE,
                    })
                      .then((mode) => {
                        setGenerationPipelineMode(mode);
                        setPipelineConfigLoaded(true);
                      })
                      .catch((err) => {
                        setPipelineConfigError(
                          err instanceof ClientGenerationConfigError
                            ? err.message
                            : "Không thể tải cấu hình. Vui lòng thử lại sau.",
                        );
                        setPipelineConfigLoaded(false);
                      });
                  }}
                >
                  Tải lại cấu hình
                </button>
              </div>
            ) : null}

            {/* Error banner */}
            {generationError ? (
              <div className="toast-banner mb-2.5 shrink-0 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold leading-5 text-red-700 shadow-sm">
                {generationError}
              </div>
            ) : null}

            {generationJob && !isGenerating && generationJob.status !== "completed" ? (
              <GenerationProgressCard
                job={generationJob}
                isActive={isGenerating}
                isCancelling={isCancellingGeneration}
                onResume={() => { void handleResumeStagedGeneration(generationJob.id); }}
                onCancel={() => { void handleCancelStagedGeneration(); }}
              />
            ) : null}

            {lesson && !isGenerating ? (
              <div className="mb-2.5 shrink-0">
                <PreviewToolbar
                  onExportWord={handleExportWord}
                  inline
                  periodNumbers={normalizedPeriods(lesson).map((p) => p.periodNumber)}
                  canCompareSgk={!isSamplePreview && input.uploadedAssets.length > 0}
                  isComparingSgk={showSgkComparison}
                  onToggleCompareSgk={() => setShowSgkComparison((v) => !v)}
                  isSamplePreview={isSamplePreview}
                  onCloseSample={handleCloseSampleLesson}
                />
              </div>
            ) : null}

            <PedagogyAuditCard
              audit={pedagogyAudit}
              sgkPageCount={isSamplePreview ? 2 : input.uploadedAssets.length}
              sgvRange={isSamplePreview ? "tr. 208–210" : (input.useTeacherGuide ? selectedLessonSummary?.sgvRange : undefined)}
              isSample={isSamplePreview}
            />

            {/* Success toast */}
            {toastMessage ? (
              <div className="toast-banner mb-2.5 shrink-0 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 shadow-sm">
                {toastMessage}
              </div>
            ) : null}

            {/* Preview */}
            <div className="xl:min-h-0 xl:flex-1 xl:overflow-hidden">
              <LessonPreview
                lesson={lesson}
                isGenerating={isGenerating}
                lessonInput={input}
                liveProgress={liveProgress}
                liveProgressHistory={liveProgressHistory}
                uploadedAssets={input.uploadedAssets}
                selectedLesson={selectedLessonSummary}
                useTeacherGuide={input.useTeacherGuide ?? true}
                onLoadSampleLesson={handleLoadSampleLesson}
                showSgkComparison={showSgkComparison}
                onCloseSgkComparison={() => setShowSgkComparison(false)}
                onCancelGeneration={
                  generationJob && !isTerminalGenerationJob(generationJob)
                    ? () => { void handleCancelStagedGeneration(); }
                    : undefined
                }
                isCancellingGeneration={isCancellingGeneration}
                stagedGenerationNote={
                  generationJob && !isTerminalGenerationJob(generationJob)
                    ? `Lưu ý: Đóng tab trình duyệt sẽ tạm ngắt phiên gửi yêu cầu; khi mở lại hệ thống tự tiếp tục từ trạm lưu gần nhất.${
                        generationJob.currentStage === "ocr" &&
                        generationJob.stageCursor.position < generationJob.stageCursor.total
                          ? " Nếu đang xử lý ảnh SGK, vui lòng giữ nguyên tab để hoàn tất nhận diện trang sách."
                          : ""
                      }`
                    : undefined
                }
              />
            </div>
          </div>
        </div>
        </div>
      </div>
    </main>
  );
}
