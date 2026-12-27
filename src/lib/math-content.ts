import katex from "katex";

export type MathContentSegment = {
  type: "text" | "inline-math" | "display-math";
  value: string;
};

export type MathContentIssue = {
  code: "legacy-delimiter" | "unclosed-delimiter" | "empty-expression" | "unsafe-command" | "invalid-latex" | "raw-latex" | "plain-formula";
  message: string;
  expression?: string;
};

const forbiddenLatexCommand = /\\(?:def|gdef|edef|xdef|newcommand|renewcommand|providecommand|include|input|write|openout|read|csname|htmlClass|htmlId|htmlStyle|htmlData|href|url)\b/i;
const rawLatexCommand = /\\(?:frac|dfrac|tfrac|sqrt|times|div|cdot|pm|leq|geq|neq|mathrm|text|ldots|dots|cdots|square|Box|begin\s*\{(?:array|aligned|matrix|cases)\})/;
const plainFormulaPattern = /(?:^|[\s:;(])(?:(?:[A-Za-z]\s*=\s*)?\d+(?:[.,]\d+)?\s*(?:[+×÷=<>]|<=|>=|!=)\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*[−–—-]\s*\d+(?:[.,]\d+)?\s*=)/;

function repairOverEscapedMathSource(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/\\+\u0332/g, "")
    .replace(/\\\\\(/g, String.raw`\(`)
    .replace(/\\\\\)/g, String.raw`\)`)
    .replace(/\\\\\[/g, String.raw`\[`)
    .replace(/\\\\\]/g, String.raw`\]`)
    // Repair nested broken delimiters from dropped outer backslash, e.g. "(? - \(14 = 25\))" or "(? = \(64 - 24 = 40))"
    .replace(
      /(?<!\\)\(\s*(\?|\d+(?:[.,]\d+)?)\s*([+×÷:=−–—-])\s*\\\(\s*([^)\n]{1,60}?)\s*(?:\\\))?\s*\)/g,
      (_m, left: string, op: string, inner: string) => String.raw`\(${left} ${op} ${inner.trim()}\)`,
    )
    // Repair dropped-backslash inline math containing raw LaTeX commands:
    // - Pure number + Vietnamese accented unit like "(5,\mathrm{viên})" -> plain Vietnamese "5 viên" (avoids KaTeX unicodeTextInMathMode)
    // - SI/ASCII math like "(5,\mathrm{cm})" or "(2\times 3)" -> "\(5\,\mathrm{cm}\)"
    .replace(
      /(?<!\\)\(([^()\n]{0,80}\\[A-Za-z]+[^()\n]{0,80})\)/g,
      (_m, inner: string) => {
        const plainVietUnit = inner.trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:\\,|\\;|,)?\s*\\(?:mathrm|text)\s*\{([^}]*[^\x00-\x7F][^}]*)\}$/);
        if (plainVietUnit) {
          return `${plainVietUnit[1]} ${plainVietUnit[2]!.trim()}`;
        }
        const cleanedInner = inner.replace(/(\d)\s*,\s*\\(mathrm|text)\b/g, String.raw`$1\,\\$2`);
        return String.raw`\(${cleanedInner}\)`;
      },
    )
    // Repair dropped-backslash placeholder equations like "(? + 20 = 35)" or "(14 + ? = 28)"
    .replace(
      /(?<!\\)\(\s*(\?|\d+(?:[.,]\d+)?)\s*([+×÷:\-−–—])\s*(\?|\d+(?:[.,]\d+)?)\s*=\s*(\?|\d+(?:[.,]\d+)?)\s*\)/g,
      (match, a: string, op: string, b: string, c: string) => {
        if (a !== "?" && b !== "?" && c !== "?") return match;
        return String.raw`\(${a} ${op} ${b} = ${c}\)`;
      },
    );
}

function repairOverEscapedLatexCommands(value: string) {
  return value.replace(/\\+\u0332/g, "").replace(/\\\\([A-Za-z])/g, "\\$1");
}

function numericValue(value: string) {
  return Number(
    value
      .replace(/(\d)(?:\{,\}|\\\\[,;:!]|\\[,;:!])(\d{3}\b)/g, "$1$2")
      .replace(/\{,\}/g, ".")
      .replace(/\\[,;:!]/g, "")
      .replace(/\s+/g, "")
      .replace(",", "."),
  );
}

const arithmeticNumberChunk = String.raw`-?\d+(?:(?:\{,\}|\\\\[,;:!]|\\[,;:!]|\s)\d{3})*(?:[.,]\d+)?`;
const arithmeticOperatorChunk = String.raw`\\times|\\div|[+×÷:]|[−–—-]`;
const arithmeticSidePattern = new RegExp(
  String.raw`^(?:\s*\(*\s*${arithmeticNumberChunk}\s*\)*\s*(?:${arithmeticOperatorChunk})\s*)*\s*\(*\s*${arithmeticNumberChunk}\s*\)*\s*$`,
);
const arithmeticTokenPattern = new RegExp(
  String.raw`(?<![+\-×÷:(=\s])-?\d+(?:(?:\{,\}|\\\\[,;:!]|\\[,;:!]|\s)\d{3})*(?:[.,]\d+)?|\d+(?:(?:\{,\}|\\\\[,;:!]|\\[,;:!]|\s)\d{3})*(?:[.,]\d+)?|\\times|\\div|[+×÷:()]|[−–—-]`,
  "g",
);
const negatedEquationContextPattern = /(?:không\s*phải(?:\s*bằng|\s*là)?|thay\s*vì|chứ\s*không\s*phải|tránh\s*(?:viết|nhầm|ghi)|nếu\s*(?:hs|học\s*sinh|em)\s*(?:nhầm|sai|viết\s*sai|tính\s*sai|làm\s*sai)|(?:hs|học\s*sinh|em)?\s*(?:dễ|thường|có\s*thể)?\s*nhầm\s*(?:thành|là|rằng)?|sai\s*thường\s*gặp|lỗi\s*(?:sai|thường\s*gặp|dự\s*kiến|hs\s*dễ\s*mắc)|dự\s*kiến\s*lỗi|sai\s*lầm|sai\s*sót)\s*[:：]?\s*$/iu;
const negatedEquationPostContextPattern = /^\s*(?:[,;.]\s*)?(?:chứ\s*không\s*phải|không\s*phải(?:\s*bằng|\s*là)?|thay\s*vì|tránh\s*(?:viết|nhầm|ghi)|\((?:sai|chưa\s*đúng|không\s*đúng|nhầm)[^)]*\)|là\s*(?:sai|chưa\s*đúng|không\s*đúng)|(?:chưa\s*đúng|không\s*đúng|sai\b))/iu;
const remainderPostContextPattern = /^\s*(?:\\text\s*\{)?\s*(?:[,;.]\s*)?\(?\s*dư\b/iu;
const percentagePostContextPattern = /^\s*(?:\\?%|\\text\s*\{\s*%\}|\s*phần\s*trăm)/iu;
const approximationContextPattern = /(?:làm\s*tròn|ước\s*lượng|xấp\s*xỉ|gần\s*bằng|khoảng)\s*[:：]?\s*$/iu;

function computeArithmeticExpression(expression: string): number | null {
  if (!arithmeticSidePattern.test(expression)) return null;
  const rawTokens = expression.match(arithmeticTokenPattern) || [];
  if (!rawTokens.length) return null;

  const evalFlat = (tokens: Array<number | string>): number | null => {
    if (tokens.length === 0 || tokens.length % 2 === 0) return null;
    const first = tokens[0];
    if (typeof first !== "number" || !Number.isFinite(first)) return null;
    let current = first;
    const values: number[] = [];
    const ops: string[] = [];
    for (let index = 1; index < tokens.length; index += 2) {
      const op = String(tokens[index] ?? "");
      const right = tokens[index + 1];
      if (typeof right !== "number" || !Number.isFinite(right)) return null;
      if (op === "×" || op === String.raw`\times`) {
        current *= right;
      } else if (op === "÷" || op === ":" || op === String.raw`\div`) {
        if (right === 0) return null;
        current /= right;
      } else if (op === "+" || /[−–—-]/.test(op)) {
        values.push(current);
        ops.push(/[−–—-]/.test(op) ? "-" : "+");
        current = right;
      } else {
        return null;
      }
    }
    values.push(current);
    return values.slice(1).reduce((total, val, idx) => (ops[idx] === "-" ? total - val : total + val), values[0] ?? 0);
  };

  const stack: Array<Array<number | string>> = [[]];
  for (const token of rawTokens) {
    if (token === "(") {
      stack.push([]);
    } else if (token === ")") {
      if (stack.length <= 1) return null;
      const group = stack.pop()!;
      const groupVal = evalFlat(group);
      if (groupVal === null) return null;
      stack[stack.length - 1].push(groupVal);
    } else if (/^-?\d/.test(token)) {
      const num = numericValue(token);
      if (!Number.isFinite(num)) return null;
      stack[stack.length - 1].push(num);
    } else {
      stack[stack.length - 1].push(token);
    }
  }
  if (stack.length !== 1) return null;
  const top = stack[0];
  if (top.length < 1) return null;
  return evalFlat(top);
}

const chainedEquationSideChunk = String.raw`(?:(?:\(\s*)*${arithmeticNumberChunk}(?:\s*\))*(?:\s*(?:${arithmeticOperatorChunk})\s*(?:\(\s*)*${arithmeticNumberChunk}(?:\s*\))*)*)`;
const chainedEquationRunPattern = new RegExp(
  String.raw`(?<![?:A-Za-z_…\d])(?<![?:A-Za-z_…]+\s*(?:\\times|\\div|[+×÷:]|[−–—-])\s*)${chainedEquationSideChunk}(?:\s*=\s*${chainedEquationSideChunk})+(?![?:A-Za-z_…\d])(?!\s*(?:\\times|\\div|[+×÷:]|[−–—-])\s*[?:A-Za-z_…])`,
  "g",
);

export function findSimpleArithmeticMismatch(value: string) {
  const rawCleaned = repairOverEscapedMathSource(String(value || ""));
  // Replace colon labels like "Bài 2: 92 + 74" or "Cách 1 : 68 + 207" and LaTeX blank placeholders before scanning
  const cleaned = rawCleaned
    .replace(/(\d)\s*:\s*(?=\\[\(\[])/gu, "$1; ")
    .replace(/\\\(|\\\)|\\\[|\\\]/g, " ")
    .replace(/(\d)(?:\{,\}|\\\\[,;:!]|\\[,;:!])(\d{3}\b)/g, "$1$2")
    .replace(/(\d)(?:\{,\}|\\\\[,;:!]|\\[,;:!])(\d{3}\b)/g, "$1$2")
    .replace(/(\d)\{,\}(\d)/g, "$1.$2")
    .replace(/\\(?:dots|ldots|cdots|square|Box|text\s*\{\s*\?\s*\})|\[\s*\?\s*\]|\(\s*\?\s*\)|\.{3,}|_{2,}|…/gu, " ? ")
    .replace(
      /(?:bài|câu|ý|phần|nhiệm vụ|nhóm|tổ|cách|bước|mẫu|ví dụ|phiếu|hình|tiết|đợt|lần|tỉ lệ|tỉ số|luyện tập|hoạt động|khám phá|vận dụng|thực hành|trò chơi|cột|dòng|hàng|mục|tình huống|đề|vòng|phút)\s*\d+\s*:/giu,
      "; ",
    )
    .replace(/(?:^|[.;(\n\r[-])\s*\d+\s*:\s+/gu, "; ");
  for (const match of cleaned.matchAll(chainedEquationRunPattern)) {
    const startIdx = match.index ?? 0;
    const endIdx = startIdx + match[0].length;
    const beforeSlice = cleaned.slice(Math.max(0, startIdx - 40), startIdx);
    const afterSlice = cleaned.slice(endIdx, Math.min(cleaned.length, endIdx + 40));
    // Skip partial matches that are adjacent to another arithmetic operator, =, ?, or variable
    if (/(?:\\times|\\div|[+×÷:=?]|[−–—-])\s*$/u.test(beforeSlice) || /^\s*(?:\\times|\\div|[+×÷:=?]|[−–—-])/u.test(afterSlice)) {
      continue;
    }
    // Skip division with remainder (e.g. 17 : 3 = 5 (dư 2) or 17 : 3 = 5 dư 2)
    if (remainderPostContextPattern.test(afterSlice)) {
      continue;
    }
    // Skip percentages (e.g. 3 : 4 = 75% or 0,25 = 25%)
    if (percentagePostContextPattern.test(afterSlice)) {
      continue;
    }
    const fullRun = match[0].replace(/[.,;]+$/g, "").trim();
    const prefixContext = cleaned.slice(Math.max(0, startIdx - 70), startIdx).trim();
    const postfixContext = cleaned.slice(endIdx, Math.min(cleaned.length, endIdx + 70));
    if (
      negatedEquationContextPattern.test(prefixContext) ||
      negatedEquationPostContextPattern.test(postfixContext) ||
      approximationContextPattern.test(prefixContext)
    ) {
      continue;
    }
    const sides = fullRun.split("=").map((s) => s.trim()).filter(Boolean);
    if (sides.length < 2) continue;
    const evaluatedSides = sides.map((side) => ({
      side,
      hasOperator: /(?:\\times|\\div|[+×÷:]|[−–—-])/.test(side.replace(/^-/, "")),
      value: computeArithmeticExpression(side),
    }));
    if (evaluatedSides.some((item) => item.value === null)) continue;
    if (!evaluatedSides.some((item) => item.hasOperator)) continue;
    const first = evaluatedSides[0]!;
    for (let i = 1; i < evaluatedSides.length; i += 1) {
      const current = evaluatedSides[i]!;
      if (Math.abs((first.value ?? 0) - (current.value ?? 0)) > 1e-9) {
        const exprSide = first.hasOperator ? first : current;
        const otherSide = exprSide === first ? current : first;
        return {
          equation: `${first.side} = ${current.side}`,
          expression: exprSide.side,
          stated: otherSide.side,
          computed: exprSide.value!,
        };
      }
    }
  }
  return null;
}

export type MultipleChoiceMismatch = {
  chosenLetter: string;
  chosenValue: number;
  computedValue: number;
  expectedLetter: string;
};

export function findMultipleChoiceMismatch(value: string): MultipleChoiceMismatch | null {
  const cleaned = repairOverEscapedMathSource(String(value || ""))
    .replace(/\\\(|\\\)|\\\[|\\\]/g, " ")
    .replace(/(\d)(?:\{,\}|\\\\[,;:!]|\\[,;:!])(\d{3}\b)/g, "$1$2")
    .replace(/(\d)\{,\}(\d)/g, "$1.$2");

  // Catch explicit mid-sentence self-contradictions like "chọn A vì ... nhưng đáp án đúng ... là C. 61"
  const selfContradict = cleaned.match(
    /(?:chọn|khoanh(?:\s+vào)?)\s*([A-D])\b[^.\n]{0,120}?\bnhưng\s+đáp\s*án\s+đúng[^.\n]{0,60}?\b([A-D])\s*[.:)]?\s*(-?\d+(?:[.,]\d+)?)?/iu,
  );
  if (selfContradict && selfContradict[1]!.toUpperCase() !== selfContradict[2]!.toUpperCase()) {
    const val = selfContradict[3] ? Number(selfContradict[3].replace(",", ".")) : NaN;
    return {
      chosenLetter: selfContradict[1]!.toUpperCase(),
      chosenValue: NaN,
      computedValue: Number.isFinite(val) ? val : NaN,
      expectedLetter: selfContradict[2]!.toUpperCase(),
    };
  }

  // Match multiple-choice numeric option blocks like "A. 51; B. 11; C. 61" (optionally with D)
  const optionBlockPattern = /\bA\s*[.:)]\s*(-?\d+(?:[.,]\d+)?)\s*(?:[;,/|]|\s+)+\s*B\s*[.:)]\s*(-?\d+(?:[.,]\d+)?)(?:\s*(?:[;,/|]|\s+)+\s*C\s*[.:)]\s*(-?\d+(?:[.,]\d+)?))?(?:\s*(?:[;,/|]|\s+)+\s*D\s*[.:)]\s*(-?\d+(?:[.,]\d+)?))?/g;
  const rawBlocks = Array.from(cleaned.matchAll(optionBlockPattern));
  if (!rawBlocks.length) return null;

  const parsedBlocks = rawBlocks.map((match) => {
    const options = new Map<string, number>();
    const letters = ["A", "B", "C", "D"] as const;
    letters.forEach((letter, idx) => {
      const rawNum = match[idx + 1];
      if (rawNum !== undefined) {
        const parsed = Number(rawNum.replace(",", "."));
        if (Number.isFinite(parsed)) options.set(letter, parsed);
      }
    });
    const startIdx = match.index ?? 0;
    const prefix = cleaned.slice(Math.max(0, startIdx - 120), startIdx);
    const labelMatches = Array.from(prefix.matchAll(/(?:câu|bài|ý|phần)?\s*(\d+[a-d]|[a-d])\s*[.):]/gi));
    const label = labelMatches.length ? labelMatches[labelMatches.length - 1]![1]!.toLowerCase() : "";
    return { startIdx, endIdx: startIdx + match[0].length, options, label };
  }).filter((b) => b.options.size >= 2);

  if (!parsedBlocks.length) return null;

  const choicePattern = /(?:chọn|khoanh(?:\s+vào)?|đáp\s*án(?:\s+đúng)?(?:\s+là)?)\s*(?:đáp\s*án\s*|phương\s*án\s*)?([A-D])\b/giu;
  for (const choiceMatch of cleaned.matchAll(choicePattern)) {
    const choiceIdx = choiceMatch.index ?? 0;
    if (choiceIdx < parsedBlocks[0]!.endIdx) continue;
    const beforeChoice = cleaned.slice(Math.max(0, choiceIdx - 45), choiceIdx);
    const afterChoice = cleaned.slice(choiceIdx + choiceMatch[0].length, choiceIdx + choiceMatch[0].length + 45);
    if (/(?:lựa|các\s+lựa|không|tránh|nhầm|sai|thay vì)\s*$/iu.test(beforeChoice.trim())) continue;
    // Skip option-list enumerations like "lựa chọn A. 51, B. 11, C. 61" or "chọn A, B hoặc C"
    if (/^\s*(?:[.:)]\s*-?\d+(?:[.,]\d+)?\s*(?:[;,/|]|\s+)+\s*B\b|(?:,|hoặc|hay|\/)\s*[B-D]\b)/iu.test(afterChoice)) continue;

    const chosenLetter = choiceMatch[1]!.toUpperCase();
    // Inspect local clause around the choice for a computed/stated answer
    const clauseStart = Math.max(0, Math.max(cleaned.lastIndexOf(".", choiceIdx), cleaned.lastIndexOf(";", choiceIdx), cleaned.lastIndexOf("\n", choiceIdx)) + 1);
    const nextStopCandidates = [
      cleaned.indexOf(".", choiceIdx + choiceMatch[0].length),
      cleaned.indexOf(";", choiceIdx + choiceMatch[0].length),
      cleaned.indexOf("\n", choiceIdx + choiceMatch[0].length),
    ].filter((pos) => pos >= 0);
    const clauseEnd = nextStopCandidates.length
      ? Math.min(...nextStopCandidates) + 1
      : Math.min(cleaned.length, choiceIdx + 140);
    const clause = cleaned.slice(clauseStart, clauseEnd);

    const candidateValues: number[] = [];
    for (const eqMatch of clause.matchAll(/=\s*(-?\d+(?:[.,]\d+)?)/g)) {
      const n = Number(eqMatch[1]!.replace(",", "."));
      if (Number.isFinite(n)) candidateValues.push(n);
    }
    if (!candidateValues.length) {
      for (const statedMatch of clause.matchAll(/(?:số bị trừ|số trừ|số hạng|kết quả|đáp số)\s*(?:là|bằng)\s*(-?\d+(?:[.,]\d+)?)/giu)) {
        const n = Number(statedMatch[1]!.replace(",", "."));
        if (Number.isFinite(n)) candidateValues.push(n);
      }
    }
    if (!candidateValues.length) continue;

    const finalResult = candidateValues[candidateValues.length - 1]!;
    const clauseLabelMatch = clause.match(/(?:câu|bài|ý|phần)?\s*(\d+[a-d]|[a-d])\s*[.):]/i);
    const clauseLabel = clauseLabelMatch ? clauseLabelMatch[1]!.toLowerCase() : "";

    const priorBlocks = parsedBlocks.filter((b) => b.endIdx <= choiceIdx);
    if (!priorBlocks.length) continue;

    // 1. Prefer a block whose sub-item label matches the clause label (e.g. "1a" or "a")
    let targetBlock = clauseLabel
      ? [...priorBlocks].reverse().find((b) => b.label && (b.label === clauseLabel || b.label.endsWith(clauseLabel) || clauseLabel.endsWith(b.label)))
      : undefined;
    // 2. Otherwise if exactly one prior block contains finalResult among its options, use it (handles GV listing 1a & 1b before HS answers both)
    if (!targetBlock) {
      const matchingResultBlocks = priorBlocks.filter((b) =>
        [...b.options.values()].some((val) => Math.abs(val - finalResult) <= 1e-9),
      );
      if (matchingResultBlocks.length === 1) {
        targetBlock = matchingResultBlocks[0];
      }
    }
    // 3. Fallback to nearest preceding block
    if (!targetBlock) {
      targetBlock = priorBlocks[priorBlocks.length - 1]!;
    }

    const chosenValue = targetBlock.options.get(chosenLetter);
    if (chosenValue === undefined) continue;
    if (Math.abs(finalResult - chosenValue) > 1e-9) {
      const expectedEntry = [...targetBlock.options.entries()].find(([, val]) => Math.abs(val - finalResult) <= 1e-9);
      if (expectedEntry) {
        return {
          chosenLetter,
          chosenValue,
          computedValue: finalResult,
          expectedLetter: expectedEntry[0],
        };
      }
    }
  }
  return null;
}

function normalizeUnicodeSquareRoot(value: string) {
  return value
    .replace(/√\s*\(([^()]+)\)/g, String.raw`\sqrt{$1}`)
    .replace(/√\s*([A-Za-z0-9]+(?:[.,][0-9]+)?)/g, String.raw`\sqrt{$1}`);
}

export function normalizeLatexExpression(expression: string) {
  return normalizeUnicodeSquareRoot(repairOverEscapedLatexCommands(expression))
    .replace(/\\mathrm\s*\{([^}]*[^\x00-\x7F][^}]*)\}/g, String.raw`\text{$1}`)
    .replace(/(\d)\{,\}(\d{3}\b)/g, String.raw`$1\,$2`)
    .replace(/[−–—]/g, "-")
    .replace(/×/g, String.raw`\times `)
    .replace(/÷/g, String.raw`\div `)
    .replace(/≤/g, String.raw`\leq `)
    .replace(/≥/g, String.raw`\geq `)
    .replace(/≠/g, String.raw`\neq `)
    .replace(/±/g, String.raw`\pm `)
    .replace(/°/g, String.raw`^\circ`)
    .replace(/[ \t]+/g, " ")
    .trim();
}

export function parseMathContent(source: string): MathContentSegment[] {
  const value = repairOverEscapedMathSource(String(source || ""));
  if (!value) return [{ type: "text", value: "" }];
  const segments: MathContentSegment[] = [];
  let cursor = 0;

  while (cursor < value.length) {
    const inlineStart = value.indexOf(String.raw`\(`, cursor);
    const displayStart = value.indexOf(String.raw`\[`, cursor);
    const starts = [
      inlineStart >= 0 ? { index: inlineStart, type: "inline-math" as const, close: String.raw`\)` } : null,
      displayStart >= 0 ? { index: displayStart, type: "display-math" as const, close: String.raw`\]` } : null,
    ].filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (!starts.length) {
      segments.push({ type: "text", value: value.slice(cursor) });
      break;
    }
    starts.sort((left, right) => left.index - right.index);
    const start = starts[0];
    if (start.index > cursor) segments.push({ type: "text", value: value.slice(cursor, start.index) });
    const contentStart = start.index + 2;
    const closeIndex = value.indexOf(start.close, contentStart);
    if (closeIndex < 0) {
      segments.push({ type: "text", value: value.slice(start.index) });
      break;
    }
    segments.push({ type: start.type, value: value.slice(contentStart, closeIndex) });
    cursor = closeIndex + 2;
  }
  return segments.length ? segments : [{ type: "text", value }];
}

export function hasMathContent(value: string) {
  return parseMathContent(value).some((segment) => segment.type !== "text");
}

function delimiterIssues(value: string) {
  const issues: MathContentIssue[] = [];
  const stack: Array<{ close: string; label: string }> = [];
  for (let index = 0; index < value.length - 1; index += 1) {
    const token = value.slice(index, index + 2);
    if (token === String.raw`\(`) stack.push({ close: String.raw`\)`, label: "\\(...\\)" });
    else if (token === String.raw`\[`) stack.push({ close: String.raw`\]`, label: "\\[...\\]" });
    else if (token === String.raw`\)` || token === String.raw`\]`) {
      const expected = stack.pop();
      if (!expected || expected.close !== token) issues.push({ code: "unclosed-delimiter", message: `Delimiter LaTeX đóng ${token} không khớp.` });
    }
  }
  stack.forEach((item) => issues.push({ code: "unclosed-delimiter", message: `Delimiter LaTeX ${item.label} chưa được đóng.` }));
  return issues;
}

export function validateMathContent(value: string, options: { requireDelimitedFormulas?: boolean } = {}) {
  const source = repairOverEscapedMathSource(String(value || ""));
  const issues: MathContentIssue[] = [];
  if (/(^|[^\\])\$\$?|```(?:latex|tex|math)?/i.test(source)) {
    issues.push({ code: "legacy-delimiter", message: "Không dùng $...$, $$...$$ hoặc code fence; hãy dùng \\(...\\) / \\[...\\]." });
  }
  issues.push(...delimiterIssues(source));

  for (const segment of parseMathContent(source)) {
    if (segment.type === "text") {
      if (rawLatexCommand.test(segment.value)) issues.push({ code: "raw-latex", message: "Có lệnh LaTeX nằm ngoài delimiter \\(...\\) hoặc \\[...\\]." });
      if (options.requireDelimitedFormulas && plainFormulaPattern.test(segment.value)) issues.push({ code: "plain-formula", message: "Có phép tính/công thức còn ở dạng text; hãy bọc bằng delimiter LaTeX chuẩn." });
      continue;
    }
    const expression = normalizeLatexExpression(segment.value);
    if (!expression) {
      issues.push({ code: "empty-expression", message: "Có vùng công thức LaTeX rỗng." });
      continue;
    }
    if (forbiddenLatexCommand.test(expression)) {
      issues.push({ code: "unsafe-command", message: "Công thức chứa lệnh LaTeX không được hỗ trợ hoặc không an toàn.", expression });
      continue;
    }
    try {
      katex.renderToString(expression, {
        displayMode: segment.type === "display-math",
        output: "mathml",
        throwOnError: true,
        strict: (errorCode) => (errorCode === "unicodeTextInMathMode" ? "ignore" : "error"),
        trust: false,
      });
    } catch (error) {
      issues.push({ code: "invalid-latex", message: `Cú pháp LaTeX không hợp lệ: ${error instanceof Error ? error.message : "không thể render"}.`, expression });
    }
  }
  return issues;
}

function autoWrapPlainMathInText(text: string): string {
  const repaired = repairOverEscapedMathSource(text);
  // 1. Convert legacy single-dollar $...$ formulas when contents contain math operators/commands
  const dollarFixed = repaired.replace(
    /(^|[^\\])\$([^$\n]{1,120}?)\$(?!\$)/g,
    (match, prefix: string, inner: string) => {
      if (/(?:\\(?:frac|times|div|sqrt|leq|geq|neq)|\d\s*(?:[+×÷=<>]|[−–—-])\s*\d|[A-Za-z]\s*=\s*[A-Za-z0-9])/u.test(inner)) {
        return `${prefix}\\(${normalizeLatexExpression(inner)}\\)`;
      }
      return match;
    },
  );
  // 1b. Wrap naked \frac{a}{b} (including mixed numbers like 2\frac{1}{3}) or \sqrt{a} left outside delimiters
  const nakedLatexFixed = dollarFixed.replace(
    /(^|[\s:;(\["“])((?:\d+\s*)?\\(?:d|t)?frac\s*\{[^{}\n]{1,40}\}\s*\{[^{}\n]{1,40}\}(?:\s*(?:\\times|\\div|[+×÷=<>]|[−–—-])\s*(?:(?:\d+\s*)?\\(?:d|t)?frac\s*\{[^{}\n]{1,40}\}\s*\{[^{}\n]{1,40}\}|\d+(?:[.,]\d+)?))*|\\sqrt\s*\{[^{}\n]{1,40}\}(?:\s*=\s*\d+(?:[.,]\d+)?)?)/gu,
    (_m, prefix: string, expr: string) => `${prefix}\\(${normalizeLatexExpression(expr)}\\)`,
  );
  // 1c. Format plain ASCII area/volume exponents (e.g. "25 m^2", "120 cm^3") into clean Unicode superscripts
  const unitFixed = nakedLatexFixed
    .replace(/\b(\d+(?:[.,]\d+)?\s*(?:mm|cm|dm|km|m))\^2\b/giu, "$1²")
    .replace(/\b(\d+(?:[.,]\d+)?\s*(?:mm|cm|dm|km|m))\^3\b/giu, "$1³");
  // 2. Wrap plain arithmetic/algebraic formulas in text segments without touching time ranges like "3-5 phút"
  const plainFormulaGlobal = new RegExp(
    String.raw`(^|[\s:;(\["“])((?:[A-Za-z]\s*=\s*)?(?:\(\s*)?${arithmeticNumberChunk}(?:\s*\))?(?:\s*(?:\\times|\\div|[+×÷:<>]|<=|>=|!=|[−–—-])\s*(?:\(\s*)?${arithmeticNumberChunk}(?:\s*\))?)+\s*=\s*(?:\(\s*)?${arithmeticNumberChunk}(?:\s*\))?(?:\s*(?:=|\+|[−–—-]|\\times|\\div|[×÷:])\s*(?:\(\s*)?${arithmeticNumberChunk}(?:\s*\))?)*|(?:[A-Za-z]\s*=\s*)?${arithmeticNumberChunk}\s*(?:[+×÷=<>]|<=|>=|!=)\s*${arithmeticNumberChunk}(?:\s*(?:[+×÷=<>]|<=|>=|!=|[−–—-])\s*${arithmeticNumberChunk})*)`,
    "gu",
  );
  return unitFixed.replace(plainFormulaGlobal, (match, prefix: string, formula: string) => {
    const trimmed = formula.trim();
    if (!trimmed) return match;
    return `${prefix}\\(${normalizeLatexExpression(trimmed)}\\)`;
  });
}

export function normalizeMathContent(value: string) {
  return parseMathContent(repairOverEscapedMathSource(value)).map((segment) => {
    if (segment.type === "text") return autoWrapPlainMathInText(segment.value);
    const delimiters = segment.type === "inline-math" ? [String.raw`\(`, String.raw`\)`] : [String.raw`\[`, String.raw`\]`];
    return `${delimiters[0]}${normalizeLatexExpression(segment.value)}${delimiters[1]}`;
  }).join("");
}

export function normalizeMathContentDeep<T>(value: T): T {
  if (typeof value === "string") return normalizeMathContent(value) as T;
  if (Array.isArray(value)) return value.map((item) => normalizeMathContentDeep(item)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, normalizeMathContentDeep(item)])) as T;
  }
  return value;
}

export function latexToReadableText(expression: string) {
  let value = normalizeLatexExpression(expression);
  let previous = "";
  while (previous !== value) {
    previous = value;
    value = value
      .replace(/\\(?:d|t)?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)")
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)")
      .replace(/\^\s*\{([^{}]*)\}/g, "^($1)")
      .replace(/_\s*\{([^{}]*)\}/g, "_($1)");
  }
  return value
    .replace(/\\times\b/g, "×").replace(/\\div\b/g, "÷").replace(/\\cdot\b/g, "·")
    .replace(/\\leq\b/g, "≤").replace(/\\geq\b/g, "≥").replace(/\\neq\b/g, "≠")
    .replace(/\\pm\b/g, "±").replace(/\\circ\b/g, "°")
    .replace(/\\(?:mathrm|text)\s*\{([^{}]*)\}/g, "$1").replace(/\\[,;:!]/g, " ")
    .replace(/\\(?:left|right)\b/g, "").replace(/\\[A-Za-z]+/g, "").replace(/[{}]/g, "")
    .replace(/\s+/g, " ").trim();
}

export function mathContentToReadableText(value: string) {
  return parseMathContent(value).map((segment) => segment.type === "text" ? segment.value : latexToReadableText(segment.value)).join("");
}
