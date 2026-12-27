export type LiveGenerationStageId =
  | "ocr"
  | "sgv"
  | "blueprint"
  | "draft"
  | "audit"
  | "repair"
  | "save"
  | "completed";

export type LiveGenerationProgressEvent = {
  stage: LiveGenerationStageId;
  percent: number;
  label: string;
  detail: string;
  periodNumber?: number;
  totalPeriods?: number;
  phaseLabel?: string;
  subject?: string;
  lessonTitle?: string;
  sgvLoaded?: boolean;
  issueCount?: number;
  repairApplied?: boolean;
};

export type LiveGenerationProgressCallback = (event: LiveGenerationProgressEvent) => void;

type StagedJobProgressLike = {
  status: string;
  currentStage: string;
  progress: {
    percent: number;
    message: string;
    currentPeriod?: number | null;
    totalPeriods?: number | null;
    currentPhase?: string | null;
  };
  stageCursor?: { position: number; total: number };
  inputSummary?: {
    subject?: string;
    grade?: string;
    lessonTitle?: string;
    periods?: number;
  };
};

const STAGED_STAGE_TO_LIVE: Record<string, LiveGenerationStageId> = {
  initialize: "ocr",
  ocr: "ocr",
  "source-preparation": "ocr",
  "source-facts": "sgv",
  "section-outcomes": "sgv",
  blueprint: "blueprint",
  "lesson-map": "blueprint",
  "period-blueprint": "blueprint",
  "section-materials": "blueprint",
  "period-phase": "draft",
  "period-generation": "draft",
  "section-assessment": "draft",
  assembly: "audit",
  "subject-validation": "audit",
  "final-validation": "audit",
  repair: "repair",
  "phase-repair": "repair",
  persistence: "save",
  "quota-settlement": "save",
  completed: "completed",
};

const STAGED_STAGE_LABELS: Record<string, string> = {
  initialize: "Khởi tạo quy trình soạn Kế hoạch bài dạy",
  ocr: "Đọc & nhận diện nội dung trang SGK",
  "source-preparation": "Chuẩn hóa dữ liệu nguồn SGK & SGV",
  "source-facts": "Trích xuất sự kiện & ngữ cảnh nguồn",
  "section-outcomes": "Xác định mục tiêu & yêu cầu cần đạt",
  blueprint: "Thiết kế khung tiến trình bài dạy",
  "lesson-map": "Lập bản đồ bài học theo CV 2345",
  "period-blueprint": "Thiết kế khung từng tiết học",
  "section-materials": "Soạn thiết bị & học liệu dạy học",
  "period-phase": "Soạn chi tiết hoạt động GV–HS từng tiết",
  "period-generation": "Soạn kịch bản từng tiết học",
  "section-assessment": "Soạn hồ sơ đánh giá học sinh",
  assembly: "Ghép hoàn chỉnh toàn bộ Kế hoạch bài dạy",
  "subject-validation": "Kiểm định sư phạm & đặc thù môn học",
  repair: "Tự động sửa và chuẩn hóa lỗi cục bộ",
  "phase-repair": "Tinh chỉnh hoạt động chưa đạt chuẩn",
  "final-validation": "Kiểm định tổng thể trước khi xuất bản",
  persistence: "Lưu giáo án & đồng bộ lịch sử",
  "quota-settlement": "Hoàn tất đóng gói bản in A4",
  completed: "Hoàn tất Kế hoạch bài dạy",
};

const STAGED_PHASE_LABELS: Record<string, string> = {
  warmup: "Khởi động",
  explore: "Khám phá",
  practice: "Luyện tập",
  apply: "Vận dụng",
};

const DEFAULT_PHASE_NAMES = ["Khởi động", "Khám phá", "Luyện tập", "Vận dụng"];

export function stagedJobToLiveProgress(
  job: StagedJobProgressLike,
  fallback?: { subject?: string; lessonTitle?: string; periods?: number },
): LiveGenerationProgressEvent {
  const stage: LiveGenerationStageId =
    job.status === "completed"
      ? "completed"
      : (STAGED_STAGE_TO_LIVE[job.currentStage] ?? "ocr");

  const percent =
    job.status === "completed"
      ? 100
      : Math.min(99, Math.max(1, Math.round(job.progress.percent)));

  let periodNumber: number | undefined;
  let phaseLabel: string | undefined;

  if (
    (job.currentStage === "period-phase" || job.currentStage === "phase-repair") &&
    job.stageCursor &&
    job.stageCursor.total > 0 &&
    job.stageCursor.position < job.stageCursor.total
  ) {
    periodNumber = Math.floor(job.stageCursor.position / 4) + 1;
    const phaseMod = Math.abs(job.stageCursor.position % 4);
    phaseLabel = DEFAULT_PHASE_NAMES[phaseMod] || `Hoạt động ${phaseMod + 1}`;
  } else {
    if (typeof job.progress.currentPeriod === "number" && job.progress.currentPeriod > 0) {
      periodNumber = job.progress.currentPeriod;
    }
    if (job.progress.currentPhase) {
      phaseLabel = STAGED_PHASE_LABELS[job.progress.currentPhase] || job.progress.currentPhase;
    }
  }

  const totalPeriods = job.progress.totalPeriods || job.inputSummary?.periods || fallback?.periods || 1;
  const baseLabel = STAGED_STAGE_LABELS[job.currentStage] || job.currentStage;
  const label =
    periodNumber && totalPeriods > 1
      ? `${baseLabel} — Tiết ${periodNumber}/${totalPeriods}${phaseLabel ? ` (${phaseLabel})` : ""}`
      : phaseLabel
        ? `${baseLabel} — ${phaseLabel}`
        : baseLabel;

  return {
    stage,
    percent,
    label,
    detail: job.progress.message || "Đang xử lý dữ liệu kế hoạch bài dạy...",
    periodNumber,
    totalPeriods,
    phaseLabel,
    subject: job.inputSummary?.subject || fallback?.subject,
    lessonTitle: job.inputSummary?.lessonTitle || fallback?.lessonTitle,
    repairApplied: stage === "repair",
  };
}
