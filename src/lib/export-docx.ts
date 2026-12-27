import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { docxMathParts, injectMathIntoDocx, sanitizeXmlText } from "@/lib/docx-math";
import { ensureNonEmptyOutcomes, lessonHeadingTitle, safeStringArray, sanitizeMaterialList } from "@/lib/lesson-format";
import { assertSpecificLessonTitle } from "@/lib/lesson-title";
import { activityDocumentBlock, lessonDocumentHeading, normalizedPeriods } from "@/lib/lesson-document-model";
import type { ActivityDocumentOptions, LessonDocumentHeading } from "@/lib/lesson-document-model";
import type { LessonActivity, LessonActivityVisual, LessonPlan, PeriodPlan } from "@/types/lesson";

const BLUE = "1F4E79";
const BRIGHT_BLUE = "0070C0";
const RED = "C00000";
const BLACK = "000000";
const TABLE_HEADER = "D9EAF7";

const cm = (value: number) => Math.round(value * 567);
const singleBorder = { style: BorderStyle.SINGLE, size: 8, color: BLACK };
const noBorder = { style: BorderStyle.NONE, size: 0, color: BLACK };

function text(content: string, options: { bold?: boolean; italic?: boolean; color?: string; size?: number } = {}) {
  return new TextRun({
    text: sanitizeXmlText(content),
    font: "Times New Roman",
    size: options.size || 28,
    bold: options.bold,
    italics: options.italic,
    color: options.color || BLACK,
  });
}

function decodeBase64ToBytes(b64: string): Uint8Array | null {
  try {
    const clean = b64.replace(/\s+/g, "");
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(clean, "base64"));
    }
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function detectDocxImageType(mimeType: string | undefined, data: Uint8Array): "png" | "jpg" | "gif" | "bmp" {
  const mime = (mimeType || "").toLowerCase();
  if (mime.includes("jpeg") || mime.includes("jpg") || (data[0] === 0xff && data[1] === 0xd8)) return "jpg";
  if (mime.includes("gif") || (data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46)) return "gif";
  if (mime.includes("bmp") || (data[0] === 0x42 && data[1] === 0x4d)) return "bmp";
  return "png";
}

function paragraph(
  children: TextRun[] | string,
  options: { alignment?: (typeof AlignmentType)[keyof typeof AlignmentType]; spacingAfter?: number } = {},
) {
  return new Paragraph({
    children: typeof children === "string" ? mathRuns(children) : children,
    alignment: options.alignment || AlignmentType.JUSTIFIED,
    spacing: { after: options.spacingAfter ?? 60 },
  });
}

function mathRuns(
  content: string,
  options: { bold?: boolean; italic?: boolean; color?: string; size?: number; breakFirst?: boolean } = {},
) {
  return docxMathParts(sanitizeXmlText(content)).map((part, index) =>
    new TextRun({
      text: part.type === "text" ? sanitizeXmlText(part.value) : part.marker,
      font: "Times New Roman",
      size: options.size || 28,
      bold: options.bold,
      italics: options.italic,
      color: options.color || BLACK,
      break: options.breakFirst && index === 0 ? 1 : undefined,
    }),
  );
}

function paragraphWithBreaks(
  content: string,
  options: { alignment?: (typeof AlignmentType)[keyof typeof AlignmentType]; spacingAfter?: number; bold?: boolean; italic?: boolean; color?: string; size?: number } = {},
) {
  return new Paragraph({
    children: content.split("\n").flatMap((line, idx) => mathRuns(line, {
      size: options.size,
      bold: options.bold,
      italic: options.italic,
      color: options.color,
      breakFirst: idx > 0,
    })),
    alignment: options.alignment || AlignmentType.JUSTIFIED,
    spacing: { after: options.spacingAfter ?? 50 },
  });
}

function sectionTitle(title: string) {
  return paragraph([text(title, { bold: true, color: BLUE, size: 30 })], { spacingAfter: 80 });
}

function subTitle(title: string) {
  return paragraph([text(title, { bold: true })], { spacingAfter: 40 });
}

function dashList(items: unknown) {
  return safeStringArray(items).map((item) => paragraph([text("- "), ...mathRuns(item)], { spacingAfter: 25 }));
}

function blankLine() {
  return paragraph("........................................................................................................................................", { spacingAfter: 20 });
}

function cell(children: (Paragraph | Table)[], options: { header?: boolean; topBorder?: boolean; bottomBorder?: boolean } = {}) {
  return new TableCell({
    children,
    verticalAlign: VerticalAlign.TOP,
    width: { size: 50, type: WidthType.PERCENTAGE },
    margins: { top: 120, bottom: 120, left: 120, right: 120 },
    shading: options.header ? { type: ShadingType.CLEAR, fill: TABLE_HEADER } : undefined,
    borders: {
      top: options.topBorder === false ? noBorder : singleBorder,
      bottom: options.bottomBorder === false ? noBorder : singleBorder,
      left: singleBorder,
      right: singleBorder,
    },
  });
}

function singleVisualParagraphs(vis: LessonActivityVisual, isInline = false): Paragraph[] {
  if (!vis.dataUrl) return [];
  let bytes: Uint8Array | null = null;
  let mimeType: string | undefined;
  const match = vis.dataUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (match) {
    mimeType = match[1];
    bytes = decodeBase64ToBytes(match[2]);
  } else if (typeof window === "undefined" && (vis.dataUrl.startsWith("/") || vis.dataUrl.startsWith("public/"))) {
    try {
      const fs = eval("require")("fs");
      const path = eval("require")("path");
      const cleanPath = vis.dataUrl.replace(/^\/?(public\/)?/, "");
      const fullPath = path.join(process.cwd(), "public", cleanPath);
      if (fs.existsSync(fullPath)) {
        bytes = new Uint8Array(fs.readFileSync(fullPath));
      }
    } catch {
      bytes = null;
    }
  }

  if (!bytes || bytes.byteLength === 0) return [];

  try {
    const imageType = detectDocxImageType(mimeType, bytes);
    const maxWidth = isInline ? 300 : 260;
    const maxTargetHeight = isInline ? 200 : 180;
    let targetWidth = Math.min(vis.widthPx || maxWidth, maxWidth);
    const aspect = (vis.heightPx && vis.widthPx) ? vis.heightPx / vis.widthPx : 0.65;
    let targetHeight = Math.round(targetWidth * aspect);
    if (targetHeight > maxTargetHeight) {
      targetHeight = maxTargetHeight;
      targetWidth = Math.round(targetHeight / aspect);
    }

    const paragraphs: Paragraph[] = [];

    if (isInline) {
      paragraphs.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 50, after: 30 },
          children: [
            new ImageRun({
              data: bytes,
              type: imageType,
              transformation: {
                width: targetWidth,
                height: targetHeight,
              },
            }),
          ],
        }),
      );
      if (vis.caption) {
        paragraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 40 },
            children: [
              text(`(Hình: ${vis.caption})`, { italic: true, size: 20, color: "555555" }),
            ],
          }),
        );
      }
    } else {
      const label = vis.caption?.includes("Mẫu chữ")
        ? "* Mẫu chữ viết chuẩn"
        : "* Ảnh học liệu minh họa";

      paragraphs.push(
        metadataParagraph(label, vis.caption || "Hình ảnh trích xuất từ SGK", "1F4E79"),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 50 },
          children: [
            new ImageRun({
              data: bytes,
              type: imageType,
              transformation: {
                width: targetWidth,
                height: targetHeight,
              },
            }),
          ],
        }),
      );
    }

    return paragraphs;
  } catch {
    return [];
  }
}

function teacherVisualParagraphs(visuals?: LessonActivityVisual[]): Paragraph[] {
  if (!visuals?.length) return [];
  return visuals.flatMap((vis) => singleVisualParagraphs(vis, false));
}

function activityCellTeacher(activity: LessonActivity, index: number, displayOptions: ActivityDocumentOptions = {}) {
  const block = activityDocumentBlock(activity, index, displayOptions);
  return [
    paragraph(mathRuns(block.heading, { bold: true }), { spacingAfter: 50 }),
    metadataParagraph("* Mục tiêu", block.objective),
    ...(block.products
      ? [metadataParagraph("* Sản phẩm/đánh giá", block.products, "1F4E79")]
      : []),
    ...activityDetailParagraphs(block),
    ...teacherVisualParagraphs(block.unplacedVisuals),
    new Paragraph({
      children: [text("* Cách tiến hành:", { bold: true, italic: true, color: BRIGHT_BLUE })],
      spacing: { after: 50 },
    }),
  ];
}

function metadataParagraph(
  label: string,
  value: string,
  color = "263746",
) {
  return new Paragraph({
    spacing: { after: 45 },
    children: [
      text(`${label}: `, { bold: true, color }),
      ...mathRuns(value, { color }),
    ],
  });
}

function activityDetailParagraphs(block: ReturnType<typeof activityDocumentBlock>) {
  const colors = {
    neutral: "263746",
    success: "1E5A45",
    support: "7A4D12",
    extension: "604289",
  } as const;
  return block.details.map((detail) => metadataParagraph(detail.label, detail.text, colors[detail.tone]));
}

function activitiesTable(activities: LessonActivity[], displayOptions: ActivityDocumentOptions = {}) {
  const activityRows = activities.flatMap((activity, index) => {
    const block = activityDocumentBlock(activity, index, displayOptions);
    const rows = [
      new TableRow({
        children: [cell(activityCellTeacher(activity, index, displayOptions), { topBorder: false, bottomBorder: false }), cell([paragraph("")], { topBorder: false, bottomBorder: false })],
      }),
      ...block.actionPairs.map(
        (pair, pairIndex) => {
          const teacherParagraphs: Paragraph[] = [
            paragraphWithBreaks(`- ${pair.teacher}`, { spacingAfter: pair.visual ? 30 : 25 }),
          ];
          if (pair.visual) {
            teacherParagraphs.push(...singleVisualParagraphs(pair.visual, true));
          }
          return new TableRow({
            children: [
              cell(teacherParagraphs, {
                topBorder: false,
                bottomBorder: pairIndex === block.actionPairs.length - 1,
              }),
              cell([paragraphWithBreaks(`- ${pair.student}`, { spacingAfter: 25 })], {
                topBorder: false,
                bottomBorder: pairIndex === block.actionPairs.length - 1,
              }),
            ],
          });
        },
      ),
    ];

    return rows;
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          cell([paragraph([text("Hoạt động của giáo viên", { bold: true })], { alignment: AlignmentType.CENTER })], { header: true }),
          cell([paragraph([text("Hoạt động của học sinh", { bold: true })], { alignment: AlignmentType.CENTER })], { header: true }),
        ],
      }),
      ...activityRows,
    ],
  });
}

function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

function hasUnresolvedBlockingErrors(lesson: LessonPlan): boolean {
  return Array.isArray(lesson.meta?.validationBlockingCodes) && lesson.meta.validationBlockingCodes.length > 0;
}

const DRAFT_BLOCKING_REVIEW_NOTICE =
  "[BẢN NHÁP CẦN GIÁO VIÊN RÀ SOÁT TRƯỚC KHI DẠY — Hệ thống còn ghi nhận mục cần kiểm tra lại về chuyên môn/an toàn]";

function periodChildren(lesson: LessonPlan, period: PeriodPlan) {
  const heading = lessonDocumentHeading(lesson, period);
  const outcomes = ensureNonEmptyOutcomes(period.outcomes || lesson.outcomes, heading.lessonTitle);
  const compact = lesson.meta?.plan === "free";
  const displayOptions: ActivityDocumentOptions = {
    compact,
    concise: true,
  };

  return [
    ...(hasUnresolvedBlockingErrors(lesson)
      ? [paragraph([text(DRAFT_BLOCKING_REVIEW_NOTICE, { bold: true, color: RED, size: 24 })], {
          alignment: AlignmentType.CENTER,
          spacingAfter: 70,
        })]
      : []),
    paragraph([text(heading.documentTitle, { bold: true, color: BLUE, size: 36 })], {
      alignment: AlignmentType.CENTER,
      spacingAfter: 90,
    }),
    paragraph([text(`${heading.schoolLabel} `, { bold: true }), text("................................")], { alignment: AlignmentType.LEFT, spacingAfter: 60 }),
    paragraph(
      [
        text("Lớp: ", { bold: true }),
        text(`${heading.grade} `),
        text("Sĩ số: ", { bold: true }),
        text("............................. "),
        text("Thời lượng: ", { bold: true }),
        text(
          lesson.generalInfo.periods && lesson.generalInfo.periods > 1
            ? `${heading.durationMinutes} phút (${lesson.generalInfo.periods} tiết)`
            : `${heading.durationMinutes} phút`,
        ),
      ],
      { alignment: AlignmentType.LEFT, spacingAfter: 60 },
    ),
    paragraph([text("Người dạy: ", { bold: true }), text("............................. "), text("Môn: ", { bold: true }), text(heading.subject)], {
      alignment: AlignmentType.LEFT,
      spacingAfter: 90,
    }),
    paragraph([text(lessonHeadingTitle(heading.lessonTitle), { bold: true, color: BRIGHT_BLUE, size: 34 })], {
      alignment: AlignmentType.CENTER,
      spacingAfter: 20,
    }),
    paragraph([text(heading.periodLabel, { bold: true, color: RED, size: 34 })], { alignment: AlignmentType.CENTER, spacingAfter: 70 }),
    paragraph([text(heading.dateLabel, { italic: true })], {
      alignment: AlignmentType.RIGHT,
      spacingAfter: 120,
    }),

    sectionTitle("I. YÊU CẦU CẦN ĐẠT"),
    subTitle("1. Kiến thức, kĩ năng:"),
    ...dashList(outcomes.knowledgeAndSkills),
    subTitle("2. Năng lực chung:"),
    ...dashList(outcomes.generalCompetencies),
    subTitle("3. Năng lực đặc thù môn học:"),
    ...dashList(outcomes.specificCompetencies),
    ...(outcomes.digitalCompetencies && outcomes.digitalCompetencies.length > 0 ? [
      subTitle("4. Năng lực số:"),
      ...dashList(outcomes.digitalCompetencies),
      subTitle("5. Phẩm chất:"),
    ] : [
      subTitle("4. Phẩm chất:"),
    ]),
    ...dashList(outcomes.qualities),

    sectionTitle("II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU"),
    subTitle("1. Giáo viên:"),
    ...dashList(sanitizeMaterialList(lesson.materials?.teacher)),
    subTitle("2. Học sinh:"),
    ...dashList(sanitizeMaterialList(lesson.materials?.students)),

    sectionTitle("III. TIẾN TRÌNH DẠY HỌC"),
    activitiesTable(period.activities, displayOptions),

    sectionTitle("IV. ĐIỀU CHỈNH SAU BÀI DẠY"),
    blankLine(),
    blankLine(),
    blankLine(),
    blankLine(),
  ];
}

function buildPeriodsTable(periods: PeriodPlan[], displayOptions: ActivityDocumentOptions = {}, heading?: LessonDocumentHeading) {
  const isMultiPeriod = periods.length > 1;
  const allRows: TableRow[] = [];

  periods.forEach((period) => {
    if (isMultiPeriod) {
      allRows.push(
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 2,
              children: [
                ...(period.periodNumber > 1 && heading ? [
                  paragraph(
                    [text(lessonHeadingTitle(heading.lessonTitle), { bold: true, color: BRIGHT_BLUE, size: 26 })],
                    { alignment: AlignmentType.CENTER, spacingAfter: 15 }
                  )
                ] : []),
                paragraph(
                  [text(`(TIẾT ${period.periodNumber})${period.focus ? `: ${period.focus.toUpperCase()}` : ""}`, { bold: true, color: RED, size: 28 })],
                  { alignment: AlignmentType.CENTER, spacingAfter: 30 }
                ),
              ],
              shading: { type: ShadingType.CLEAR, fill: "F2F4F7" },
              verticalAlign: VerticalAlign.CENTER,
              margins: { top: 100, bottom: 100, left: 120, right: 120 },
              borders: {
                top: singleBorder,
                bottom: singleBorder,
                left: singleBorder,
                right: singleBorder,
              },
            }),
          ],
        }),
      );
    }

    allRows.push(
      new TableRow({
        tableHeader: true,
        children: [
          cell([paragraph([text("Hoạt động của giáo viên", { bold: true })], { alignment: AlignmentType.CENTER })], { header: true }),
          cell([paragraph([text("Hoạt động của học sinh", { bold: true })], { alignment: AlignmentType.CENTER })], { header: true }),
        ],
      }),
    );

    const activityRows = period.activities.flatMap((activity, index) => {
      const block = activityDocumentBlock(activity, index, displayOptions);
      return [
        new TableRow({
          children: [
            cell(activityCellTeacher(activity, index, displayOptions), { topBorder: false, bottomBorder: false }),
            cell([paragraph("")], { topBorder: false, bottomBorder: false }),
          ],
        }),
        ...block.actionPairs.map(
          (pair, pairIndex) => {
            const teacherParagraphs: Paragraph[] = [
              paragraphWithBreaks(`- ${pair.teacher}`, { spacingAfter: pair.visual ? 30 : 25 }),
            ];
            if (pair.visual) {
              teacherParagraphs.push(...singleVisualParagraphs(pair.visual, true));
            }
            return new TableRow({
              children: [
                cell(teacherParagraphs, {
                  topBorder: false,
                  bottomBorder: pairIndex === block.actionPairs.length - 1,
                }),
                cell([paragraphWithBreaks(`- ${pair.student}`, { spacingAfter: 25 })], {
                  topBorder: false,
                  bottomBorder: pairIndex === block.actionPairs.length - 1,
                }),
              ],
            });
          },
        ),
      ];
    });

    allRows.push(...activityRows);
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: allRows,
  });
}

export function buildLessonDocxDocument(lesson: LessonPlan) {
  const lessonTitle = assertSpecificLessonTitle(
    lesson.generalInfo?.lessonTitle,
    lesson.generalInfo?.subject,
  );
  const documentLesson: LessonPlan = {
    ...lesson,
    generalInfo: { ...lesson.generalInfo, lessonTitle },
  };
  const periods = normalizedPeriods(documentLesson);
  const isMultiPeriod = periods.length > 1;
  const firstPeriod = periods[0];
  const heading = lessonDocumentHeading(documentLesson, firstPeriod);
  const outcomes = ensureNonEmptyOutcomes(documentLesson.outcomes, lessonTitle);
  const displayOptions: ActivityDocumentOptions = {
    compact: documentLesson.meta?.plan === "free",
    concise: true,
  };

  const children: Array<Paragraph | Table> = [];

  // 1. Header block: clean official CV 2345 print layout when passed; explicit draft notice ONLY if unresolved blocking errors remain (P1-06)
  if (hasUnresolvedBlockingErrors(documentLesson)) {
    children.push(
      paragraph([text(DRAFT_BLOCKING_REVIEW_NOTICE, { bold: true, color: RED, size: 24 })], {
        alignment: AlignmentType.CENTER,
        spacingAfter: 70,
      }),
    );
  }
  children.push(
    paragraph([text(heading.documentTitle, { bold: true, color: BLUE, size: 36 })], {
      alignment: AlignmentType.CENTER,
      spacingAfter: 90,
    }),
    paragraph([text(`${heading.schoolLabel} `, { bold: true }), text("................................")], { alignment: AlignmentType.LEFT, spacingAfter: 60 }),
    paragraph(
      [
        text("Lớp: ", { bold: true }),
        text(`${heading.grade} `),
        text("Sĩ số: ", { bold: true }),
        text("............................. "),
        text("Thời lượng: ", { bold: true }),
        text(`${heading.durationMinutes} phút${isMultiPeriod ? ` (${periods.length} tiết)` : ""}`),
      ],
      { alignment: AlignmentType.LEFT, spacingAfter: 60 },
    ),
    paragraph([text("Người dạy: ", { bold: true }), text("............................. "), text("Môn: ", { bold: true }), text(heading.subject)], {
      alignment: AlignmentType.LEFT,
      spacingAfter: 90,
    }),
    paragraph([text(lessonHeadingTitle(heading.lessonTitle), { bold: true, color: BRIGHT_BLUE, size: 34 })], {
      alignment: AlignmentType.CENTER,
      spacingAfter: 20,
    }),
    paragraph([text(isMultiPeriod ? `(TIẾT 1)` : heading.periodLabel, { bold: true, color: RED, size: 34 })], {
      alignment: AlignmentType.CENTER,
      spacingAfter: 70,
    }),
    paragraph([text(heading.dateLabel, { italic: true })], {
      alignment: AlignmentType.RIGHT,
      spacingAfter: 120,
    }),

    // I. YÊU CẦU CẦN ĐẠT (duy nhất 1 lần cho toàn bài)
    sectionTitle("I. YÊU CẦU CẦN ĐẠT"),
    subTitle("1. Kiến thức, kĩ năng:"),
    ...dashList(outcomes.knowledgeAndSkills),
    subTitle("2. Năng lực chung:"),
    ...dashList(outcomes.generalCompetencies),
    subTitle("3. Năng lực đặc thù môn học:"),
    ...dashList(outcomes.specificCompetencies),
    ...(outcomes.digitalCompetencies && outcomes.digitalCompetencies.length > 0 ? [
      subTitle("4. Năng lực số:"),
      ...dashList(outcomes.digitalCompetencies),
      subTitle("5. Phẩm chất:"),
    ] : [
      subTitle("4. Phẩm chất:"),
    ]),
    ...dashList(outcomes.qualities),

    // II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU (duy nhất 1 lần cho toàn bài)
    sectionTitle("II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU"),
    subTitle("1. Giáo viên:"),
    ...dashList(sanitizeMaterialList(documentLesson.materials?.teacher)),
    subTitle("2. Học sinh:"),
    ...dashList(sanitizeMaterialList(documentLesson.materials?.students)),

    // III. TIẾN TRÌNH DẠY HỌC (Toàn bộ 100% nằm trong bảng)
    sectionTitle("III. TIẾN TRÌNH DẠY HỌC"),
    buildPeriodsTable(periods, displayOptions, heading),

    // IV. ĐIỀU CHỈNH SAU BÀI DẠY (duy nhất 1 lần ở cuối bài dạy)
    sectionTitle("IV. ĐIỀU CHỈNH SAU BÀI DẠY"),
    blankLine(),
    blankLine(),
    blankLine(),
    blankLine(),
  );

  return new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: cm(1.8), bottom: cm(1.8), left: cm(1.6), right: cm(1.6) },
          },
        },
        children,
      },
    ],
  });
}

export async function prepareLessonVisualsForDocx(lesson: LessonPlan): Promise<LessonPlan> {
  const isBrowser = typeof window !== "undefined";

  const hasRelativeVisual = (activities?: LessonActivity[]) =>
    activities?.some((a) => a.teacherVisuals?.some((v) => v.dataUrl && !v.dataUrl.startsWith("data:")));

  const needConversion =
    hasRelativeVisual(lesson.activities) ||
    lesson.periodPlans?.some((p) => hasRelativeVisual(p.activities));

  if (!needConversion) return lesson;

  async function toBase64(url: string): Promise<string | null> {
    if (url.startsWith("data:")) return url;
    if (isBrowser) {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const blob = await res.blob();
        return await new Promise<string | null>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
      } catch {
        return null;
      }
    } else {
      if (url.startsWith("/api/taphuan/crop?")) {
        const resolver = (globalThis as unknown as { __eduplanResolveCropUrl?: (u: string) => Promise<string | null> }).__eduplanResolveCropUrl;
        if (typeof resolver === "function") {
          const resolved = await resolver(url);
          if (resolved) return resolved;
        }
      }
      try {
        const fs = eval("require")("fs");
        const path = eval("require")("path");
        const cleanPath = url.replace(/^\/?(public\/)?/, "");
        const fullPath = path.join(process.cwd(), "public", cleanPath);
        if (fs.existsSync(fullPath)) {
          const buf = fs.readFileSync(fullPath);
          return `data:image/png;base64,${buf.toString("base64")}`;
        }
      } catch {
        return null;
      }
    }
    return null;
  }

  const convertActivities = async (acts: LessonActivity[]) => {
    return Promise.all(
      acts.map(async (act) => {
        if (!act.teacherVisuals?.length) return act;
        const updated = await Promise.all(
          act.teacherVisuals.map(async (vis) => {
            if (!vis.dataUrl || vis.dataUrl.startsWith("data:")) return vis;
            const b64 = await toBase64(vis.dataUrl);
            return b64 ? { ...vis, dataUrl: b64 } : vis;
          }),
        );
        return { ...act, teacherVisuals: updated };
      }),
    );
  };

  const updatedPeriods = lesson.periodPlans
    ? await Promise.all(
        lesson.periodPlans.map(async (p) => ({
          ...p,
          activities: await convertActivities(p.activities || []),
        })),
      )
    : undefined;

  const updatedActivities = lesson.activities
    ? await convertActivities(lesson.activities)
    : [];

  return {
    ...lesson,
    periodPlans: updatedPeriods,
    activities: updatedActivities,
  };
}

export function resolveDocxDownloadFileName(lesson: LessonPlan, baseFileName: string): string {
  const cleanBase = baseFileName.replace(/\.docx$/i, "").trim() || "KHBD";
  if (hasUnresolvedBlockingErrors(lesson) && !/^BAN[-_ ]NHAP/i.test(cleanBase)) {
    return `BAN-NHAP-CAN-RA-SOAT-${cleanBase}`;
  }
  return cleanBase;
}

export async function exportLessonToDocx(lesson: LessonPlan, fileName: string) {
  const preparedLesson = await prepareLessonVisualsForDocx(lesson);
  const doc = buildLessonDocxDocument(preparedLesson);
  const packedBlob = await Packer.toBlob(doc);
  const blob = await injectMathIntoDocx(packedBlob);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${resolveDocxDownloadFileName(preparedLesson, fileName)}.docx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
