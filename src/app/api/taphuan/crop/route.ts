import { NextResponse } from "next/server";
import { getTaphuanBookByKey } from "@/lib/taphuan-catalog";
import { fetchTaphuanPageBuffer, fetchTaphuanReaderPages } from "@/lib/taphuan-reader";
import { cropImageWithPadding, type NormalizedBoundingBox } from "@/lib/generation/sgk-crop";

export const runtime = "nodejs";
export const maxDuration = 30;

function parseNormalizedBox(raw: string | null): NormalizedBoundingBox | null {
  if (!raw) return null;
  const parts = raw.split(",").map((part) => Number(part.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [ymin, xmin, ymax, xmax] = parts as [number, number, number, number];
  if (ymin < 0 || xmin < 0 || ymax > 1000 || xmax > 1000 || ymax <= ymin || xmax <= xmin) {
    return null;
  }
  return { ymin, xmin, ymax, xmax };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const bookKey = searchParams.get("bookKey");
  const pageParam = searchParams.get("page");
  const box = parseNormalizedBox(searchParams.get("box"));

  if (!bookKey || !pageParam || !box) {
    return NextResponse.json(
      { error: "Thiếu hoặc sai tham số bookKey, page hoặc box" },
      { status: 400 },
    );
  }

  const page = Number.parseInt(pageParam, 10);
  if (Number.isNaN(page) || page <= 0) {
    return NextResponse.json({ error: "Số trang không hợp lệ" }, { status: 400 });
  }

  const book = getTaphuanBookByKey(bookKey);
  if (!book || !book.readerUrl) {
    return NextResponse.json({ error: "Không tìm thấy sách trong danh mục chuẩn" }, { status: 404 });
  }

  const rawPad = Number(searchParams.get("pad") ?? "0.06");
  const paddingPercent = Number.isFinite(rawPad) ? Math.min(0.25, Math.max(0, rawPad)) : 0.06;

  const rawMaxWidth = Number(searchParams.get("mw") ?? "1600");
  const maxWidth = Number.isFinite(rawMaxWidth) ? Math.min(2000, Math.max(320, Math.round(rawMaxWidth))) : 1600;

  const rawQuality = Number(searchParams.get("q") ?? "92");
  const quality = Number.isFinite(rawQuality) ? Math.min(95, Math.max(70, Math.round(rawQuality))) : 92;

  try {
    const pages = await fetchTaphuanReaderPages(book.readerUrl);
    if (page > pages.length) {
      return NextResponse.json(
        { error: `Số trang vượt quá tổng số trang của sách (1 - ${pages.length})` },
        { status: 400 },
      );
    }

    const pageUrl = pages[page - 1]!;
    const { buffer } = await fetchTaphuanPageBuffer(pageUrl);
    const cropped = await cropImageWithPadding(buffer, box, {
      paddingPercent,
      maxWidth,
      quality,
    });

    if (!cropped) {
      return NextResponse.json({ error: "Không thể cắt vùng ảnh SGK yêu cầu" }, { status: 422 });
    }

    return new NextResponse(new Uint8Array(cropped.buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lỗi cắt ảnh SGK từ taphuan.nxbgd.vn";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
