import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { Packer } from "docx";
import { assembleStagedLesson, healPeriodActivityDurations, postProcessSingleShotLesson } from "./assembly";
import { reassembleStagedRepairs } from "./repair";
import { validateStagedLesson } from "./subject-validation";
import { finalizeStagedLesson } from "./final-validation";
import { attachSgkCropsToActivities } from "./sgk-crop";
import { ensureLessonDigitalCompetencies } from "@/lib/digital-competency";
import { buildLessonDocxDocument, resolveDocxDownloadFileName } from "@/lib/export-docx";
import { injectMathIntoDocx } from "@/lib/docx-math";
import { validateSubjectSafetyAndFeasibility } from "@/lib/subject-safety-validator";
import { canonicalSubjectNames } from "@/lib/subject-catalog";
import {
  buildMathPeriodPrompt,
  buildNaturalSocialPeriodPrompt,
  buildSubjectPrompt,
  buildVietnamesePeriodPrompt,
} from "@/lib/subject-prompts";
import type { StagedBlueprintArtifact } from "./blueprint";
import type { StagedPeriodArtifact } from "./period-generation";
import type { LessonActivity, LessonInput, PeriodPlan, UploadedAsset } from "@/types/lesson";

function makeBaseInput(subject: string, grade = "Lớp 4", periods = 2): LessonInput {
  return {
    subject,
    grade,
    lessonTitle: `Bài 4. Chủ đề thực nghiệm môn ${subject}`,
    book: "Kết nối tri thức với cuộc sống",
    bookVolume: "auto",
    periods,
    duration: 35,
    hometownProvince: "auto",
    localityNote: "",
    studentProfile: "auto",
    teachingEnvironment: "auto",
    facilities: "auto",
    style: "Dạy thật trên lớp",
    specialRequest: "",
    allowAiInference: true,
    useTeacherGuide: true,
    teacherGuideContext: "[SGV Trang 24] Mục tiêu: Hướng dẫn tổ chức hoạt động thực hành theo chuẩn SGV.",
    enableDigitalCompetency: true,
    enableThinkingDevelopment: true,
    uploadedAssets: [],
  };
}

function makeFourPhaseActivities(subject: string, periodNumber: number): LessonActivity[] {
  return [
    {
      phase: "Khởi động",
      title: `Trò chơi mở đầu tiết ${periodNumber}`,
      objective: `Tạo hứng thú và kết nối kiến thức nền vào tiết ${periodNumber} môn ${subject}.`,
      durationMinutes: 4,
      teacherActions: [
        "- GV tổ chức trò chơi miệng nhanh toàn lớp gợi mở chủ đề bài học.",
        "- GV đặt câu hỏi dẫn dắt và chốt nhiệm vụ trọng tâm của tiết học.",
      ],
      studentActions: [
        "- HS hào hứng tham gia trò chơi theo hiệu lệnh của GV.",
        "- HS trả lời câu hỏi gợi mở và xác định nhiệm vụ học tập.",
      ],
      learningProducts: ["Câu trả lời miệng kết nối vào bài học của học sinh."],
    },
    {
      phase: "Khám phá",
      title: `Khám phá kiến thức trọng tâm tiết ${periodNumber}`,
      objective: `Học sinh quan sát ngữ liệu/hình ảnh trang ${24 + periodNumber} SGK để rút ra nhận xét có căn cứ.`,
      durationMinutes: 16,
      teacherActions: [
        `- GV chiếu tranh/sơ đồ SGK trang ${24 + periodNumber} và giao nhiệm vụ quan sát theo cặp.`,
        "- GV hỏi gợi mở: “Vì sao em nhận ra đặc điểm đó? Chi tiết nào làm bằng chứng?”; hỗ trợ học sinh yếu bằng câu hỏi lựa chọn.",
        "- GV mời đại diện các cặp báo cáo, đối chiếu dự đoán và chốt kiến thức trọng tâm (theo OCR).",
      ],
      studentActions: [
        `- HS quan sát kĩ hình ảnh trang ${24 + periodNumber} SGK, trao đổi theo cặp và ghi nhận dấu hiệu chính.`,
        "- HS chỉ vào chi tiết làm bằng chứng và giải thích lí do; HS hoàn thành sớm nêu thêm nhận xét mở rộng.",
      ],
      learningProducts: ["Phiếu/câu trả lời nêu đặc điểm trọng tâm có dẫn chứng từ SGK."],
      supportForStudentsNeedingHelp: ["Gợi ý bằng thẻ từ khóa và câu hỏi lựa chọn 2 phương án."],
      extensionForEarlyFinishers: ["So sánh thêm điểm giống và khác giữa hai hình ảnh/tình huống."],
    },
    {
      phase: "Luyện tập",
      title: `Thực hành nhiệm vụ tiết ${periodNumber}`,
      objective: `Học sinh thực hành áp dụng quy trình/kiến thức vừa khám phá để tạo sản phẩm môn ${subject}.`,
      durationMinutes: 10,
      teacherActions: [
        "- GV nêu yêu cầu thực hành, tiêu chí sản phẩm và lưu ý an toàn khi dùng dụng cụ.",
        "- GV quan sát từng bàn, đặt câu hỏi tháo gỡ lỗi thường gặp và tổ chức nhận xét đồng đẳng theo cặp.",
      ],
      studentActions: [
        "- HS thực hành cá nhân/nhóm tạo sản phẩm theo tiêu chí và giữ an toàn, gọn sạch.",
        "- HS đổi sản phẩm/kết quả với bạn, nêu một điểm đạt và một góp ý cải tiến có lí do.",
      ],
      learningProducts: [`Sản phẩm thực hành tiết ${periodNumber} môn ${subject} đạt tiêu chí.`],
      supportForStudentsNeedingHelp: ["Chia nhỏ thao tác từng bước kèm khung gợi ý."],
      extensionForEarlyFinishers: ["Thử thêm một phương án cải tiến/biến thể sáng tạo và giải thích."],
    },
    {
      phase: "Vận dụng",
      title: `Kết nối đời sống tiết ${periodNumber}`,
      objective: "Học sinh vận dụng điều đã học vào tình huống thực tế gần gũi.",
      durationMinutes: 5,
      teacherActions: [
        "- GV nêu tình huống thực tế gần gũi ở lớp học/gia đình và mời 2–3 HS chia sẻ cách vận dụng.",
        "- GV nhận xét, ghi nhận ý tưởng phù hợp và dặn dò chuẩn bị cho tiết học tiếp theo.",
      ],
      studentActions: [
        "- HS nêu cách xử lí hoặc ý tưởng vận dụng cụ thể kèm lí do ngắn gọn.",
        "- HS lắng nghe nhận xét, thu dọn đồ dùng gọn gàng.",
      ],
      learningProducts: ["Ý tưởng hoặc hành động vận dụng thực tế cụ thể của học sinh."],
    },
  ];
}

describe("Multi-Subject Adversarial QA Suite (12 Subjects × T01–T12)", () => {
  it("T01 + T11 + Mĩ thuật 4 regression: 4-period lesson heals metadata, merges 3 canonical art competencies, stamps digital in ONLY 1 period, avoids unnecessary AI repair, exports clean DOCX without red warning, and is 100% idempotent", async () => {
    const input: LessonInput = {
      ...makeBaseInput("Mĩ thuật", "Lớp 4", 4),
      lessonTitle: "Vẻ đẹp trong cuộc sống",
    };

    const bp: StagedBlueprintArtifact = {
      subjectKind: "default",
      mode: "chunked",
      model: "gpt-6-luna",
      provider: "gateway",
      fallbackUsed: false,
      promptSource: "ocr",
      blueprint: {
        subject: "Mĩ thuật",
        lessonTitle: "Vẻ đẹp trong cuộc sống",
        periods: [{ periodNumber: 1 }, { periodNumber: 2 }, { periodNumber: 3 }, { periodNumber: 4 }],
      },
    };

    const periods: StagedPeriodArtifact[] = [1, 2, 3, 4].map((pNum) => {
      const acts = makeFourPhaseActivities("Mĩ thuật", pNum);
      if (pNum >= 3) {
        acts[2]!.teacherActions.push("GV hướng dẫn HS dùng giấy vẽ A4, màu sáp hoặc đất nặn, kéo và keo dán an toàn.");
        acts[2]!.studentActions.push("HS sử dụng giấy vẽ A4, màu sáp, đất nặn, kéo và keo dán để tạo hình sản phẩm.");
      }
      const term = pNum === 4 ? "mĩ thuật" : "thẩm mĩ";
      const period: PeriodPlan = {
        periodNumber: pNum,
        focus:
          pNum === 3
            ? "Tìm hiểu quy trình và bắt đầu thực hành sản phẩm. Phần SGK: hình minh họa các bước thực hiện sản phẩm mĩ thuật ở trang 29–30."
            : `Trọng tâm sư phạm tiết ${pNum} bài Vẻ đẹp trong cuộc sống`,
        outcomes: {
          generalCompetencies: [
            `Tự chủ và tự học: chủ động quan sát và thực hiện nhiệm vụ tạo hình ở tiết ${pNum}.`,
            `Giao tiếp và hợp tác: trao đổi với bạn và góp ý sản phẩm có căn cứ ở tiết ${pNum}.`,
          ],
          specificCompetencies: [
            `Quan sát và nhận thức ${term}: nhận diện hình ảnh, bố cục và màu sắc ở tiết ${pNum}.`,
            `Sáng tạo và ứng dụng ${term}: lựa chọn vật liệu và thể hiện ý tưởng ở tiết ${pNum}.`,
            `Phân tích và đánh giá ${term}: giới thiệu và nhận xét sản phẩm có lí do ở tiết ${pNum}.`,
          ],
          qualities: [
            `Chăm chỉ: tập trung hoàn thành nhiệm vụ học tập ở tiết ${pNum}.`,
            `Trách nhiệm: giữ gìn dụng cụ, thu dọn vật liệu gọn sạch ở tiết ${pNum}.`,
          ],
          knowledgeAndSkills: [
            `Nhận biết và thực hiện được yêu cầu trọng tâm tiết ${pNum} của chủ đề Vẻ đẹp trong cuộc sống.`,
          ],
        },
        activities: acts,
        handoff: {
          learned: `Hoàn thành trọng tâm tiết ${pNum}`,
          unresolvedRisks: [],
          nextBridge: pNum < 4 ? `Kết nối sang tiết ${pNum + 1}` : "Trưng bày góc học tập",
        },
      };
      return {
        subjectKind: "default",
        periodNumber: pNum,
        model: "gpt-6-luna",
        provider: "gateway",
        fallbackUsed: false,
        period,
        handoff: period.handoff || null,
      };
    });

    const assembled = await assembleStagedLesson(input, bp, periods, "free");
    const lesson = assembled.lesson;

    // 1. Canonical competency merging: 3 art competencies (NOT 6 split between thẩm mĩ / mĩ thuật)
    expect(lesson.outcomes.specificCompetencies).toHaveLength(3);
    expect(lesson.outcomes.specificCompetencies.map((s) => s.split(":")[0])).toEqual([
      "Quan sát và nhận thức thẩm mĩ",
      "Sáng tạo và ứng dụng thẩm mĩ",
      "Phân tích và đánh giá thẩm mĩ",
    ]);

    // 2. Materials enriched with essential Mĩ thuật supplies (giấy vẽ, màu sáp, đất nặn, kéo, keo dán)
    const allStudentMats = lesson.materials.students.join(" | ").toLowerCase();
    expect(allStudentMats).toMatch(/giấy vẽ/);
    expect(allStudentMats).toMatch(/màu/);
    expect(allStudentMats).toMatch(/đất nặn/);
    expect(allStudentMats).toMatch(/kéo/);

    // 3. Assessment synthesized per TT 27/2020 (never empty)
    expect(lesson.assessment.criteria.length).toBeGreaterThanOrEqual(3);
    expect(lesson.assessment.evidence.length).toBeGreaterThanOrEqual(3);
    expect(lesson.assessment.comments.length).toBeGreaterThanOrEqual(1);

    // 4. Period 3 focus sanitized (no "Phần SGK:" leak, no "OCR", no "học sinh yếu")
    expect(lesson.periodPlans?.[2]?.focus).not.toMatch(/Phần SGK:/i);
    const fullLessonJson = JSON.stringify(lesson);
    expect(fullLessonJson).not.toMatch(/\bOCR\b/i);
    expect(fullLessonJson).not.toMatch(/\bhọc sinh yếu\b/i);

    // 5. Digital Competency (TT 02/2025) integrated into ONLY 1 optimal period (Period 4 showcase), NOT stamped 4/4!
    const periodsWithDigitalStep = (lesson.periodPlans || []).filter((p) =>
      p.activities.some((a) => a.teacherActions.some((t) => /tích hợp Năng lực số/i.test(t))),
    );
    expect(periodsWithDigitalStep).toHaveLength(1);
    expect(periodsWithDigitalStep[0]?.periodNumber).toBe(4);

    // 6. Zero leading dashes "- " in normalized teacherActions/studentActions & exact 1:1 pairing
    for (const p of lesson.periodPlans || []) {
      const sumMins = p.activities.reduce((s, a) => s + (a.durationMinutes || 0), 0);
      expect(sumMins).toBe(35);
      for (const a of p.activities) {
        expect(a.teacherActions.length).toBe(a.studentActions.length);
        expect(a.successCriteria?.length).toBeGreaterThan(0);
        expect(a.timeBreakdown).toBeDefined();
        for (const line of [...a.teacherActions, ...a.studentActions]) {
          expect(line.startsWith("- ")).toBe(false);
        }
      }
    }

    // 7. Validation & Finalize: 0 errors, route straight to final-validation (0 wasted AI repairs!), validationStatus === "passed"
    const validation = validateStagedLesson(input, assembled, bp);
    expect(validation.summary.errors).toBe(0);
    expect(validation.route).toBe("final-validation");
    expect(validation.repairTargets).toEqual([]);

    const finalized = finalizeStagedLesson(input, assembled, bp);
    expect(finalized.canPersist).toBe(true);
    expect(finalized.lesson.meta.validationStatus).toBe("passed");

    // 8. T11 Idempotency: running ensureLessonDigitalCompetencies 3 times produces identical output
    const pass2 = ensureLessonDigitalCompetencies(input, finalized.lesson);
    const pass3 = ensureLessonDigitalCompetencies(input, pass2);
    expect(pass3.periodPlans).toEqual(finalized.lesson.periodPlans);
    expect(pass3.outcomes.digitalCompetencies).toEqual(finalized.lesson.outcomes.digitalCompetencies);

    // 9. DOCX export has zero red warning banner and zero "- - GV"
    const doc = buildLessonDocxDocument(finalized.lesson);
    const docxBuf = await Packer.toBuffer(doc);
    const zip = await JSZip.loadAsync(docxBuf);
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("KẾ HOẠCH BÀI DẠY");
    expect(xml).not.toContain("Lưu ý: Giáo án do AI hỗ trợ tạo lập");
    expect(xml).not.toContain("- - GV");
    expect(xml).not.toContain("Phần SGK:");
  });

  it("T02 + T04 + T10: SGK cropper skips oral warmup games, matches printed SGK pages with book offset + semantic keywords, and uses generous padding for LS&ĐL maps", async () => {
    // lop-4-mi-thuat has sgkPageOffset = 1, so taphuanPage 26 = printed page 25, taphuanPage 27 = printed page 26, taphuanPage 32 = printed page 31
    const assets: UploadedAsset[] = [
      {
        id: "mt-26",
        name: "lop-4-mi-thuat-trang-26.jpg",
        type: "image",
        taphuanBookKey: "lop-4-mi-thuat",
        taphuanPage: 26,
        detectedVisuals: [
          { type: "illustration", label: "Ảnh làng nghề làm tương truyền thống", box: { ymin: 120, xmin: 80, ymax: 420, xmax: 480 } },
          { type: "illustration", label: "Ảnh hai bà cháu âu yếm", box: { ymin: 120, xmin: 510, ymax: 420, xmax: 900 } },
        ],
      },
      {
        id: "mt-27",
        name: "lop-4-mi-thuat-trang-27.jpg",
        type: "image",
        taphuanBookKey: "lop-4-mi-thuat",
        taphuanPage: 27,
        detectedVisuals: [
          { type: "illustration", label: "Tranh sáp màu phong cảnh mùa gặt", box: { ymin: 150, xmin: 100, ymax: 520, xmax: 880 } },
        ],
      },
      {
        id: "mt-32",
        name: "lop-4-mi-thuat-trang-32.jpg",
        type: "image",
        taphuanBookKey: "lop-4-mi-thuat",
        taphuanPage: 32,
        detectedVisuals: [
          { type: "illustration", label: "Mô hình biểu diễn thời trang", box: { ymin: 300, xmin: 100, ymax: 520, xmax: 480 } },
        ],
      },
    ];

    const activities: LessonActivity[] = [
      {
        phase: "Khởi động",
        title: "Chiếc khung cửa sổ – điều đẹp em từng thấy",
        objective: "Khơi gợi trải nghiệm",
        durationMinutes: 4,
        teacherActions: ["GV giơ khung giấy rỗng mời HS tưởng tượng một cảnh đẹp quanh mình."],
        studentActions: ["HS chia sẻ miệng cảnh đẹp từng thấy."],
      },
      {
        phase: "Khám phá",
        title: "Đọc câu chuyện trong ảnh đời thường",
        objective: "Quan sát ảnh SGK trang 25",
        durationMinutes: 16,
        teacherActions: ["GV chiếu ảnh SGK trang 25 gồm cảnh làm tương và hai bà cháu để HS quan sát."],
        studentActions: ["HS mô tả nhân vật và hoạt động làm tương."],
      },
      {
        phase: "Luyện tập",
        title: "Nhìn tranh trang 26, nói điều mắt thấy",
        objective: "Nhận xét tranh phong cảnh trang 26",
        durationMinutes: 10,
        teacherActions: ["GV chiếu bức tranh phong cảnh mùa gặt ở SGK trang 26 và yêu cầu nhận xét màu sắc."],
        studentActions: ["HS thảo luận cặp đôi về bức tranh trang 26."],
      },
      {
        phase: "Vận dụng",
        title: "Phác mảnh giấy ý tưởng",
        objective: "Ghi nhanh ý tưởng",
        durationMinutes: 5,
        teacherActions: ["GV mời HS viết 3 từ khóa ý tưởng ra giấy."],
        studentActions: ["HS ghi ý tưởng."],
      },
    ];

    const cropped = await attachSgkCropsToActivities(activities, assets, {
      subject: "Mĩ thuật",
      grade: 4,
      periodNumber: 1,
      totalPeriods: 4,
      preferCropUrl: true,
    });

    // T04: Oral warmup gets NO visual!
    expect(cropped[0]?.teacherVisuals).toBeUndefined();
    // Khám phá gets printed page 25 (taphuanPage=26) "làm tương"!
    expect(cropped[1]?.teacherVisuals?.[0]?.caption).toContain("làm tương");
    expect(cropped[1]?.teacherVisuals?.[0]?.dataUrl).toContain("page=26");
    // Luyện tập gets printed page 26 (taphuanPage=27) "mùa gặt"!
    expect(cropped[2]?.teacherVisuals?.[0]?.caption).toContain("mùa gặt");
    expect(cropped[2]?.teacherVisuals?.[0]?.dataUrl).toContain("page=27");

    // T10: Lịch sử và Địa lí map gets generous pad=0.13 so map legend (chú giải) is not clipped
    const geoAssets: UploadedAsset[] = [
      {
        id: "lsdl-10",
        name: "lop-4-lich-su-va-dia-li-trang-10.jpg",
        type: "image",
        taphuanBookKey: "lop-4-lich-su-va-dia-li",
        taphuanPage: 10,
        detectedVisuals: [
          { type: "diagram", label: "Lược đồ địa hình vùng Trung du và miền núi Bắc Bộ", box: { ymin: 100, xmin: 100, ymax: 700, xmax: 900 } },
        ],
      },
    ];
    const geoActs: LessonActivity[] = [
      {
        phase: "Khám phá",
        title: "Đọc lược đồ địa hình",
        objective: "Xác định vị trí dựa vào bảng chú giải lược đồ",
        durationMinutes: 15,
        teacherActions: ["GV chiếu lược đồ địa hình và hướng dẫn HS đọc bảng chú giải."],
        studentActions: ["HS chỉ lược đồ theo chú giải."],
      },
    ];
    const geoCropped = await attachSgkCropsToActivities(geoActs, geoAssets, {
      subject: "Lịch sử và Địa lí",
      grade: 4,
      preferCropUrl: true,
    });
    expect(geoCropped[0]?.teacherVisuals?.[0]?.dataUrl).toContain("pad=0.13");
  });

  it("T05: Grade 1 Tập viết in an offline-only classroom never injects fake digital tasks and embeds verified handwriting sample", async () => {
    const input: LessonInput = {
      ...makeBaseInput("Tiếng Việt", "Lớp 1", 1),
      lessonTitle: "Bài 31. an ăn ân",
      facilities: ["Bảng đen / phấn", "Tranh in / thẻ từ"],
      enableDigitalCompetency: true,
    };

    const bp: StagedBlueprintArtifact = {
      subjectKind: "vietnamese",
      mode: "chunked",
      model: "gpt-6-luna",
      provider: "gateway",
      fallbackUsed: false,
      promptSource: "ocr",
      blueprint: { lessonTitle: "Bài 31. an ăn ân", periods: [{ periodNumber: 1 }] },
    };

    const p1: StagedPeriodArtifact = {
      subjectKind: "vietnamese",
      periodNumber: 1,
      model: "gpt-6-luna",
      provider: "gateway",
      fallbackUsed: false,
      handoff: null,
      period: {
        periodNumber: 1,
        focus: "Học vần và tập viết an, ăn, ân",
        outcomes: {
          generalCompetencies: ["Tự chủ và tự học: chủ động ghép thẻ chữ và viết bảng con."],
          specificCompetencies: ["Năng lực ngôn ngữ: đọc đúng và viết đúng cỡ chữ vần an, ăn, ân."],
          qualities: ["Chăm chỉ: rèn chữ viết cẩn thận, sạch đẹp."],
          knowledgeAndSkills: ["Đọc và viết đúng các vần an, ăn, ân vào bảng con và vở Tập viết."],
        },
        activities: [
          ...makeFourPhaseActivities("Tiếng Việt", 1).slice(0, 2),
          {
            phase: "Luyện tập",
            title: "Tập viết bảng con vần an, ăn, ân",
            objective: "Viết đúng quy trình và độ cao ô li vần an, ăn, ân.",
            durationMinutes: 10,
            teacherActions: ["GV viết mẫu vần an trên khung ô li bảng lớp, nêu điểm đặt bút và dừng bút."],
            studentActions: ["HS quan sát, viết trên không và luyện viết bảng con vần an, ăn, ân."],
            learningProducts: ["Chữ viết vần an, ăn, ân trên bảng con đúng độ cao 2 ô li."],
          },
          makeFourPhaseActivities("Tiếng Việt", 1)[3]!,
        ],
      },
    };

    const result = await assembleStagedLesson(input, bp, [p1], "free");
    expect(result.lesson.outcomes.digitalCompetencies || []).toEqual([]);
    expect(JSON.stringify(result.lesson.periodPlans)).not.toMatch(/tích hợp Năng lực số/i);

    const writeAct = result.lesson.periodPlans?.[0]?.activities[2];
    expect(writeAct?.teacherVisuals?.some((v) => v.id.startsWith("hw-"))).toBe(true);
  });

  it("T06: Grade 5 Math normalizes legacy $...$, naked \\frac, m^2, cm^3, and exports valid OMML into Word .docx without raw LaTeX markers", async () => {
    const input: LessonInput = {
      ...makeBaseInput("Toán", "Lớp 5", 1),
      lessonTitle: "Bài 45. Thể tích hình hộp chữ nhật",
      enableDigitalCompetency: false,
    };
    const bp: StagedBlueprintArtifact = {
      subjectKind: "math",
      mode: "chunked",
      model: "gpt-6-luna",
      provider: "gateway",
      fallbackUsed: false,
      promptSource: "ocr",
      blueprint: { lessonTitle: "Bài 45. Thể tích hình hộp chữ nhật", periods: [{ periodNumber: 1 }] },
    };

    const mathActs = makeFourPhaseActivities("Toán", 1);
    mathActs[1]!.teacherActions = [
      String.raw`GV nêu bài toán: Hình hộp có diện tích đáy 25 m^2, chiều cao $\frac{3}{5}$ m và hỗn số 2\frac{1}{4}. Tính 12 × 5 = 60 cm^3.`,
    ];
    mathActs[1]!.studentActions = [
      String.raw`HS trình bày phép tính $25 \times \frac{3}{5} = 15$ m^3 vào bảng con.`,
    ];

    const p1: StagedPeriodArtifact = {
      subjectKind: "math",
      periodNumber: 1,
      model: "gpt-6-luna",
      provider: "gateway",
      fallbackUsed: false,
      handoff: null,
      period: {
        periodNumber: 1,
        focus: "Hình thành công thức tính thể tích hình hộp chữ nhật",
        outcomes: {
          generalCompetencies: ["Tự chủ và tự học: tự tóm tắt dữ kiện và kiểm tra lại kết quả."],
          specificCompetencies: ["Tư duy và lập luận toán học: giải thích được công thức tính thể tích từ mô hình khối lập phương."],
          qualities: ["Chăm chỉ: tính toán cẩn thận và ghi đúng đơn vị đo."],
          knowledgeAndSkills: ["Tính được thể tích hình hộp chữ nhật và đổi đúng đơn vị đo thể tích."],
        },
        activities: mathActs,
      },
    };

    const assembled = await assembleStagedLesson(input, bp, [p1], "plus");
    const serialized = JSON.stringify(assembled.lesson.periodPlans);
    expect(serialized).not.toContain("$\\frac");
    expect(serialized).toContain("25 m²");
    expect(serialized).toContain("cm³");

    const doc = buildLessonDocxDocument(assembled.lesson);
    const rawBuf = await Packer.toBuffer(doc);
    const ommlBlob = await injectMathIntoDocx(new Uint8Array(rawBuf));
    const zip = await JSZip.loadAsync(await ommlBlob.arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("<m:oMath");
    expect(xml).not.toContain("EDUPLANMATH_");
    expect(xml).not.toContain("\\frac");
  });

  it("T07–T09 + All 12 Subjects Smoke Matrix: every canonical subject gets SGV context in period prompts, subject-authentic materials, non-empty TT 27 assessment, and safety/feasibility locks", async () => {
    for (const subject of canonicalSubjectNames) {
      const grade = ["Khoa học", "Lịch sử và Địa lí"].includes(subject)
        ? "Lớp 4"
        : ["Tin học", "Công nghệ"].includes(subject)
          ? "Lớp 3"
          : "Lớp 2";
      const input = makeBaseInput(subject, grade, 1);

      // Verify SGV context & safety locks reach period prompts for all subject pipelines
      if (subject === "Toán") {
        const p = buildMathPeriodPrompt(input, "Ngữ liệu SGK", { lessonTitle: input.lessonTitle, periods: [] } as any, { periodNumber: 1, focus: "Tiết 1" } as any, null);
        expect(p).toContain("[SGV Trang 24]");
      } else if (subject === "Tiếng Việt") {
        const p = buildVietnamesePeriodPrompt(input, "Ngữ liệu SGK", { lessonTitle: input.lessonTitle, periods: [] } as any, { periodNumber: 1, focus: "Tiết 1", lessonType: "reading" } as any, null);
        expect(p).toContain("[SGV Trang 24]");
      } else if (subject === "Tự nhiên và Xã hội") {
        const p = buildNaturalSocialPeriodPrompt(input, "Ngữ liệu SGK", { lessonTitle: input.lessonTitle, periods: [] } as any, { periodNumber: 1, focus: "Tiết 1", lessonType: "family" } as any, null);
        expect(p).toContain("[SGV Trang 24]");
      } else {
        const p = buildSubjectPrompt(input, "Ngữ liệu SGK");
        expect(p).toContain("[SGV Trang 24]");
        if (subject === "Giáo dục thể chất") expect(p).toMatch(/hồi tĩnh/i);
        if (subject === "Khoa học") expect(p).toMatch(/quy tắc an toàn/i);
        if (subject === "Tin học") expect(p).toMatch(/unplugged/i);
        if (subject === "Lịch sử và Địa lí") expect(p).toMatch(/CHÚ GIẢI/);
      }

      const subjectKind =
        subject === "Toán"
          ? "math"
          : subject === "Tiếng Việt"
            ? "vietnamese"
            : subject === "Tự nhiên và Xã hội"
              ? "natural-social"
              : "default";

      const bp: StagedBlueprintArtifact = {
        subjectKind,
        mode: "chunked",
        model: "gpt-6-luna",
        provider: "gateway",
        fallbackUsed: false,
        promptSource: "ocr",
        blueprint: { lessonTitle: input.lessonTitle, periods: [{ periodNumber: 1 }] } as any,
      };
      const p1: StagedPeriodArtifact = {
        subjectKind,
        periodNumber: 1,
        model: "gpt-6-luna",
        provider: "gateway",
        fallbackUsed: false,
        handoff: null,
        period: {
          periodNumber: 1,
          focus: `Trọng tâm môn ${subject}`,
          outcomes: {
            generalCompetencies: [`Tự chủ và tự học: chủ động thực hiện nhiệm vụ môn ${subject}.`],
            specificCompetencies: [`Năng lực đặc thù ${subject}: vận dụng kiến thức vào nhiệm vụ bài học.`],
            qualities: ["Trách nhiệm: giữ gìn học liệu và hợp tác tích cực cùng bạn."],
            knowledgeAndSkills: [`Thực hiện đúng yêu cầu trọng tâm của bài học môn ${subject}.`],
          },
          activities: makeFourPhaseActivities(subject, 1),
        },
      };

      const assembled = await assembleStagedLesson(input, bp, [p1], "free");
      expect(assembled.lesson.materials.teacher.length).toBeGreaterThanOrEqual(2);
      expect(assembled.lesson.materials.students.length).toBeGreaterThanOrEqual(1);
      expect(assembled.lesson.assessment.criteria.length).toBeGreaterThanOrEqual(2);
      const p1Sum = assembled.lesson.periodPlans?.[0]?.activities.reduce((s, a) => s + (a.durationMinutes || 0), 0) || 0;
      expect(p1Sum).toBeGreaterThanOrEqual(32);
      expect(p1Sum).toBeLessThanOrEqual(35);
    }
  });

  it("P1-01: Single-shot fallback postProcessSingleShotLesson enforces identical invariants as staged assembly", () => {
    const input = makeBaseInput("Mĩ thuật", "Lớp 4", 2);
    const rawSingleShot = {
      generalInfo: { subject: "Mĩ thuật", grade: "Lớp 4", lessonTitle: "Vẻ đẹp trong cuộc sống", periods: 2, duration: 35 },
      outcomes: { generalCompetencies: [], specificCompetencies: [], qualities: [], knowledgeAndSkills: [] },
      materials: { teacher: [], students: [] },
      activities: [],
      periodPlans: [1, 2].map((pNum) => ({
        periodNumber: pNum,
        focus: `Trọng tâm tiết ${pNum}. Phần SGK: trang ${24 + pNum}`,
        outcomes: {
          generalCompetencies: [`Tự chủ và tự học: chủ động tạo hình tiết ${pNum}.`],
          specificCompetencies: [`Quan sát và nhận thức ${pNum === 1 ? "thẩm mĩ" : "mĩ thuật"}: nhận biết bố cục tiết ${pNum}.`],
          qualities: ["Chăm chỉ: tập trung thực hành."],
          knowledgeAndSkills: [`Hoàn thành nhiệm vụ tiết ${pNum}.`],
        },
        activities: makeFourPhaseActivities("Mĩ thuật", pNum).map((a, idx) => ({
          ...a,
          durationMinutes: idx === 1 ? 13 : a.durationMinutes,
        })),
      })),
      assessment: { criteria: [], evidence: [], comments: [] },
      adjustments: { suitablePoints: [], pointsToAdjust: [], nextLessonDirection: [] },
      contextFit: { notes: [] },
      meta: { style: "Dạy thật trên lớp", modelUsed: "gpt-6-luna", createdAt: new Date().toISOString() },
    };

    const processed = postProcessSingleShotLesson(input, rawSingleShot as any);
    expect(processed.outcomes.specificCompetencies).toHaveLength(1);
    expect(processed.materials.students.join(" ").toLowerCase()).toMatch(/giấy vẽ|đất nặn/);
    expect(processed.assessment.criteria.length).toBeGreaterThanOrEqual(2);
    expect(processed.periodPlans?.[0]?.focus).not.toContain("Phần SGK:");
    for (const p of processed.periodPlans || []) {
      expect(p.activities.reduce((s, a) => s + (a.durationMinutes || 0), 0)).toBe(35);
      expect(p.activities.every((a) => Boolean(a.timeBreakdown) && Boolean(a.successCriteria?.length))).toBe(true);
    }
    const digitalPeriods = (processed.periodPlans || []).filter((p) =>
      p.activities.some((a) => a.teacherActions.some((t) => /tích hợp Năng lực số/i.test(t))),
    );
    expect(digitalPeriods).toHaveLength(1);
  });

  it("P1-02 + T12: reassembleStagedRepairs preserves untouched periods, deduplicates digital integration when repaired period adds authentic digital task, and accepts coverage-warning fixes", async () => {
    const input: LessonInput = {
      ...makeBaseInput("Tự nhiên và Xã hội", "Lớp 3", 4),
      lessonTitle: "Bài 5. Thực vật quanh em",
    };
    const bp: StagedBlueprintArtifact = {
      subjectKind: "natural-social",
      mode: "chunked",
      model: "gpt-6-luna",
      provider: "gateway",
      fallbackUsed: false,
      promptSource: "ocr",
      classification: { primaryType: "plants-animals", confidence: "high", evidence: [], uncertainties: [] },
      sourceInventory: {
        visuals: [
          {
            visualId: "v-la-rang-cua",
            label: "Tranh lá cây răng cưa",
            specificName: "Lá cây hình răng cưa",
            expectedObservation: "Mép lá có răng cưa rõ.",
            effectOrReason: "Phân biệt đặc điểm mép lá.",
            isPositiveExample: true,
            required: true,
          },
        ],
      },
      blueprint: {
        lessonTitle: "Bài 5. Thực vật quanh em",
        periods: [1, 2, 3, 4].map((n) => ({ periodNumber: n, lessonType: "plants-animals" })),
      } as any,
    };

    const originals: StagedPeriodArtifact[] = [1, 2, 3, 4].map((n) => ({
      subjectKind: "natural-social",
      periodNumber: n,
      model: "gpt-6-luna",
      provider: "gateway",
      fallbackUsed: false,
      handoff: null,
      period: {
        periodNumber: n,
        focus: `Khám phá thực vật tiết ${n}`,
        outcomes: {
          generalCompetencies: ["Tự chủ và tự học: chủ động quan sát lá cây."],
          specificCompetencies: ["Nhận thức khoa học: mô tả và phân loại bộ phận thực vật."],
          qualities: ["Chăm chỉ: hoàn thành phiếu quan sát."],
          knowledgeAndSkills: [`Quan sát và phân loại được đặc điểm lá cây ở tiết ${n}.`],
        },
        activities: makeFourPhaseActivities("Tự nhiên và Xã hội", n),
      },
    }));

    // Simulate Period 4 previously having a mechanical digital stamp AND Period 2 being repaired with both missing visual coverage (NSXH-COVERAGE-01 warning: errors 0->0, repairableErrors 1->0) + authentic digital task (1.1)
    const repairedP2Acts = makeFourPhaseActivities("Tự nhiên và Xã hội", 2);
    repairedP2Acts[1]!.sourceVisualIds = ["v-la-rang-cua"];
    repairedP2Acts[1]!.learningProducts = ["Bảng phân loại hai nhóm lá cây hình răng cưa và lá cây mép nguyên."];
    repairedP2Acts[1]!.successCriteria = ["Quan sát đúng Tranh lá cây răng cưa và phân loại theo mép lá."];
    repairedP2Acts[1]!.expectedAnswer = "Lá cây hình răng cưa có mép lá khía nhỏ rõ rệt.";
    repairedP2Acts[1]!.teacherActions.push(
      "GV cho HS quan sát Tranh lá cây răng cưa và hướng dẫn HS truy cập học liệu số để chọn thông tin phân loại lá cây hình răng cưa.",
    );
    repairedP2Acts[1]!.studentActions.push(
      "HS quan sát Tranh lá cây răng cưa, trực tiếp thao tác truy cập học liệu số để chọn thông tin phân loại lá cây hình răng cưa và trình bày.",
    );

    const p4WithOldMechanicalStamp = structuredClone(originals[3]!);
    p4WithOldMechanicalStamp.period.activities[3]!.teacherActions.push(
      "GV tổ chức nhiệm vụ tích hợp Năng lực số (1.1): hướng dẫn HS trực tiếp truy cập/chọn thẻ học liệu số đã chuẩn bị.",
    );
    p4WithOldMechanicalStamp.period.activities[3]!.studentActions.push(
      "HS trực tiếp thao tác trên học liệu số, chọn thông tin/hình ảnh phù hợp.",
    );
    const originalsWithOldStamp = [originals[0]!, originals[1]!, originals[2]!, p4WithOldMechanicalStamp];

    const repairArt = {
      ...originals[1]!,
      targetIndex: 1,
      findingCodes: ["NSXH-COVERAGE-08"],
      findingCount: 1,
      model: "gpt-6-luna",
      period: {
        ...originals[1]!.period,
        outcomes: {
          ...originals[1]!.period.outcomes!,
          digitalCompetencies: ["Năng lực số (1.1): Sử dụng học liệu số đơn giản để tìm và chọn thông tin phân loại lá cây."],
        },
        activities: repairedP2Acts,
      },
    };

    const reassembled = await reassembleStagedRepairs(input, bp, originalsWithOldStamp, [repairArt], "plus");
    expect(reassembled.repairApplied).toBe(true);
    // Periods 1 & 3 preserved
    expect(reassembled.lesson.periodPlans?.[0]?.focus).toBe("Khám phá thực vật tiết 1");
    expect(reassembled.lesson.periodPlans?.[2]?.focus).toBe("Khám phá thực vật tiết 3");
    // Period 2 has the repaired content
    expect(JSON.stringify(reassembled.lesson.periodPlans?.[1])).toContain("răng cưa");
    // Old mechanical stamp on Period 4 was stripped so there is ZERO duplicate digital stamping!
    expect(JSON.stringify(reassembled.lesson.periodPlans?.[3])).not.toContain("tích hợp Năng lực số (1.1)");
  });

  it("P1-03 + P1-04: healPeriodActivityDurations preserves 32+3 / 33+2 / 35+0 reserves across 3 runs without inflating to 37-38m, and supports 1-3 activity review/GDTC periods", () => {
    const tv32 = [
      { phase: "Khởi động", title: "KĐ", objective: "M", durationMinutes: 4, teacherActions: ["GV"], studentActions: ["HS"] },
      { phase: "Khám phá", title: "KP", objective: "M", durationMinutes: 14, teacherActions: ["GV"], studentActions: ["HS"] },
      { phase: "Luyện tập", title: "LT", objective: "M", durationMinutes: 10, teacherActions: ["GV"], studentActions: ["HS"] },
      { phase: "Vận dụng", title: "VD", objective: "M", durationMinutes: 4, teacherActions: ["GV"], studentActions: ["HS"] },
    ];
    const r1 = healPeriodActivityDurations(tv32, 35, { allowReserveMinutes: 3 });
    const r2 = healPeriodActivityDurations(r1, 35, { allowReserveMinutes: 3 });
    const r3 = healPeriodActivityDurations(r2, 35, { allowReserveMinutes: 3 });
    expect(r3.reduce((s, a) => s + (a.durationMinutes || 0), 0)).toBe(32);

    const tnxh33 = tv32.map((a, i) => (i === 1 ? { ...a, durationMinutes: 15 } : a));
    expect(
      healPeriodActivityDurations(tnxh33, 35, { allowReserveMinutes: 3 }).reduce((s, a) => s + (a.durationMinutes || 0), 0),
    ).toBe(33);

    // Non-reserve subject heals 32 -> 35 (35+0)
    expect(
      healPeriodActivityDurations(tv32, 35, { allowReserveMinutes: 0 }).reduce((s, a) => s + (a.durationMinutes || 0), 0),
    ).toBe(35);

    // P1-04: 3-activity GDTC / review structure heals cleanly to 35 without [3] out-of-bounds error
    const gdtc3Acts: LessonActivity[] = [
      { phase: "Mở đầu", title: "Khởi động xoay khớp", objective: "Làm nóng", durationMinutes: 5, teacherActions: ["GV"], studentActions: ["HS"] },
      { phase: "Cơ bản", title: "Đội hình hàng dọc", objective: "Tập động tác", durationMinutes: 18, teacherActions: ["GV"], studentActions: ["HS"] },
      { phase: "Kết thúc", title: "Thả lỏng hồi tĩnh", objective: "Hồi phục", durationMinutes: 5, teacherActions: ["GV"], studentActions: ["HS"] },
    ];
    const healed3 = healPeriodActivityDurations(gdtc3Acts, 35, { allowReserveMinutes: 0 });
    expect(healed3).toHaveLength(3);
    expect(healed3.reduce((s, a) => s + (a.durationMinutes || 0), 0)).toBe(35);
  });

  it("P1-05 + P1-06: Deterministic safety validator catches unsafe PE/Science/PII lessons as blocking errors, and DOCX distinguishes clean passed files vs BAN-NHAP draft files", async () => {
    // 1. GDTC missing hồi tĩnh -> SAFE-PE-01 error
    const unsafePeInput = makeBaseInput("Giáo dục thể chất", "Lớp 2", 1);
    const unsafePeBp: StagedBlueprintArtifact = {
      subjectKind: "default",
      mode: "direct-generation",
      model: null,
      provider: null,
      fallbackUsed: false,
      promptSource: "input-only",
      blueprint: { subject: "Giáo dục thể chất", lessonTitle: unsafePeInput.lessonTitle, periods: 1, directGeneration: true },
    };
    const unsafePePeriod: StagedPeriodArtifact = {
      subjectKind: "default",
      periodNumber: 1,
      model: "gpt-6-luna",
      provider: "gateway",
      fallbackUsed: false,
      handoff: null,
      period: {
        periodNumber: 1,
        focus: "Động tác vươn thở",
        outcomes: {
          generalCompetencies: ["Tự chủ và tự học: tích cực tập luyện động tác theo nhịp."],
          specificCompetencies: ["Chăm sóc sức khỏe: giữ vệ sinh và trang phục gọn gàng khi tập."],
          qualities: ["Chăm chỉ: tích cực tham gia tập luyện cùng tổ."],
          knowledgeAndSkills: ["Thực hiện đúng động tác vươn thở theo khẩu lệnh."],
        },
        activities: [
          { phase: "Khởi động", title: "Xoay các khớp", objective: "Làm nóng cơ thể", durationMinutes: 5, teacherActions: ["GV cho lớp xoay khớp cổ tay, cổ chân theo đội hình hàng ngang cự ly 1 sải tay an toàn."], studentActions: ["HS thực hiện xoay khớp đúng nhịp và giữ khoảng cách an toàn."], learningProducts: ["Động tác khởi động xoay khớp đúng biên độ."] },
          { phase: "Khám phá", title: "Làm mẫu động tác", objective: "Nắm kỹ thuật vươn thở", durationMinutes: 12, teacherActions: ["GV làm mẫu động tác vươn thở, nêu rõ tư thế tay, chân, thân người và nhịp thở; hướng dẫn sửa động tác sai."], studentActions: ["HS quan sát điểm kỹ thuật và tập thử động tác vươn thở theo nhịp."], learningProducts: ["Thực hiện bước đầu động tác vươn thở đúng tư thế."] },
          { phase: "Luyện tập", title: "Tập theo tổ và trò chơi vận động", objective: "Tập đều nhịp và phối hợp an toàn", durationMinutes: 13, teacherActions: ["GV điều hành tập theo hàng trên sân bãi an toàn và tổ chức trò chơi vận động theo luật chơi, lượt chơi, thi đua hợp tác cổ vũ (nếu mưa chuyển vào hành lang/nhà đa năng)."], studentActions: ["HS tập luyện theo tổ, sửa lỗi kỹ thuật và tham gia trò chơi vận động hợp tác, cổ vũ bạn."], learningProducts: ["Lượt tập động tác theo tổ đều nhịp và tham gia trò chơi đúng luật."] },
          { phase: "Vận dụng", title: "Nhận xét cuối giờ", objective: "Tổng kết và liên hệ tập luyện hằng ngày", durationMinutes: 5, teacherActions: ["GV nhận xét tiết học và gợi ý bài tập vận động nhẹ buổi sáng ở nhà."], studentActions: ["HS lắng nghe nhận xét, nêu kế hoạch tập buổi sáng và xếp hàng vào lớp."], learningProducts: ["Cam kết tập động tác vươn thở buổi sáng an toàn."] },
        ],
      },
    };

    const unsafePeAssembled = await assembleStagedLesson(unsafePeInput, unsafePeBp, [unsafePePeriod], "free");
    const unsafePeFinal = finalizeStagedLesson(unsafePeInput, unsafePeAssembled, unsafePeBp);
    expect(unsafePeFinal.blockingCodes).toContain("SAFE-PE-01");
    expect(unsafePeFinal.decision).toBe("draft");
    expect(unsafePeFinal.lesson.meta.validationStatus).toBe("needs_adjustment");

    // P1-06: Unresolved blocking-error draft gets BAN-NHAP filename + explicit draft review header in DOCX!
    expect(resolveDocxDownloadFileName(unsafePeFinal.lesson, "KHBD-GDTC-Lop2")).toBe("BAN-NHAP-CAN-RA-SOAT-KHBD-GDTC-Lop2");
    const draftDoc = buildLessonDocxDocument(unsafePeFinal.lesson);
    const draftZip = await JSZip.loadAsync(await Packer.toBuffer(draftDoc));
    const draftXml = await draftZip.file("word/document.xml")!.async("string");
    expect(draftXml).toContain("BẢN NHÁP CẦN GIÁO VIÊN RÀ SOÁT TRƯỚC KHI DẠY");

    // Once cooldown (thả lỏng, hồi tĩnh) is added -> SAFE-PE-01 disappears, decision === "persist", passed, clean filename & clean DOCX!
    const safePePeriod = structuredClone(unsafePePeriod);
    safePePeriod.period.activities[3]!.teacherActions[0] =
      "GV hướng dẫn cả lớp thả lỏng, hồi tĩnh kết hợp hít thở sâu, nhận xét tiết học và gợi ý bài tập buổi sáng.";
    safePePeriod.period.activities[3]!.studentActions[0] =
      "HS thực hiện động tác thả lỏng, hồi tĩnh điều hòa nhịp thở và lắng nghe nhận xét.";
    const safePeAssembled = await assembleStagedLesson(unsafePeInput, unsafePeBp, [safePePeriod], "free");
    const safePeFinal = finalizeStagedLesson(unsafePeInput, safePeAssembled, unsafePeBp);
    expect(safePeFinal.blockingCodes).not.toContain("SAFE-PE-01");
    expect(safePeFinal.decision).toBe("persist");
    expect(safePeFinal.lesson.meta.validationStatus).toBe("passed");
    expect(resolveDocxDownloadFileName(safePeFinal.lesson, "KHBD-GDTC-Lop2")).toBe("KHBD-GDTC-Lop2");
    const cleanDoc = buildLessonDocxDocument(safePeFinal.lesson);
    const cleanZip = await JSZip.loadAsync(await Packer.toBuffer(cleanDoc));
    const cleanXml = await cleanZip.file("word/document.xml")!.async("string");
    expect(cleanXml).not.toContain("BẢN NHÁP CẦN GIÁO VIÊN RÀ SOÁT");

    // 2. Science direct hazard & unsupervised heat + PII checks
    const sciHazardFindings = validateSubjectSafetyAndFeasibility(
      {
        ...safePeFinal.lesson,
        generalInfo: { ...safePeFinal.lesson.generalInfo, subject: "Khoa học", grade: "Lớp 4" },
        periodPlans: [
          {
            periodNumber: 1,
            focus: "Tính chất của nước",
            activities: [
              {
                phase: "Khám phá",
                title: "Thử tính chất chất lỏng",
                objective: "Nhận biết mùi vị",
                teacherActions: ["GV cho HS nếm thử dung dịch lạ trong cốc số 2 và HS tự đun nóng nước sôi trên đèn cồn."],
                studentActions: ["HS nếm thử và đọc địa chỉ nhà thật đầy đủ trước lớp."],
              },
            ],
          },
        ],
      },
      { subject: "Khoa học", grade: "Lớp 4" },
    );
    const codes = sciHazardFindings.map((f) => f.code);
    expect(codes).toContain("SAFE-HAZARD-01");
    expect(codes).toContain("SAFE-EXP-01");
    expect(codes).toContain("SAFE-PII-01");
  });
});
