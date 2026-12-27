"use client";

import { useRef, useState } from "react";

import {
  facilityOptions,
  gradeOptions,
  hometownProvinceOptions,
  subjectOptions,
  subjectOptionsByGrade,
  studentProfileOptions,
  styleOptions,
  subjectSupportsBookVolume,
  teachingEnvironmentOptions,
} from "@/lib/defaults";
import { assetPreviewUrl, optimizeLessonImage } from "@/lib/client-image-processing";
import { findTaphuanBook, getTaphuanBookByKey } from "@/lib/taphuan-catalog";
import {
  MATH_THINKING_FOCUS_OPTIONS,
  getThinkingDevelopmentProfile,
  isMathSubjectLabel,
  normalizeMathThinkingFocus,
} from "@/lib/thinking-development";
import {
  TaphuanLessonSelector,
  type SelectedLessonAutoLoadPayload,
} from "./taphuan-lesson-selector";
import { TaphuanPagePickerModal } from "./taphuan-page-picker-modal";
import type { SelectedLessonSummary } from "./studio-empty-preview";
import type { FormErrors, LessonInput, UploadedAsset } from "@/types/lesson";

type LessonFormProps = {
  input: LessonInput;
  errors: FormErrors;
  isGenerating: boolean;
  generationUsageLabel: string;
  onChange: (next: LessonInput) => void;
  onGenerate: () => void;
  onSelectedLessonMetaChange?: (summary: SelectedLessonSummary | null) => void;
};

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1.5 text-xs font-medium text-red-600 animate-slide-up">{message}</p>;
}

function Label({ children, required, className = "" }: { children: React.ReactNode; required?: boolean; className?: string }) {
  return (
    <label className={`mb-1.5 block text-[12.5px] font-semibold leading-5 text-slate-700 ${className}`}>
      {children} {required ? <span className="text-red-500">*</span> : null}
    </label>
  );
}

function CompactToggleRow({
  checked,
  onChange,
  title,
  tooltip,
  badge,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  tooltip: string;
  badge?: string;
}) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 px-3.5 py-2 transition-colors hover:bg-slate-50/90">
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-xs font-semibold text-slate-800">{title}</span>
        {badge ? (
          <span className="shrink-0 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand-700">
            {badge}
          </span>
        ) : null}
        <span
          title={tooltip}
          aria-label={tooltip}
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-500 transition hover:bg-slate-200 hover:text-slate-700"
        >
          i
        </span>
      </div>
      <span className="relative inline-flex shrink-0 items-center">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="h-5 w-9 rounded-full bg-slate-200 transition-colors peer-checked:bg-brand-600 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 peer-focus-visible:ring-offset-2" />
        <span className="pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

export function LessonForm({
  input,
  errors,
  isGenerating,
  generationUsageLabel,
  onChange,
  onGenerate,
  onSelectedLessonMetaChange,
}: LessonFormProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showAssetTray, setShowAssetTray] = useState(false);
  const [advancedDraft, setAdvancedDraft] = useState<LessonInput | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [isOptimizingImages, setIsOptimizingImages] = useState(false);
  const [isAutoLoadingSgk, setIsAutoLoadingSgk] = useState(false);
  const [isPagePickerOpen, setIsPagePickerOpen] = useState(false);
  const latestInputRef = useRef(input);
  latestInputRef.current = input;
  const activeAutoLoadSeqRef = useRef(0);

  const selectedLessonBookKey = input.selectedLessonId?.includes("::")
    ? input.selectedLessonId.split("::")[0]
    : undefined;
  const currentTaphuanBook =
    (selectedLessonBookKey ? getTaphuanBookByKey(selectedLessonBookKey) : null)
    || findTaphuanBook(input.grade, input.subject, input.bookVolume);
  const advancedInput = advancedDraft || input;
  const advancedSelectedFacilities = advancedInput.facilities === "auto" ? [] : advancedInput.facilities;
  const selectedSubjectHasVolumes = subjectSupportsBookVolume(input.subject);
  const currentGradeSubjects = gradeOptions.includes(input.grade as (typeof gradeOptions)[number])
    ? subjectOptionsByGrade[input.grade as (typeof gradeOptions)[number]]
    : subjectOptions;

  function patch(next: Partial<LessonInput>) {
    onChange({ ...input, ...next });
  }

  function changeGrade(grade: string) {
    const nextSubjects = gradeOptions.includes(grade as (typeof gradeOptions)[number])
      ? subjectOptionsByGrade[grade as (typeof gradeOptions)[number]]
      : subjectOptions;
    const nextSubject = nextSubjects.includes(input.subject) ? input.subject : "";
    const hadSelectedLesson = Boolean(input.selectedLessonId);
    patch({
      grade,
      subject: nextSubject,
      bookVolume: "auto",
      selectedLessonId: undefined,
      teacherGuideContext: undefined,
      ...(hadSelectedLesson ? { lessonTitle: "", uploadedAssets: [] } : {}),
    });
    if (hadSelectedLesson) onSelectedLessonMetaChange?.(null);
  }

  function changeSubject(subject: string) {
    const hadSelectedLesson = Boolean(input.selectedLessonId);
    patch({
      subject,
      bookVolume: "auto",
      selectedLessonId: undefined,
      teacherGuideContext: undefined,
      ...(hadSelectedLesson ? { lessonTitle: "", uploadedAssets: [] } : {}),
    });
    if (hadSelectedLesson) onSelectedLessonMetaChange?.(null);
  }

  function cloneInput(value: LessonInput): LessonInput {
    return JSON.parse(JSON.stringify(value)) as LessonInput;
  }

  function patchAdvanced(next: Partial<LessonInput>) {
    setAdvancedDraft((current) => (current ? { ...current, ...next } : { ...cloneInput(input), ...next }));
  }

  function openAdvanced() {
    setAdvancedDraft(cloneInput(input));
    setShowAdvanced(true);
  }

  function cancelAdvanced() {
    setAdvancedDraft(null);
    setShowAdvanced(false);
  }

  function saveAdvanced() {
    if (advancedDraft) {
      onChange({
        ...input,
        style: advancedDraft.style,
        studentProfile: advancedDraft.studentProfile,
        teachingEnvironment: advancedDraft.teachingEnvironment,
        hometownProvince: advancedDraft.hometownProvince,
        localityNote: advancedDraft.localityNote,
        facilities: advancedDraft.facilities,
        specialRequest: advancedDraft.specialRequest,
      });
    }
    setAdvancedDraft(null);
    setShowAdvanced(false);
  }

  function toggleAdvancedFacility(value: string) {
    const current = advancedInput.facilities === "auto" ? [] : advancedInput.facilities;
    const exists = current.includes(value);
    patchAdvanced({ facilities: exists ? current.filter((item) => item !== value) : [...current, value] });
  }

  function isSupportedImage(file: File) {
    const name = file.name.toLowerCase();
    return file.type === "image/jpeg" || file.type === "image/png" || name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".jfif") || name.endsWith(".png");
  }

  async function createAsset(file: File, index: number, order: number): Promise<UploadedAsset> {
    const fallbackName = `Trang SGK ${order}`;
    const dataUrl = await optimizeLessonImage(file);
    const custom = file as unknown as { taphuanBookKey?: string; taphuanPage?: number };

    return {
      id: `${Date.now()}-${index}-${file.name || fallbackName}`,
      name: file.name || fallbackName,
      type: "image",
      order,
      dataUrl,
      mimeType: "image/jpeg",
      ...(custom.taphuanBookKey ? { taphuanBookKey: custom.taphuanBookKey } : {}),
      ...(typeof custom.taphuanPage === "number" ? { taphuanPage: custom.taphuanPage } : {}),
    };
  }

  async function addFiles(files: FileList | File[]) {
    const selectedFiles = Array.from(files);
    if (!selectedFiles.length || isOptimizingImages) return;

    const supportedFiles = selectedFiles.filter(isSupportedImage);
    if (!supportedFiles.length) {
      setUploadError("File chưa đúng định dạng. Vui lòng chọn ảnh JPG, JPEG, JFIF hoặc PNG.");
      return;
    }

    const remainingSlots = Math.max(0, 10 - input.uploadedAssets.length);
    if (!remainingSlots) {
      setUploadError("Mỗi lần tạo chỉ được dùng tối đa 10 ảnh SGK.");
      return;
    }

    const acceptedFiles = supportedFiles.slice(0, remainingSlots);
    const warnings: string[] = [];
    if (supportedFiles.length < selectedFiles.length) warnings.push("Đã bỏ qua file không phải JPG/PNG.");
    if (acceptedFiles.length < supportedFiles.length) warnings.push("Chỉ giữ tối đa 10 ảnh SGK.");
    setUploadError(warnings.join(" "));
    setIsOptimizingImages(true);
    try {
      const lastOrder = input.uploadedAssets.reduce((max, asset, index) => Math.max(max, asset.order ?? index + 1), 0);
      const assets: UploadedAsset[] = [];
      for (let index = 0; index < acceptedFiles.length; index += 1) {
        assets.push(await createAsset(acceptedFiles[index]!, index, lastOrder + index + 1));
      }
      if (assets.length) patch({ uploadedAssets: [...input.uploadedAssets, ...assets] });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Không thể tối ưu ảnh SGK.");
    } finally {
      setIsOptimizingImages(false);
    }
  }

  async function applyAutoLoadedLesson({ lesson, volume, files }: SelectedLessonAutoLoadPayload) {
    const loadSeq = activeAutoLoadSeqRef.current;
    setUploadError("");
    setIsOptimizingImages(true);
    try {
      const acceptedFiles = files.filter(isSupportedImage).slice(0, 10);
      const assets: UploadedAsset[] = [];
      for (let index = 0; index < acceptedFiles.length; index += 1) {
        // T03 guard: abort stale optimization immediately if user switched to another lesson or cleared selection
        if (
          loadSeq !== activeAutoLoadSeqRef.current
          || (latestInputRef.current.selectedLessonId && latestInputRef.current.selectedLessonId !== lesson.id)
        ) {
          return;
        }
        assets.push(await createAsset(acceptedFiles[index]!, index, index + 1));
      }
      const latest = latestInputRef.current;
      if (
        loadSeq !== activeAutoLoadSeqRef.current
        || (latest.selectedLessonId && latest.selectedLessonId !== lesson.id)
      ) {
        return;
      }
      onChange({
        ...latest,
        lessonTitle: lesson.title,
        periods: Math.max(1, Number(lesson.defaultPeriods) || latest.periods || 1),
        bookVolume: volume || (subjectSupportsBookVolume(latest.subject) ? latest.bookVolume : "auto"),
        selectedLessonId: lesson.id,
        useTeacherGuide: latest.useTeacherGuide ?? (lesson.sgvPages.length > 0),
        teacherGuideContext: undefined,
        uploadedAssets: assets,
      });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Không thể tối ưu ảnh SGK tự động.");
      throw error;
    } finally {
      setIsOptimizingImages(false);
    }
  }

  function removeAsset(asset: UploadedAsset) {
    patch({ uploadedAssets: input.uploadedAssets.filter((item) => item.id !== asset.id) });
  }

  function adjustPeriods(delta: number) {
    const next = Math.max(1, Math.min(10, (Number(input.periods) || 1) + delta));
    patch({ periods: next });
  }

  return (
    <section className="flex h-full min-h-0 flex-col rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/10">
      <div className="min-h-0 flex-1 overflow-y-auto p-3.5 pb-3">
        {/* Compact Studio Header */}
        <div className="mb-3 rounded-2xl bg-gradient-to-br from-slate-900 via-brand-950 to-brand-900 px-4 py-3 text-white shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[15px] font-extrabold tracking-tight text-white">
              Soạn Kế hoạch bài dạy
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200 ring-1 ring-white/15 tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              56 SGK · 56 SGV
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {/* ── SINGLE STREAMLINED CARD: Chọn Lớp, Môn & Bài học ── */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3.5">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <Label required>Lớp</Label>
                <select className="input-field min-h-[42px]" value={input.grade} onChange={(event) => changeGrade(event.target.value)}>
                  <option value="">Chọn lớp</option>
                  {gradeOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <FieldError message={errors.grade} />
              </div>
              <div>
                <Label required>Môn học</Label>
                <select className="input-field min-h-[42px]" value={input.subject} onChange={(event) => changeSubject(event.target.value)}>
                  <option value="">Chọn môn học</option>
                  {currentGradeSubjects.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <FieldError message={errors.subject} />
              </div>
            </div>

            <TaphuanLessonSelector
              grade={input.grade}
              subject={input.subject}
              bookVolume={input.bookVolume}
              selectedLessonId={input.selectedLessonId}
              useTeacherGuide={input.useTeacherGuide ?? true}
              uploadedCount={input.uploadedAssets.length}
              isBusy={isGenerating || isOptimizingImages}
              currentBook={currentTaphuanBook}
              onBookVolumeChange={(vol) => patch({ bookVolume: vol })}
              onToggleTeacherGuide={(enabled) => patch({ useTeacherGuide: enabled })}
              onAutoLoadingChange={setIsAutoLoadingSgk}
              onSelectLessonStart={(lesson, volume) => {
                activeAutoLoadSeqRef.current += 1;
                const book = getTaphuanBookByKey(lesson.bookKey);
                const sgkRange = lesson.sgkPrintedStart
                  ? lesson.sgkPrintedEnd > lesson.sgkPrintedStart
                    ? `tr. ${lesson.sgkPrintedStart}–${lesson.sgkPrintedEnd}`
                    : `tr. ${lesson.sgkPrintedStart}`
                  : undefined;
                const sgvRange = lesson.sgvPrintedStart
                  ? (lesson.sgvPrintedEnd && lesson.sgvPrintedEnd > lesson.sgvPrintedStart)
                    ? `tr. ${lesson.sgvPrintedStart}–${lesson.sgvPrintedEnd}`
                    : `tr. ${lesson.sgvPrintedStart}`
                  : undefined;
                onSelectedLessonMetaChange?.({
                  title: lesson.title,
                  bookTitle: book?.title,
                  sgkRange,
                  sgvRange,
                  sgvPageCount: lesson.sgvPages.length,
                  periods: lesson.defaultPeriods,
                });
                patch({
                  lessonTitle: lesson.title,
                  periods: Math.max(1, Number(lesson.defaultPeriods) || input.periods || 1),
                  bookVolume: volume || (selectedSubjectHasVolumes ? input.bookVolume : "auto"),
                  selectedLessonId: lesson.id,
                  useTeacherGuide: input.useTeacherGuide ?? (lesson.sgvPages.length > 0),
                  teacherGuideContext: undefined,
                });
              }}
              onLessonAutoLoaded={applyAutoLoadedLesson}
              onOpenManualPicker={() => setIsPagePickerOpen(true)}
              onUploadFromDevice={(files) => void addFiles(files)}
            />

            {/* Inline Quick Edit: Tên bài + Số tiết (no separate Step 2!) */}
            <div className="grid grid-cols-[1fr_auto] items-end gap-2.5 pt-0.5">
              <div className="min-w-0">
                <Label>Tên bài</Label>
                <input
                  className="input-field min-h-[42px]"
                  value={input.lessonTitle}
                  onChange={(event) => patch({ lessonTitle: event.target.value })}
                  placeholder="Tự điền khi chọn bài hoặc nhập tay..."
                />
              </div>
              <div>
                <Label required>Số tiết</Label>
                <div className="flex min-h-[42px] items-center rounded-xl border border-slate-200 bg-white px-1">
                  <button
                    type="button"
                    onClick={() => adjustPeriods(-1)}
                    disabled={input.periods <= 1}
                    aria-label="Giảm số tiết"
                    className="flex h-8 w-7 items-center justify-center rounded-lg text-sm font-bold text-slate-600 transition hover:bg-slate-100 disabled:opacity-35"
                  >
                    −
                  </button>
                  <input
                    className="w-9 bg-transparent text-center text-sm font-bold text-slate-900 tabular-nums focus:outline-none"
                    min={1}
                    max={10}
                    type="number"
                    value={input.periods}
                    onChange={(event) => patch({ periods: Math.max(1, Number(event.target.value) || 1) })}
                  />
                  <button
                    type="button"
                    onClick={() => adjustPeriods(1)}
                    disabled={input.periods >= 10}
                    aria-label="Tăng số tiết"
                    className="flex h-8 w-7 items-center justify-center rounded-lg text-sm font-bold text-slate-600 transition hover:bg-slate-100 disabled:opacity-35"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
            <FieldError message={errors.lessonTitle || errors.periods} />

            {/* Compact Collapsible SGK Pages Tray */}
            {input.uploadedAssets.length > 0 ? (
              <div className="overflow-hidden rounded-xl bg-slate-50/80 ring-1 ring-slate-900/5">
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setShowAssetTray((v) => !v)}
                    className="flex min-h-[32px] items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-brand-700"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="tabular-nums">Đã nạp {input.uploadedAssets.length}/10 trang SGK</span>
                    <span className="text-[10px] text-slate-400">{showAssetTray ? "▲" : "▼"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      activeAutoLoadSeqRef.current += 1;
                      patch({ uploadedAssets: [], selectedLessonId: undefined });
                      onSelectedLessonMetaChange?.(null);
                      setShowAssetTray(false);
                    }}
                    className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                  >
                    Xóa tất cả
                  </button>
                </div>

                {showAssetTray ? (
                  <div className="grid grid-cols-2 gap-2 border-t border-slate-200/70 p-2.5">
                    {input.uploadedAssets.map((asset, index) => {
                      const displayOrder = asset.order ?? index + 1;
                      return (
                        <div
                          key={asset.id}
                          className="group overflow-hidden rounded-lg border border-slate-200/80 bg-white shadow-sm"
                        >
                          {asset.type === "image" && assetPreviewUrl(asset) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={assetPreviewUrl(asset)}
                              alt={`Trang SGK ${displayOrder}: ${asset.name}`}
                              className="h-20 w-full object-cover"
                            />
                          ) : null}
                          <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                            <span className="truncate text-[10.5px] font-semibold text-slate-600 tabular-nums">
                              #{displayOrder} {asset.taphuanPage ? `Tr.${asset.taphuanPage}` : asset.name}
                            </span>
                            <button
                              type="button"
                              className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 hover:bg-red-100"
                              onClick={() => removeAsset(asset)}
                            >
                              Xóa
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}

            {isOptimizingImages ? (
              <p className="text-xs font-semibold text-brand-600 animate-pulse">
                Đang tối ưu ảnh SGK...
              </p>
            ) : null}

            <FieldError message={uploadError || (input.uploadedAssets.length ? undefined : errors.uploadedAssets)} />
          </div>

          {/* ── COMPACT 3-SWITCH OPTIONS BLOCK (Zero verbose paragraphs) ── */}
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
            <CompactToggleRow
              checked={Boolean(input.useTeacherGuide)}
              onChange={(checked) => patch({ useTeacherGuide: checked })}
              title="Tự động đối chiếu Sách giáo viên"
              tooltip="AI tự đọc mục tiêu, gợi ý tổ chức và đáp án chuẩn từ đúng các trang SGV của bài đã chọn."
              badge="SGV"
            />
            <CompactToggleRow
              checked={input.allowAiInference}
              onChange={(checked) => patch({ allowAiInference: checked })}
              title="Cho phép AI tự suy luận phần còn thiếu"
              tooltip="Tự suy luận phần yêu cầu cần đạt hoặc chi tiết còn thiếu theo nội dung SGK, môn và lớp."
            />
            <CompactToggleRow
              checked={Boolean(input.enableDigitalCompetency)}
              onChange={(checked) => {
                patch({ enableDigitalCompetency: checked });
                if (showAdvanced) patchAdvanced({ enableDigitalCompetency: checked });
              }}
              title="Tích hợp Năng lực số (TT 02/2025)"
              tooltip="Tự động bổ sung Yêu cầu cần đạt năng lực số Bậc 1 và hoạt động số khả thi cho học sinh."
              badge="NLS"
            />
            {(() => {
              const thinkingProfile = getThinkingDevelopmentProfile(input.subject);
              const isMathSelected = isMathSubjectLabel(input.subject);
              const activeMathFocus = normalizeMathThinkingFocus(input.mathThinkingFocus);
              return (
                <div>
                  <CompactToggleRow
                    checked={Boolean(input.enableThinkingDevelopment)}
                    onChange={(checked) => {
                      patch({
                        enableThinkingDevelopment: checked,
                        ...(checked && !input.mathThinkingFocus ? { mathThinkingFocus: "auto" } : {}),
                      });
                      if (showAdvanced) {
                        patchAdvanced({ enableThinkingDevelopment: checked });
                      }
                    }}
                    title={thinkingProfile.toggleLabel}
                    tooltip={thinkingProfile.tooltip}
                    badge={thinkingProfile.badge}
                  />
                  {input.enableThinkingDevelopment && isMathSelected ? (
                    <div className="border-t border-slate-100 bg-brand-50/45 px-3 py-2.5">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-brand-800">
                          Trọng tâm tư duy Toán học
                        </span>
                        <span className="text-[10.5px] font-medium text-slate-500">
                          Chọn 1 mũi nhọn
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Chọn trọng tâm phát triển tư duy Toán học">
                        {MATH_THINKING_FOCUS_OPTIONS.map((opt) => {
                          const isSelected = activeMathFocus === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              title={opt.description}
                              onClick={() => patch({ mathThinkingFocus: opt.id })}
                              className={`min-h-[34px] rounded-xl px-2.5 py-1 text-[11.5px] font-bold transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
                                isSelected
                                  ? "bg-brand-600 text-white shadow-xs"
                                  : "bg-white text-slate-700 ring-1 ring-slate-900/10 hover:bg-brand-50 hover:text-brand-700"
                              }`}
                            >
                              {opt.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })()}
          </div>

          {/* ── Advanced toggle ── */}
          <button
            type="button"
            onClick={() => (showAdvanced ? cancelAdvanced() : openAdvanced())}
            className="flex min-h-[42px] w-full items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 text-left text-xs font-bold text-slate-700 transition hover:bg-slate-50 hover:text-brand-700"
          >
            <span>Tùy chọn nâng cao</span>
            <span className="text-[11px] font-semibold text-slate-400">
              {showAdvanced ? "▲ Đóng" : "▼ Mở rộng"}
            </span>
          </button>

          {/* ── Advanced panel ── */}
          {showAdvanced ? (
            <div className="animate-slide-up space-y-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <div>
                <Label>Phong cách giáo án</Label>
                <select className="input-field min-h-[42px]" value={advancedInput.style} onChange={(event) => patchAdvanced({ style: event.target.value as LessonInput["style"] })}>
                  {styleOptions.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Đối tượng học sinh</Label>
                  <select className="input-field min-h-[42px]" value={advancedInput.studentProfile} onChange={(event) => patchAdvanced({ studentProfile: event.target.value === "Auto" ? "auto" : event.target.value })}>
                    {studentProfileOptions.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Môi trường học</Label>
                  <select className="input-field min-h-[42px]" value={advancedInput.teachingEnvironment} onChange={(event) => patchAdvanced({ teachingEnvironment: event.target.value === "Auto" ? "auto" : event.target.value })}>
                    {teachingEnvironmentOptions.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Quê hương / Tỉnh</Label>
                  <select className="input-field min-h-[42px]" value={advancedInput.hometownProvince} onChange={(event) => patchAdvanced({ hometownProvince: event.target.value === "Auto" ? "auto" : event.target.value })}>
                    <option value="auto">Auto</option>
                    {hometownProvinceOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Ghi chú địa phương</Label>
                  <input
                    className="input-field min-h-[42px]"
                    value={advancedInput.localityNote}
                    onChange={(event) => patchAdvanced({ localityNote: event.target.value })}
                    placeholder="Xã/phường, làng nghề..."
                  />
                </div>
              </div>

              <div>
                <Label>Cơ sở vật chất</Label>
                <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5">
                  <input id="facility-auto" type="checkbox" className="accent-brand-600" checked={advancedInput.facilities === "auto"} onChange={(event) => patchAdvanced({ facilities: event.target.checked ? "auto" : [] })} />
                  <label htmlFor="facility-auto" className="text-xs font-semibold text-slate-600">
                    Auto – tự chọn theo bối cảnh
                  </label>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {facilityOptions.map((option) => (
                    <label key={option} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition cursor-pointer ${
                      advancedSelectedFacilities.includes(option)
                        ? "border-brand-300 bg-brand-50/50 text-brand-700 font-semibold"
                        : "border-slate-100 bg-white text-slate-600 hover:border-slate-200 hover:bg-slate-50"
                    } ${advancedInput.facilities === "auto" ? "opacity-40 pointer-events-none" : ""}`}>
                      <input type="checkbox" className="accent-brand-600" disabled={advancedInput.facilities === "auto"} checked={advancedSelectedFacilities.includes(option)} onChange={() => toggleAdvancedFacility(option)} />
                      {option}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <Label>Yêu cầu đặc biệt</Label>
                <textarea
                  className="input-field min-h-20 resize-y"
                  value={advancedInput.specialRequest}
                  onChange={(event) => patchAdvanced({ specialRequest: event.target.value })}
                  placeholder="Ví dụ: thêm trò chơi, tăng hoạt động nhóm..."
                />
              </div>

              <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-col gap-2 border-t border-slate-100 bg-white/95 p-3 backdrop-blur-sm sm:flex-row sm:justify-end">
                <button type="button" onClick={cancelAdvanced} className="btn-ghost">
                  Hủy
                </button>
                <button type="button" onClick={saveAdvanced} className="btn-primary">
                  Lưu tùy chọn
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* ── CTA Button ── */}
      <div className="shrink-0 border-t border-slate-100 px-3.5 pb-3.5 pt-3">
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating || isOptimizingImages || isAutoLoadingSgk}
          className="group relative w-full overflow-hidden rounded-xl bg-gradient-to-r from-brand-700 via-brand-600 to-brand-700 px-5 py-3.5 text-sm font-extrabold text-white shadow-btn-primary transition-all duration-300 hover:-translate-y-0.5 hover:shadow-btn-hover disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
        >
          <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-[1.5s] group-hover:translate-x-full" />
          <span className="relative flex items-center justify-center gap-3">
            {isGenerating || isOptimizingImages || isAutoLoadingSgk ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                {isGenerating ? "AI đang soạn giáo án..." : isAutoLoadingSgk ? "Đang nạp trang SGK..." : "Đang tối ưu ảnh SGK..."}
              </>
            ) : (
              <span className="flex flex-col items-center leading-tight">
                <span>Tạo giáo án ngay</span>
                <span className="mt-0.5 text-[11px] font-semibold text-white/80 tabular-nums">
                  {generationUsageLabel}
                </span>
              </span>
            )}
          </span>
        </button>
      </div>

      {currentTaphuanBook && isPagePickerOpen ? (
        <TaphuanPagePickerModal
          isOpen={isPagePickerOpen}
          onClose={() => setIsPagePickerOpen(false)}
          book={currentTaphuanBook}
          remainingSlots={Math.max(0, 10 - input.uploadedAssets.length)}
          onPagesSelected={async (files) => {
            await addFiles(files);
          }}
        />
      ) : null}
    </section>
  );
}
