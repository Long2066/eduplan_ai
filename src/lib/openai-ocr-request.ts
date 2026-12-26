import "server-only";

export const OCR_PROMPT = `Hãy OCR chuẩn các ảnh SGK tiếng Việt theo đúng thứ tự ảnh. Trích xuất nguyên văn, đầy đủ toàn bộ văn bản nhìn thấy trong ảnh (kể cả tiêu đề, mục nhỏ a/b/c, bảng biểu, khung ghi nhớ, câu hỏi, chú thích từ ngữ, số trang), tuyệt đối không suy đoán hoặc thêm nội dung ngoài ảnh.

QUY TẮC BẮT BUỘC CHO TÊN BÀI:
- Bảo toàn chính xác dòng "Bài"/số bài/tên bài và dấu tiếng Việt như trên ảnh.
- Nếu "Bài", số bài và tên bài nằm ở các dòng riêng thì giữ từng dòng riêng; không ghép với câu hỏi hoặc nhiệm vụ phía dưới.
- Phân biệt heading tên bài ở đầu trang với các mục "Bài 1", "Bài 2" trong phần bài tập; không nâng dòng bài tập thành tên bài.
- Không tự tạo số bài hoặc tên bài khi ảnh không đọc được.

QUY TẮC BẮT BUỘC CHO TRANH MINH HỌA, HÌNH ĐÁNH SỐ, BẢNG BIỂU VÀ PHƯƠNG TIỆN TRỰC QUAN:
- Với MỌI tranh minh họa, hình đánh số (Hình 1, Hình 2...), sơ đồ hoặc dấu hiệu phương tiện trực quan phục vụ bài tập/câu hỏi trong ảnh (ví dụ: các tình huống/đồ vật trong hình TN&XH, cảnh người và con vật trong tranh Tiếng Việt, tin nhắn viết tay trên giấy nhớ hay tin nhắn trên màn hình điện thoại, hình vẽ/sơ đồ Toán), BẮT BUỘC ghi ngay bên dưới mục tương ứng một dòng mô tả ngắn gọn, khách quan theo định dạng:
  [Mô tả Hình X / Tranh ...]: <mô tả đúng sự vật, nhân vật, đồ vật, hành động, lời thoại hoặc phương tiện nhìn thấy rõ trong hình; không suy diễn ngoài hình>.
- Với bảng số liệu hoặc bảng điền khuyết (như bảng Toán có cột Mẫu và các cột dấu ?), trình bày rõ từng hàng, từng cột; ghi rõ cột nào đã có số mẫu sẵn và cột nào chứa dấu ? hoặc ô trống (...) cần điền.
- Giữ chính xác kí hiệu trắc nghiệm (A, B, C, D), dấu ?, phép tính, chữ viết hoa/thường và dấu thanh tiếng Việt.

Giữ xuống dòng hợp lý, nhận diện yêu cầu cần đạt/nội dung/câu hỏi nếu có. Ngăn cách mỗi ảnh bằng dòng --- HẾT ẢNH ---. Không giải thích.`;

export function usesOcrResponsesApi(model: string, provider: "openai" | "gateway" = "openai") {
  return provider === "openai" && /^gpt-5/i.test(model);
}

export function buildOpenAiOcrRequest(options: {
  model: string;
  provider?: "openai" | "gateway";
  imageDataUrls: string[];
  reasoningEffort: string;
  maxOutputTokens: number;
}) {
  const { model, provider = "openai", imageDataUrls, reasoningEffort, maxOutputTokens } = options;
  const useResponsesApi = usesOcrResponsesApi(model, provider);

  if (useResponsesApi) {
    return {
      useResponsesApi,
      body: {
        model,
        input: [{
          role: "user",
          content: [
            { type: "input_text", text: OCR_PROMPT },
            ...imageDataUrls.map((imageUrl) => ({ type: "input_image", image_url: imageUrl, detail: "high" })),
          ],
        }],
        reasoning: { effort: reasoningEffort },
        max_output_tokens: maxOutputTokens,
      },
    };
  }

  const normalizedEffort = reasoningEffort === "minimal" ? "none" : (reasoningEffort || "none");

  return {
    useResponsesApi,
    body: {
      model,
      ...(provider === "gateway" ? { stream: true, reasoning_effort: normalizedEffort } : {}),
      messages: [{
        role: "user",
        content: [
          { type: "text", text: OCR_PROMPT },
          ...imageDataUrls.map((imageUrl) => ({ type: "image_url", image_url: { url: imageUrl, detail: "high" } })),
        ],
      }],
      max_tokens: maxOutputTokens,
    },
  };
}
