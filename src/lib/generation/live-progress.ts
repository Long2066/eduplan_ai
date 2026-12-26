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
  subject?: string;
  lessonTitle?: string;
  sgvLoaded?: boolean;
  issueCount?: number;
  repairApplied?: boolean;
};

export type LiveGenerationProgressCallback = (event: LiveGenerationProgressEvent) => void;
