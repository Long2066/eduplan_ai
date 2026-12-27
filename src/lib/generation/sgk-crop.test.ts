import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import sharp from "sharp";
import JSZip from "jszip";
import { Packer } from "docx";
import {
  cropImageWithPadding,
  attachSgkCropsToActivities,
  attachSgkCropsToLesson,
  buildTaphuanCropUrl,
  resolveSgkAssetsForInput,
  STANDARD_GRADE1_REGIONS,
  ensureAssetDataUrl,
} from "./sgk-crop";
import { buildLessonDocxDocument } from "@/lib/export-docx";
import { injectMathIntoDocx } from "@/lib/docx-math";
import { activityDocumentBlock } from "@/lib/lesson-document-model";
import type { LessonActivity, LessonPlan, UploadedAsset } from "@/types/lesson";

describe("SGK image auto-crop and embed in Teacher column", () => {
  it("crops image with smart padding and returns valid dimensions", async () => {
    // Tạo ảnh test 800x1000
    const testSvg = Buffer.from(
      '<svg width="800" height="1000"><rect width="800" height="1000" fill="#f0fdf4"/><circle cx="400" cy="200" r="100" fill="#16a34a"/></svg>',
    );
    const testBuffer = await sharp(testSvg).png().toBuffer();

    const box = STANDARD_GRADE1_REGIONS.warmup_recognition; // [40, 50, 320, 950]
    const crop = await cropImageWithPadding(testBuffer, box, {
      paddingPercent: 0.08,
      maxWidth: 320,
    });

    expect(crop).not.toBeNull();
    expect(crop?.width).toBeLessThanOrEqual(320);
    expect(crop?.dataUrl).toMatch(/^data:image\/(png|jpeg);base64,/);
    expect(crop?.buffer.length).toBeGreaterThan(0);
  });

  it("attaches cropped visuals to activities when image assets are provided", async () => {
    const testSvg = Buffer.from(
      '<svg width="600" height="800"><rect width="600" height="800" fill="#f8fafc"/></svg>',
    );
    const testBuffer = await sharp(testSvg).png().toBuffer();
    const dataUrl = `data:image/png;base64,${testBuffer.toString("base64")}`;

    const assets: UploadedAsset[] = [
      {
        id: "asset_page1",
        name: "SGK_Trang_74.png",
        type: "image",
        dataUrl,
      },
    ];

    const activities: LessonActivity[] = [
      {
        id: "act_1",
        phase: "Khởi động",
        title: "Khởi động: Nhận biết vần qua tranh",
        objective: "Nhận biết âm vần",
        durationMinutes: 5,
        teacherActions: ["GV chiếu tranh khởi động", "GV đặt câu hỏi"],
        studentActions: ["HS quan sát tranh", "HS trả lời"],
      },
      {
        id: "act_2",
        phase: "Khám phá",
        title: "Khám phá: Mô hình vần và ghép tiếng",
        objective: "Ghép được tiếng mới",
        durationMinutes: 12,
        teacherActions: ["GV chỉ mô hình ghép tiếng"],
        studentActions: ["HS ghép thẻ chữ"],
      },
    ];

    const updated = await attachSgkCropsToActivities(activities, assets);

    expect(updated[0].teacherVisuals).toBeDefined();
    expect(updated[0].teacherVisuals?.length).toBe(1);
    expect(updated[0].teacherVisuals?.[0].caption).toContain("Tranh nhận biết");

    expect(updated[1].teacherVisuals).toBeDefined();
    expect(updated[1].teacherVisuals?.length).toBe(1);
    expect(updated[1].teacherVisuals?.[0].caption).toContain("Mô hình vần");
  });

  it("attaches SGK handwriting sample to writing activities in Grade 1", async () => {
    const testSvg = Buffer.from(
      '<svg width="600" height="800"><rect width="600" height="800" fill="#fef2f2"/></svg>',
    );
    const testBuffer = await sharp(testSvg).png().toBuffer();
    const dataUrl = `data:image/png;base64,${testBuffer.toString("base64")}`;

    const assets: UploadedAsset[] = [
      { id: "asset_page1", name: "SGK_Trang_74.png", type: "image", dataUrl },
    ];

    const activities: LessonActivity[] = [
      {
        id: "act_write",
        phase: "Khám phá",
        title: "Khám phá: Hướng dẫn viết vần an, ăn, ân",
        objective: "Viết đúng quy trình",
        durationMinutes: 12,
        teacherActions: ["GV viết mẫu vần an"],
        studentActions: ["HS viết bảng con"],
      },
    ];

    const updated = await attachSgkCropsToActivities(activities, assets, { grade: 1 });
    expect(updated[0].teacherVisuals).toBeDefined();
    expect(updated[0].teacherVisuals?.[0].caption).toContain("Mẫu chữ viết chuẩn ô li SGK");
  });

  it("attaches Grade 2-5 regions for illustrations and handwriting", async () => {
    const testSvg = Buffer.from(
      '<svg width="600" height="800"><rect width="600" height="800" fill="#eff6ff"/></svg>',
    );
    const testBuffer = await sharp(testSvg).png().toBuffer();
    const dataUrl = `data:image/png;base64,${testBuffer.toString("base64")}`;

    const assets: UploadedAsset[] = [
      { id: "asset_p1", name: "SGK_L3_T1.png", type: "image", dataUrl },
      { id: "asset_p2", name: "SGK_L3_T2.png", type: "image", dataUrl },
    ];

    const activities: LessonActivity[] = [
      {
        id: "act_warmup_vis",
        phase: "Khởi động",
        title: "Khởi động: Quan sát tranh minh họa bài đọc",
        objective: "Khơi gợi hứng thú",
        durationMinutes: 5,
        teacherActions: ["GV chiếu tranh minh họa"],
        studentActions: ["HS quan sát"],
      },
      {
        id: "act_speaking_vis",
        phase: "Luyện tập",
        title: "Nói và nghe: Kể chuyện theo tranh",
        objective: "Rèn kĩ năng nói",
        durationMinutes: 15,
        teacherActions: ["GV hướng dẫn HS kể chuyện theo tranh"],
        studentActions: ["HS thảo luận"],
      },
    ];

    const updated = await attachSgkCropsToActivities(activities, assets, { grade: 3 });
    expect(updated[0].teacherVisuals?.[0].caption).toContain("Tranh minh họa SGK");
    expect(updated[1].teacherVisuals?.[0].caption).toContain("Tranh chủ đề luyện nói SGK");
  });

  it("strictly excludes pure reading and pure exercise activities from image cropping (Phương án A)", async () => {
    const testSvg = Buffer.from('<svg width="600" height="800"><rect fill="#fff"/></svg>');
    const testBuffer = await sharp(testSvg).png().toBuffer();
    const dataUrl = `data:image/png;base64,${testBuffer.toString("base64")}`;

    const assets: UploadedAsset[] = [
      { id: "asset_p1", name: "SGK_L3_T1.png", type: "image", dataUrl },
    ];

    const activities: LessonActivity[] = [
      {
        id: "act_pure_read",
        phase: "Khám phá",
        title: "Luyện đọc đoạn văn bản: Chiếc áo len",
        objective: "Đọc đúng và diễn cảm",
        durationMinutes: 20,
        teacherActions: ["GV đọc mẫu bài đọc", "GV cho HS luyện đọc từng đoạn"],
        studentActions: ["HS luyện đọc nối tiếp câu", "HS luyện đọc theo nhóm"],
      },
      {
        id: "act_pure_exercise",
        phase: "Luyện tập",
        title: "Tìm hiểu bài và trả lời câu hỏi 1, 2, 3",
        objective: "Hiểu nội dung bài đọc",
        durationMinutes: 15,
        teacherActions: ["GV nêu câu hỏi 1 trong SGK", "GV nhận xét"],
        studentActions: ["HS suy nghĩ trả lời câu hỏi"],
      },
    ];

    const updated = await attachSgkCropsToActivities(activities, assets, { grade: 3 });
    expect(updated[0].teacherVisuals).toBeUndefined();
    expect(updated[1].teacherVisuals).toBeUndefined();
  });

  it("prioritizes AI-detected visual bounding boxes when available (Phương án B)", async () => {
    const testSvg = Buffer.from('<svg width="800" height="1000"><rect fill="#fff"/></svg>');
    const buf = await sharp(testSvg).png().toBuffer();
    const dataUrl = `data:image/png;base64,${buf.toString("base64")}`;

    const assets: UploadedAsset[] = [
      {
        id: "ai_asset_1",
        name: "SGK_L1_T50.png",
        type: "image",
        dataUrl,
        detectedVisuals: [
          {
            type: "illustration",
            label: "Tranh đàn gà trong sân vườn",
            box: { ymin: 120, xmin: 80, ymax: 380, xmax: 650 },
          },
          {
            type: "handwriting_sample",
            label: "Mẫu chữ ô li chữ g và từ gà con",
            box: { ymin: 780, xmin: 100, ymax: 920, xmax: 900 },
          },
        ],
      },
    ];

    const activities: LessonActivity[] = [
      {
        id: "act_warmup_ai",
        phase: "Khởi động",
        title: "Khởi động: Nhận biết qua tranh đàn gà",
        objective: "Nhận biết âm g",
        durationMinutes: 5,
        teacherActions: ["GV chiếu tranh đàn gà lên tivi"],
        studentActions: ["HS quan sát"],
      },
      {
        id: "act_write_ai",
        phase: "Luyện tập",
        title: "Tập viết chữ g và từ gà con",
        objective: "Viết đúng ô li",
        durationMinutes: 15,
        teacherActions: ["GV chiếu mẫu chữ viết chữ g"],
        studentActions: ["HS viết bảng con"],
      },
    ];

    const updated = await attachSgkCropsToActivities(activities, assets, { grade: 1 });
    expect(updated[0].teacherVisuals?.[0].caption).toContain("Tranh đàn gà trong sân vườn");
    expect(updated[1].teacherVisuals?.[0].caption).toContain("Mẫu chữ ô li chữ g và từ gà con");
  });

  it("maps periodNumber to corresponding page asset in multi-page lessons", async () => {
    const testSvg1 = Buffer.from('<svg width="600" height="800"><rect fill="#red"/></svg>');
    const testSvg2 = Buffer.from('<svg width="600" height="800"><rect fill="#blue"/></svg>');
    const testSvg3 = Buffer.from('<svg width="600" height="800"><rect fill="#green"/></svg>');

    const buf1 = await sharp(testSvg1).png().toBuffer();
    const buf2 = await sharp(testSvg2).png().toBuffer();
    const buf3 = await sharp(testSvg3).png().toBuffer();

    const assets: UploadedAsset[] = [
      { id: "p1", name: "Trang_1.png", type: "image", dataUrl: `data:image/png;base64,${buf1.toString("base64")}` },
      { id: "p2", name: "Trang_2.png", type: "image", dataUrl: `data:image/png;base64,${buf2.toString("base64")}` },
      { id: "p3", name: "Trang_3.png", type: "image", dataUrl: `data:image/png;base64,${buf3.toString("base64")}` },
    ];

    const activities: LessonActivity[] = [
      {
        id: "act_p3",
        phase: "Khám phá",
        title: "Tập viết chữ hoa A",
        objective: "Viết đúng chữ hoa A",
        durationMinutes: 15,
        teacherActions: ["GV viết mẫu chữ hoa A"],
        studentActions: ["HS viết bảng con"],
      },
    ];

    const updated = await attachSgkCropsToActivities(activities, assets, {
      grade: 2,
      periodNumber: 3,
    });

    expect(updated[0].teacherVisuals?.[0].sourcePage).toBe("Trang_3.png");
    expect(updated[0].teacherVisuals?.[0].caption).toContain("Mẫu chữ viết hoa SGK");
  });

  it("embeds cropped images into DOCX Teacher column within table without breaking layout", async () => {
    const testSvg = Buffer.from(
      '<svg width="200" height="150"><rect width="200" height="150" fill="#38bdf8"/></svg>',
    );
    const testBuffer = await sharp(testSvg).png().toBuffer();
    const dataUrl = `data:image/png;base64,${testBuffer.toString("base64")}`;

    const lesson: LessonPlan = {
      generalInfo: {
        subject: "Tiếng Việt",
        grade: "Lớp 1",
        lessonTitle: "Bài 31. an ăn ân",
        book: "Kết nối tri thức",
        periods: 1,
        duration: 35,
      },
      outcomes: {
        knowledgeAndSkills: ["Đọc đúng các vần an, ăn, ân"],
        generalCompetencies: ["Tự chủ và tự học"],
        specificCompetencies: ["Năng lực ngôn ngữ"],
        qualities: ["Chăm chỉ"],
      },
      materials: {
        teacher: ["SGK Tiếng Việt 1"],
        students: ["Vở tập viết"],
      },
      activities: [
        {
          id: "act_1",
          phase: "Khám phá",
          title: "Khám phá vần an, ăn, ân",
          objective: "Đọc đúng vần",
          durationMinutes: 15,
          teacherActions: ["GV chiếu mô hình vần:", "GV hướng dẫn học sinh đọc:"],
          studentActions: ["HS quan sát mô hình", "HS đọc theo nhịp"],
          teacherVisuals: [
            {
              id: "vis_1",
              caption: "Mô hình vần an",
              dataUrl,
              widthPx: 200,
              heightPx: 150,
            },
          ],
        },
      ],
      assessment: {
        criteria: ["Đọc đúng vần"],
        evidence: ["Đọc cá nhân"],
        comments: ["Khen ngợi"],
      },
      adjustments: {
        suitablePoints: [],
        pointsToAdjust: [],
        nextLessonDirection: [],
      },
      contextFit: {
        notes: [],
      },
      meta: {
        style: "Dạy thật trên lớp",
        modelUsed: "test",
        createdAt: new Date().toISOString(),
      },
    };

    const doc = buildLessonDocxDocument(lesson);
    const buffer = await Packer.toBuffer(doc);

    expect(buffer.length).toBeGreaterThan(5000);
  });

  it("ensureAssetDataUrl preserves existing dataUrl without re-fetching", async () => {
    const asset: UploadedAsset = {
      id: "test_1",
      name: "SGK_Trang_10.png",
      type: "image",
      dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    };
    const resolved = await ensureAssetDataUrl(asset);
    expect(resolved.dataUrl).toBe(asset.dataUrl);
  });

  it("ensureAssetDataUrl handles invalid or nonexistent book gracefully without throwing", async () => {
    const asset: UploadedAsset = {
      id: "test_2",
      name: "Nonexistent_Page.png",
      type: "image",
      taphuanBookKey: "non_existent_book_key",
      taphuanPage: 9999,
    };
    const resolved = await ensureAssetDataUrl(asset);
    expect(resolved.id).toBe("test_2");
    expect(resolved.dataUrl).toBeUndefined();
  });

  it("attaches crops and binds targetStepIndex for Math (Toán)", async () => {
    const testSvg = Buffer.from('<svg width="800" height="1000"><rect fill="#fff"/></svg>');
    const buf = await sharp(testSvg).png().toBuffer();
    const assets: UploadedAsset[] = [
      { id: "m1", name: "Toan_T1.png", type: "image", dataUrl: `data:image/png;base64,${buf.toString("base64")}` },
    ];
    const activities: LessonActivity[] = [
      {
        id: "act_math_1",
        phase: "Khởi động",
        title: "Khởi động: Tình huống thực tế",
        objective: "Làm quen phép cộng",
        durationMinutes: 5,
        teacherActions: [
          "GV cho cả lớp hát bài hát khởi động.",
          "GV chiếu tranh bài toán mở đầu lên tivi và yêu cầu HS quan sát.",
          "GV đặt câu hỏi gợi mở.",
        ],
        studentActions: [
          "HS hát theo nhịp.",
          "HS quan sát tranh tình huống SGK.",
          "HS trả lời câu hỏi.",
        ],
      },
    ];

    const updated = await attachSgkCropsToActivities(activities, assets, {
      subject: "Toán",
      grade: 1,
    });

    expect(updated[0].teacherVisuals).toBeDefined();
    expect(updated[0].teacherVisuals?.length).toBe(1);
    expect(updated[0].teacherVisuals?.[0].caption).toContain("Tranh tình huống");
    expect(updated[0].teacherVisuals?.[0].targetStepIndex).toBe(1);
  });

  it("attaches crops and binds targetStepIndex for Tự nhiên và Xã hội", async () => {
    const testSvg = Buffer.from('<svg width="800" height="1000"><rect fill="#fff"/></svg>');
    const buf = await sharp(testSvg).png().toBuffer();
    const assets: UploadedAsset[] = [
      { id: "s1", name: "TNXH_T1.png", type: "image", dataUrl: `data:image/png;base64,${buf.toString("base64")}` },
    ];
    const activities: LessonActivity[] = [
      {
        id: "act_sci_1",
        phase: "Khám phá",
        title: "Khám phá: Cơ quan hô hấp",
        objective: "Nhận biết các bộ phận cơ quan hô hấp",
        durationMinutes: 15,
        teacherActions: [
          "GV giới thiệu bài học hôm nay.",
          "GV yêu cầu HS quan sát sơ đồ hình 1 trong SGK.",
          "GV tổ chức thảo luận nhóm.",
        ],
        studentActions: [
          "HS lắng nghe.",
          "HS quan sát sơ đồ.",
          "HS thảo luận theo nhóm 4.",
        ],
      },
    ];

    const updated = await attachSgkCropsToActivities(activities, assets, {
      subject: "Tự nhiên và Xã hội",
      grade: 3,
    });

    expect(updated[0].teacherVisuals).toBeDefined();
    expect(updated[0].teacherVisuals?.length).toBe(1);
    expect(updated[0].teacherVisuals?.[0].caption).toContain("sơ đồ");
    expect(updated[0].teacherVisuals?.[0].targetStepIndex).toBe(1);
  });

  it("places visual inline inside activityDocumentBlock.actionPairs", () => {
    const activity: LessonActivity = {
      id: "act_test",
      phase: "Luyện tập",
      title: "Luyện đọc câu ứng dụng",
      objective: "Đọc trôi chảy câu",
      durationMinutes: 10,
      teacherActions: [
        "GV mời 1 HS đọc to câu mẫu.",
        "GV chiếu câu ứng dụng lên tivi và hướng dẫn ngắt nghỉ.",
        "GV cho HS luyện đọc theo cặp.",
      ],
      studentActions: [
        "HS đọc to.",
        "HS theo dõi câu chiếu trên bảng.",
        "HS luyện đọc theo cặp.",
      ],
      teacherVisuals: [
        {
          id: "vis_crop_app",
          caption: "Câu ứng dụng SGK",
          dataUrl: "data:image/png;base64,abc",
          targetStepIndex: 1,
        },
      ],
    };

    const block = activityDocumentBlock(activity, 0);
    expect(block.actionPairs[0].visual).toBeUndefined();
    expect(block.actionPairs[1].visual).toBeDefined();
    expect(block.actionPairs[1].visual?.caption).toBe("Câu ứng dụng SGK");
    expect(block.unplacedVisuals.length).toBe(0);
  });

  it("embeds inline JPEG visuals and sanitizes OMML/<, > and null chars in DOCX export", async () => {
    const testSvg = Buffer.from(
      '<svg width="240" height="160"><rect width="240" height="160" fill="#10b981"/></svg>',
    );
    const jpegBuffer = await sharp(testSvg).jpeg({ quality: 80 }).toBuffer();
    const jpegDataUrl = `data:image/jpeg;base64,${jpegBuffer.toString("base64")}`;

    const lesson: LessonPlan = {
      generalInfo: {
        subject: "Toán",
        grade: "Lớp 3",
        lessonTitle: "Bài 73. Thu thập, phân loại, ghi chép số liệu, bảng số liệu",
        book: "Kết nối tri thức với cuộc sống",
        periods: 2,
        duration: 35,
      },
      outcomes: {
        knowledgeAndSkills: [String.raw`Quy đồng \(\frac{1}{4}\) và \(\frac{3}{8}\), so sánh \(30 > 23\) và \(6 < 23\)`],
        generalCompetencies: ["Tự chủ và tự học"],
        specificCompetencies: ["Năng lực toán học"],
        qualities: ["Chăm chỉ"],
      },
      materials: {
        teacher: ["Tranh SGK"],
        students: ["SGK Toán 3"],
      },
      activities: [],
      periodPlans: [
        {
          periodNumber: 1,
          focus: "Thu thập và phân loại số liệu",
          activities: [
            {
              id: "act_p1_1",
              phase: "Khởi động",
              title: "Khởi động tình huống",
              objective: String.raw`Đếm số thẻ và so sánh \(30 > 23\)`,
              durationMinutes: 10,
              teacherActions: [
                "GV chiếu tranh tình huống mở đầu lên màn hình.",
                "GV yêu cầu HS tính tổng \u00005 + 4 + 3 = 12\u0000 thẻ và so sánh \\(6 < 23\\).",
              ],
              studentActions: [
                "HS quan sát tranh.",
                "HS nêu kết quả \\(12 - 7 = 5\\,^\\circ\\text{C}\\) và kí hiệu \\(|\\!|\\!|\\!|/\\!|\\!|\\).",
              ],
              teacherVisuals: [
                {
                  id: "vis_inline_jpg",
                  caption: "Tranh tình huống bài toán mở đầu SGK",
                  dataUrl: jpegDataUrl,
                  widthPx: 240,
                  heightPx: 160,
                  targetStepIndex: 0,
                },
              ],
            },
          ],
        },
        {
          periodNumber: 2,
          focus: "Thực hành bảng số liệu",
          activities: [
            {
              id: "act_p2_1",
              phase: "Luyện tập",
              title: "Bài tập 1",
              objective: "Đọc bảng số liệu",
              durationMinutes: 25,
              teacherActions: ["GV chiếu bảng số liệu Bài tập 1."],
              studentActions: ["HS đọc số liệu."],
              teacherVisuals: [
                {
                  id: "vis_unplaced_jpg",
                  caption: "Bảng số liệu Bài tập 1 SGK",
                  dataUrl: jpegDataUrl,
                  widthPx: 240,
                  heightPx: 160,
                  targetStepIndex: 99,
                },
              ],
            },
          ],
        },
      ],
    };

    const doc = buildLessonDocxDocument(lesson);
    const rawBuffer = await Packer.toBuffer(doc);
    const finalBlob = await injectMathIntoDocx(rawBuffer);
    const finalBuffer = Buffer.from(await finalBlob.arrayBuffer());

    const zip = await JSZip.loadAsync(finalBuffer);
    const mediaFiles = Object.keys(zip.files).filter((name) => name.startsWith("word/media/"));
    expect(mediaFiles.length).toBeGreaterThanOrEqual(1);
    expect(mediaFiles.some((name) => name.endsWith(".jpg") || name.endsWith(".jpeg"))).toBe(true);

    const docXml = await zip.file("word/document.xml")!.async("string");
    expect(docXml).toContain("Tranh tình huống bài toán mở đầu SGK");
    expect(docXml).toContain("Bảng số liệu Bài tập 1 SGK");
    expect(docXml).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
    expect(docXml).not.toContain('m:val="undefined"');
    expect(docXml).not.toMatch(/<m:t[^>]*>[^<]*[<>][^<]*<\/m:t>/);
    expect(docXml).toContain("&gt;");
    expect(docXml).toContain("&lt;");

    const tempDocxPath = path.join(process.cwd(), "tests", "temp_test_bai73_inline_jpg.docx");
    fs.writeFileSync(tempDocxPath, finalBuffer);
    try {
      const output = execSync(`python tools/verify_docx_table.py "${tempDocxPath}"`, {
        encoding: "utf-8",
      });
      expect(output).toContain("PASSED");
    } finally {
      if (fs.existsSync(tempDocxPath)) {
        fs.unlinkSync(tempDocxPath);
      }
    }
  });

  it("outputs crisp high-DPI (>900px, up to 1280px) crops by default from high-res SGK source", async () => {
    const hiResSvg = Buffer.from(
      '<svg width="1600" height="2200"><rect width="1600" height="2200" fill="#ffffff"/><rect x="120" y="140" width="1360" height="620" fill="#dbeafe" stroke="#1d4ed8" stroke-width="8"/></svg>',
    );
    const hiResBuffer = await sharp(hiResSvg).png().toBuffer();

    const crop = await cropImageWithPadding(hiResBuffer, STANDARD_GRADE1_REGIONS.warmup_recognition);
    expect(crop).not.toBeNull();
    expect(crop!.width).toBeGreaterThanOrEqual(900);
    expect(crop!.width).toBeLessThanOrEqual(1280);
  });

  it("attaches crisp SGK visuals across ALL primary subjects via attachSgkCropsToLesson and respects Firestore 1MB safety", async () => {
    const hiResSvg = Buffer.from(
      '<svg width="1400" height="1900"><rect width="1400" height="1900" fill="#f8fafc"/><circle cx="700" cy="450" r="240" fill="#38bdf8"/></svg>',
    );
    const hiResBuffer = await sharp(hiResSvg).png().toBuffer();
    const dataUrl = `data:image/png;base64,${hiResBuffer.toString("base64")}`;

    const subjects = [
      "Toán",
      "Tự nhiên và Xã hội",
      "Khoa học",
      "Lịch sử và Địa lí",
      "Đạo đức",
      "Tin học",
      "Công nghệ",
      "Âm nhạc",
      "Mĩ thuật",
      "Giáo dục thể chất",
      "Hoạt động trải nghiệm",
      "Tiếng Anh",
    ];

    for (const subject of subjects) {
      const baseActivity: LessonActivity = {
        id: "act_1",
        phase: "Khám phá",
        title: `Khám phá kiến thức ${subject}`,
        objective: `Hình thành kiến thức mới môn ${subject}`,
        durationMinutes: 15,
        teacherActions: ["GV tổ chức cho HS quan sát nội dung SGK và thảo luận"],
        studentActions: ["HS quan sát, thảo luận nhóm và báo cáo"],
      };
      const lesson = {
        generalInfo: { subject, grade: "Lớp 4", lessonTitle: `Bài 1: ${subject}`, book: "Bộ sách Thống nhất", periods: 1, duration: 35 },
        outcomes: { knowledgeAndSkills: ["A"], generalCompetencies: ["B"], specificCompetencies: ["C"], qualities: ["D"] },
        materials: { teacher: ["SGK"], students: ["SGK"] },
        activities: [baseActivity],
        periodPlans: [{ periodNumber: 1, focus: `Tiết 1 ${subject}`, activities: [baseActivity] }],
        assessment: { criteria: [], evidence: [], comments: [] },
        adjustments: { suitablePoints: [], pointsToAdjust: [], nextLessonDirection: [] },
        contextFit: { notes: [] },
        meta: { style: "Dạy thật trên lớp", modelUsed: "test", createdAt: new Date().toISOString() },
      } as LessonPlan;

      const updated = await attachSgkCropsToLesson(lesson, {
        subject,
        grade: "Lớp 4",
        lessonTitle: `Bài 1: ${subject}`,
        book: "Bộ sách Thống nhất",
        bookVolume: "auto",
        periods: 1,
        duration: 35,
        hometownProvince: "auto",
        localityNote: "",
        studentProfile: "auto",
        teachingEnvironment: "auto",
        facilities: "auto",
        style: "Dạy thật trên lớp",
        specialRequest: "",
        allowAiInference: true,
        uploadedAssets: [{ id: "p1", name: "SGK_Trang_10.png", type: "image", dataUrl }],
      });

      const visuals = updated.periodPlans?.[0]?.activities.flatMap((a) => a.teacherVisuals || []) || [];
      expect(visuals.length, `Subject ${subject} must have >=1 cropped SGK visual`).toBeGreaterThanOrEqual(1);
      expect(visuals[0]!.widthPx).toBeGreaterThanOrEqual(600);
      expect(Buffer.byteLength(JSON.stringify(updated), "utf8")).toBeLessThan(950_000);
    }
  }, 20_000);

  it("auto-resolves SGK pages from catalog when uploadedAssets is empty (reload/draft safeguard)", () => {
    const resolved = resolveSgkAssetsForInput({
      subject: "Âm nhạc",
      grade: "Lớp 3",
      lessonTitle: "Chủ đề 5 – Đón xuân về",
      selectedLessonId: "lop-3-am-nhac::5",
      book: "Bộ sách Thống nhất",
      bookVolume: "auto",
      periods: 4,
      duration: 35,
      hometownProvince: "auto",
      localityNote: "",
      studentProfile: "auto",
      teachingEnvironment: "auto",
      facilities: "auto",
      style: "Dạy thật trên lớp",
      specialRequest: "",
      allowAiInference: true,
      uploadedAssets: [],
    });

    expect(resolved.length).toBe(8);
    expect(resolved[0]!.taphuanBookKey).toBe("lop-3-am-nhac");
    expect(resolved[0]!.taphuanPage).toBe(33);
    expect(resolved[7]!.taphuanPage).toBe(40);
  });

  it("maps 8 SGK pages across 4 periods of Music Grade 3 and embeds crisp images in DOCX word/media", async () => {
    const assets: UploadedAsset[] = [];
    for (let page = 33; page <= 40; page++) {
      const svg = Buffer.from(
        `<svg width="1200" height="1600"><rect width="1200" height="1600" fill="#ffffff"/><rect x="80" y="100" width="1040" height="650" fill="#e0f2fe"/><text x="140" y="420" font-size="72" fill="#0369a1">SGK Trang ${page}</text></svg>`,
      );
      const buf = await sharp(svg).png().toBuffer();
      assets.push({
        id: `music3-p${page}`,
        name: `SGK Âm nhạc 3 - Trang ${page}.jpg`,
        type: "image",
        order: page - 32,
        dataUrl: `data:image/png;base64,${buf.toString("base64")}`,
      });
    }

    const mkPeriod = (num: number, title: string, teacherAction: string) => ({
      periodNumber: num,
      focus: title,
      activities: [
        {
          id: `p${num}_a1`,
          phase: "Khởi động",
          title: `Khởi động tiết ${num}`,
          objective: "Tạo hứng thú âm nhạc",
          durationMinutes: 5,
          teacherActions: ["GV chiếu hình ảnh mùa xuân và cho HS quan sát"],
          studentActions: ["HS quan sát và trả lời"],
        },
        {
          id: `p${num}_a2`,
          phase: "Khám phá",
          title,
          objective: `Hình thành kiến thức ${title}`,
          durationMinutes: 20,
          teacherActions: [teacherAction],
          studentActions: ["HS thực hành theo hướng dẫn của GV"],
        },
      ],
    });

    const lesson = {
      generalInfo: {
        subject: "Âm nhạc",
        grade: "Lớp 3",
        lessonTitle: "Chủ đề 5 – Đón xuân về",
        book: "Bộ sách Thống nhất",
        periods: 4,
        duration: 35,
      },
      outcomes: {
        knowledgeAndSkills: ["Hát đúng giai điệu bài Đón xuân về"],
        generalCompetencies: ["Tự chủ và tự học"],
        specificCompetencies: ["Thể hiện âm nhạc"],
        qualities: ["Yêu nước"],
      },
      materials: { teacher: ["SGK Âm nhạc 3"], students: ["SGK Âm nhạc 3"] },
      activities: [],
      periodPlans: [
        mkPeriod(1, "Học hát bài Đón xuân về", "GV chiếu bài hát Đón xuân về và hướng dẫn HS tập hát"),
        mkPeriod(2, "Đọc nhạc: Bài đọc nhạc số 3", "GV chiếu bài đọc nhạc số 3 với kí hiệu bàn tay"),
        mkPeriod(3, "Thường thức âm nhạc: Đàn vi-ô-lông", "GV chiếu ảnh đàn vi-ô-lông và giới thiệu cấu tạo"),
        mkPeriod(4, "Ôn tập biểu diễn và vận dụng", "GV chiếu tranh gợi ý biểu diễn bài hát và nhạc cụ gõ"),
      ],
      assessment: { criteria: [], evidence: [], comments: [] },
      adjustments: { suitablePoints: [], pointsToAdjust: [], nextLessonDirection: [] },
      contextFit: { notes: [] },
      meta: { style: "Dạy thật trên lớp", modelUsed: "test", createdAt: new Date().toISOString() },
    } as LessonPlan;

    const withCrops = await attachSgkCropsToLesson(lesson, {
      subject: "Âm nhạc",
      grade: "Lớp 3",
      lessonTitle: "Chủ đề 5 – Đón xuân về",
      selectedLessonId: "lop-3-am-nhac::5",
      book: "Bộ sách Thống nhất",
      bookVolume: "auto",
      periods: 4,
      duration: 35,
      hometownProvince: "auto",
      localityNote: "",
      studentProfile: "auto",
      teachingEnvironment: "auto",
      facilities: "auto",
      style: "Dạy thật trên lớp",
      specialRequest: "",
      allowAiInference: true,
      uploadedAssets: assets,
    });

    // Verify every single one of the 4 periods gets visuals from its proportional page slice
    const expectedPagesByPeriod = [
      ["Trang 33", "Trang 34"],
      ["Trang 35", "Trang 36"],
      ["Trang 37", "Trang 38"],
      ["Trang 39", "Trang 40"],
    ];

    for (let idx = 0; idx < 4; idx++) {
      const pVisuals = withCrops.periodPlans![idx]!.activities.flatMap((a) => a.teacherVisuals || []);
      expect(pVisuals.length, `Tiết ${idx + 1} must have >=1 cropped SGK visual`).toBeGreaterThanOrEqual(1);
      expect(
        expectedPagesByPeriod[idx]!.some((pg) => (pVisuals[0]!.sourcePage || "").includes(pg)),
        `Tiết ${idx + 1} visual should come from ${expectedPagesByPeriod[idx]!.join("/")}, got ${pVisuals[0]!.sourcePage}`,
      ).toBe(true);
    }

    // No duplicate visuals in top-level lesson.activities when periodPlans exists
    expect(withCrops.activities.some((a) => a.teacherVisuals && a.teacherVisuals.length > 0)).toBe(false);
    // Safely under Firestore 1 MB limit
    expect(Buffer.byteLength(JSON.stringify(withCrops), "utf8")).toBeLessThan(820_000);

    // Export real DOCX and verify word/media/* contains embedded images
    const doc = buildLessonDocxDocument(withCrops);
    const docxBuf = await Packer.toBuffer(doc);
    const zip = await JSZip.loadAsync(docxBuf);
    const mediaFiles = Object.keys(zip.files).filter((name) => name.startsWith("word/media/"));
    expect(mediaFiles.length).toBeGreaterThanOrEqual(4);
  }, 25_000);

  it("emits ultra-lightweight /api/taphuan/crop URLs when preferCropUrl is enabled so 4-period 9-page lessons stay tiny (< 30 KB)", async () => {
    const cropUrl = buildTaphuanCropUrl("lop-5-mi-thuat", 40, [80, 60, 520, 940], 0.06, 1600);
    expect(cropUrl).toContain("/api/taphuan/crop?");
    expect(cropUrl).toContain("bookKey=lop-5-mi-thuat");
    expect(cropUrl).toContain("page=40");
    expect(cropUrl).toContain("box=80%2C60%2C520%2C940");
    expect(cropUrl).toContain("mw=1600");

    const testSvg = Buffer.from('<svg width="400" height="560"><rect width="400" height="560" fill="#f8fafc"/></svg>');
    const buf = await sharp(testSvg).jpeg({ quality: 80 }).toBuffer();
    const tinyDataUrl = `data:image/jpeg;base64,${buf.toString("base64")}`;

    const assets: UploadedAsset[] = Array.from({ length: 9 }, (_, i) => ({
      id: `mt5_p${40 + i}`,
      name: `lop-5-mi-thuat-trang-${40 + i}.jpg`,
      type: "image",
      mimeType: "image/jpeg",
      taphuanBookKey: "lop-5-mi-thuat",
      taphuanPage: 40 + i,
      dataUrl: tinyDataUrl,
    }));

    const mkPeriod = (num: number) => ({
      periodNumber: num,
      focus: `Tiết ${num}: Quan sát và thực hành tranh cảnh sắc quê hương`,
      activities: [
        {
          id: `mt_p${num}_a1`,
          phase: "Khám phá",
          title: `Khám phá: Quan sát tranh phong cảnh quê hương (Tiết ${num})`,
          objective: "Nhận biết bố cục và màu sắc tranh phong cảnh",
          durationMinutes: 15,
          teacherActions: ["GV chiếu tranh minh họa SGK và yêu cầu HS quan sát màu sắc, bố cục."],
          studentActions: ["HS quan sát tranh SGK và trả lời câu hỏi."],
        },
      ],
    });

    const lesson = {
      generalInfo: {
        subject: "Mĩ thuật",
        grade: "Lớp 5",
        lessonTitle: "Cảnh sắc quê hương",
        book: "Kết nối tri thức",
        periods: 4,
        duration: 35,
      },
      outcomes: {
        knowledgeAndSkills: ["Vẽ được tranh cảnh sắc quê hương"],
        generalCompetencies: ["Tự chủ và tự học"],
        specificCompetencies: ["Quan sát và nhận thức thẩm mĩ"],
        qualities: ["Yêu nước"],
      },
      materials: { teacher: ["SGK Mĩ thuật 5"], students: ["Giấy vẽ, màu vẽ"] },
      activities: [],
      periodPlans: [mkPeriod(1), mkPeriod(2), mkPeriod(3), mkPeriod(4)],
      assessment: { criteria: [], evidence: [], comments: [] },
      adjustments: { suitablePoints: [], pointsToAdjust: [], nextLessonDirection: [] },
      contextFit: { notes: [] },
      meta: { style: "Dạy thật trên lớp", modelUsed: "test", createdAt: new Date().toISOString() },
    } as LessonPlan;

    const withUrls = await attachSgkCropsToLesson(
      lesson,
      {
        subject: "Mĩ thuật",
        grade: "Lớp 5",
        lessonTitle: "Cảnh sắc quê hương",
        book: "Kết nối tri thức",
        bookVolume: "auto",
        periods: 4,
        duration: 35,
        hometownProvince: "auto",
        localityNote: "",
        studentProfile: "auto",
        teachingEnvironment: "auto",
        facilities: "auto",
        style: "Dạy thật trên lớp",
        specialRequest: "",
        allowAiInference: true,
        uploadedAssets: assets,
      },
      { preferCropUrl: true },
    );

    const allVisuals = (withUrls.periodPlans || []).flatMap((p) =>
      p.activities.flatMap((a) => a.teacherVisuals || []),
    );
    expect(allVisuals.length).toBeGreaterThanOrEqual(4);
    for (const vis of allVisuals) {
      expect(vis.dataUrl).toMatch(/^\/api\/taphuan\/crop\?/);
    }
    expect(withUrls.activities.some((a) => a.teacherVisuals && a.teacherVisuals.length > 0)).toBe(false);
    // Whole 4-period 9-page lesson with 4+ 4K crop links fits in < 30 KB (vs 921,600 B Firestore cap!)
    expect(Buffer.byteLength(JSON.stringify(withUrls), "utf8")).toBeLessThan(30_000);
  }, 25_000);
});
