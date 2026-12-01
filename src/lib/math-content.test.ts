import { describe, expect, it } from "vitest";
import {
  findMultipleChoiceMismatch,
  findSimpleArithmeticMismatch,
  latexToReadableText,
  mathContentToReadableText,
  normalizeMathContent,
  normalizeMathContentDeep,
  parseMathContent,
  validateMathContent,
} from "./math-content";

describe("math-content", () => {
  it("parses Vietnamese text with inline and display formulas", () => {
    const value = String.raw`Tính \(x + 5 = 12\), rồi trình bày \[\frac{3}{4}+\frac{1}{4}=1\]`;
    expect(parseMathContent(value)).toEqual([
      { type: "text", value: "Tính " },
      { type: "inline-math", value: "x + 5 = 12" },
      { type: "text", value: ", rồi trình bày " },
      { type: "display-math", value: String.raw`\frac{3}{4}+\frac{1}{4}=1` },
    ]);
  });

  it("normalizes Unicode operators only inside formulas", () => {
    const input = String.raw`Khoảng 3–5 phút: \(6 × 4 ≥ 20\)`;
    expect(normalizeMathContent(input)).toBe(String.raw`Khoảng 3–5 phút: \(6 \times 4 \geq 20\)`);
  });

  it("accepts common primary math and vertical arithmetic", () => {
    const value = String.raw`\(\sqrt{25}=5\), \(60^\circ\), \(20\,\mathrm{cm}^2\) \[\begin{array}{r}165\\+126\\\hline291\end{array}\]`;
    expect(validateMathContent(value)).toEqual([]);
  });

  it("reports legacy, unclosed and invalid expressions", () => {
    expect(validateMathContent("$x+1$").some((issue) => issue.code === "legacy-delimiter")).toBe(true);
    expect(validateMathContent(String.raw`\(x+1`).some((issue) => issue.code === "unclosed-delimiter")).toBe(true);
    expect(validateMathContent(String.raw`\(\frac{1}\)`).some((issue) => issue.code === "invalid-latex")).toBe(true);
  });

  it("detects plain formulas without flagging time ranges", () => {
    expect(validateMathContent("GV yêu cầu tính 2 + 3 = 5.", { requireDelimitedFormulas: true }).some((issue) => issue.code === "plain-formula")).toBe(true);
    expect(validateMathContent("Hoạt động kéo dài 3-5 phút.", { requireDelimitedFormulas: true })).toEqual([]);
  });

  it("survives JSON escaping and multiple inline formulas", () => {
    const source = String.raw`So sánh \\(a_1 \\in A\\) và \\(a_1 \\neq b_2\\).`;
    const parsed = JSON.parse(JSON.stringify({ value: source })) as { value: string };
    expect(parsed.value).toBe(source);
    expect(parseMathContent(parsed.value).filter((segment) => segment.type === "inline-math")).toHaveLength(2);
    expect(validateMathContent(parsed.value)).toEqual([]);
  });

  it("repairs over-escaped delimiters and underlined blanks from AI JSON", () => {
    const source = String.raw`Điền số vào \\(2 \\times 7 = 14\\̲\\).`;
    expect(normalizeMathContent(source)).toBe(String.raw`Điền số vào \(2 \times 7 = 14\).`);
    expect(validateMathContent(source)).toEqual([]);
  });

  it("detects simple arithmetic mismatches for final repair routing", () => {
    expect(findSimpleArithmeticMismatch("GV ghi \\(2 + 2 = 6\\)."))
      .toMatchObject({ equation: "2 + 2 = 6", expression: "2 + 2", stated: "6", computed: 4 });
  });

  it("handles chained equations, parentheses, thousand separators and negated contexts without false positives", () => {
    expect(findSimpleArithmeticMismatch(String.raw`\(4 + 3 = 3 + 4 = 7\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(746 + 487 = 487 + 746 = 1\,233\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(7{,}142 + 462 = 7{,}604\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(56 + 4{,}763 = 4{,}763 + 56 = 4{,}819\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`Ví dụ bàn dài \(120\,\mathrm{cm}\) thì đoạn vẽ dài \(120 : 50 = 2{,}4\,\mathrm{cm}\), không phải \(2\,\mathrm{cm}\).`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(120 : 50 = 2{,}4\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(? + 304 = 304 + 1\,975\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(746 + ? = 487 + 746\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(\square + 304 = 304 + 1\,975\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(30 + 89 + 70 = 30 + 70 + \ldots = 189\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`Bài 2: \(92 + 74 + 26 = 192\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`Bài 3 : \(68 + 207 + 3 = 68 + (207 + 3) = 278\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(182 + 75 + 218 = 182 + 218 + 75 = 475\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\((45\,000 + 75\,000) + 25\,000 = 45\,000 + (75\,000 + 25\,000) = 145\,000\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`Kết quả đúng là \(746 + 487 = 1\,233\), không phải \(746 + 487 = 487\).`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`HS nhầm thành \(4 + 3 = 3\) thay vì 7.`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`HS có thể nhầm \(120 : 50 = 2\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(120 : 50 = 2\) (sai do chưa chia phần thập phân)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(120 : 50 = 2\) là sai`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(17 : 3 = 5\text{ (dư 2)}\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(17 : 3 = 5\) (dư 2)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(17 : 3 = 5\) dư 2`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(3 : 4 = 75\%\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(45 : 100 = 45\%\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`Ước lượng: \(48 + 51 = 100\)`)).toBeNull();
    expect(findSimpleArithmeticMismatch(String.raw`\(746 + 487 = 487 + 746 = 1\,200\)`)).toMatchObject({
      computed: 1233,
    });
  });

  it("auto-wraps plain arithmetic formulas in text segments during normalizeMathContent", () => {
    const raw = "GV yêu cầu tính 20 000 + 15 000 = 35 000 trong khoảng 3-5 phút.";
    const normalized = normalizeMathContent(raw);
    expect(normalized).toContain(String.raw`\(20 000 + 15 000 = 35 000\)`);
    expect(normalized).toContain("3-5 phút");
    expect(validateMathContent(normalized, { requireDelimitedFormulas: true })).toEqual([]);
  });

  it("deep-normalizes only string values without changing schema", () => {
    const source = {
      lesson: String.raw`Tính \(6 × 4 ≥ 20\)`,
      activities: [{ durationMinutes: 5, text: String.raw`\(12 ÷ 3 = 4\)` }],
      enabled: true,
    };
    expect(normalizeMathContentDeep(source)).toEqual({
      lesson: String.raw`Tính \(6 \times 4 \geq 20\)`,
      activities: [{ durationMinutes: 5, text: String.raw`\(12 \div 3 = 4\)` }],
      enabled: true,
    });
  });

  it("leaves legacy plain text without delimiters unchanged", () => {
    const value = "Học sinh dùng thước đo cạnh dài 5 cm.";
    expect(normalizeMathContent(value)).toBe(value);
    expect(parseMathContent(value)).toEqual([{ type: "text", value }]);
  });

  it("creates readable fallback without raw commands", () => {
    expect(latexToReadableText(String.raw`\frac{3}{4} \times 20\,\mathrm{cm}`)).toContain("(3)/(4) × 20 cm");
    expect(mathContentToReadableText(String.raw`Kết quả \(\sqrt{25}=5\)`)).toBe("Kết quả √(25)=5");
  });

  it("repairs dropped-backslash LaTeX artifacts such as (5,\\mathrm{viên}), (5,\\mathrm{cm}) and nested (? - \\(14 = 25\\))", () => {
    const broken = String.raw`Việt cho bạn (5,\mathrm{viên}) bi dài (12,\mathrm{cm}); tìm số thích hợp (? - \(14 = 25\)) và (? + 20 = 35).`;
    const normalized = normalizeMathContent(broken);
    expect(normalized).toContain("5 viên");
    expect(normalized).toContain(String.raw`\(12\,\mathrm{cm}\)`);
    expect(normalized).toContain(String.raw`\(? - 14 = 25\)`);
    expect(normalized).toContain(String.raw`\(? + 20 = 35\)`);
    expect(validateMathContent(normalized, { requireDelimitedFormulas: true })).toEqual([]);
  });

  it("detects wrong multiple-choice letter selection inline and across separated GV/HS multi-item prompts", () => {
    const wrongInline = "Câu 1a: A. 51; B. 11; C. 61. HS chọn A vì số bị trừ là 25 + 36 = 61.";
    expect(findMultipleChoiceMismatch(wrongInline)).toEqual({
      chosenLetter: "A",
      chosenValue: 51,
      computedValue: 61,
      expectedLetter: "C",
    });

    const wrongSeparated = [
      "GV nêu Bài 1: a) Biết số trừ là 36 và hiệu là 25, số bị trừ là: A. 51; B. 11; C. 61. b) Biết số bị trừ là 52 và hiệu là 28, số trừ là: A. 80; B. 26; C. 24.",
      "HS trả lời: a) Chọn A vì 25 + 36 = 61; b) Chọn C vì 52 - 28 = 24.",
    ].join(" ");
    expect(findMultipleChoiceMismatch(wrongSeparated)).toMatchObject({
      chosenLetter: "A",
      computedValue: 61,
      expectedLetter: "C",
    });

    const correctSeparated = [
      "GV nêu Bài 1: a) A. 51; B. 11; C. 61. b) A. 80; B. 26; C. 24.",
      "HS trả lời: a) Chọn C vì 25 + 36 = 61; b) Chọn C vì 52 - 28 = 24.",
    ].join(" ");
    expect(findMultipleChoiceMismatch(correctSeparated)).toBeNull();

    const selfContradict = "HS trả lời: câu a chọn A vì số bị trừ là 25 + 36 = 61 nhưng đáp án đúng theo các lựa chọn là C. 61.";
    expect(findMultipleChoiceMismatch(selfContradict)).toMatchObject({
      chosenLetter: "A",
      expectedLetter: "C",
    });

    const optionListNounPhrase = [
      "GV chiếu Luyện tập 1: a) A. 51; B. 11; C. 61. b) A. 80; B. 34; C. 24.",
      "HS trao đổi, tính và giơ thẻ đáp án: câu a, số bị trừ là 25 + 36 = 61, đối chiếu các lựa chọn A. 51, B. 11, C. 61 nên chọn C; câu b, số trừ là 52 - 28 = 24, đối chiếu các lựa chọn A. 80, B. 34, C. 24 nên chọn C.",
    ].join(" ");
    expect(findMultipleChoiceMismatch(optionListNounPhrase)).toBeNull();
  });

  it("does not misparse Vietnamese section labels like 'Luyện tập 2: \\(64 - 24 = 40\\)' as division", () => {
    expect(findSimpleArithmeticMismatch("Luyện tập 2: \\(64 - 24 = 40\\); đáp số: 40 con vịt.")).toBeNull();
    expect(findSimpleArithmeticMismatch("Luyện tập 2: 64 - 24 = 40; Hoạt động 1: 20 + 15 = 35.")).toBeNull();
    expect(findSimpleArithmeticMismatch("Hoạt động 2: \\(25 + 14 = 39\\)")).toBeNull();
    // Genuine wrong division must still be caught
    expect(findSimpleArithmeticMismatch("Tính 24 : 6 = 5.")).not.toBeNull();
  });
});
