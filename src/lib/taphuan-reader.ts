import https from "node:https";

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

const ALLOWED_TAPHUAN_HOST = "taphuan.nxbgd.vn";
const READER_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

type CacheEntry = {
  pages: string[];
  cachedAt: number;
};

const readerCache = new Map<string, CacheEntry>();

export function extractDownloadBookPagesUrls(html: string): string[] {
  const marker = "download_book_pages_urls";
  const markerIndex = html.indexOf(marker);
  if (markerIndex === -1) {
    return [];
  }

  const startBracket = html.indexOf("[", markerIndex);
  if (startBracket === -1) {
    return [];
  }

  const endBracket = html.indexOf("]", startBracket);
  if (endBracket === -1) {
    return [];
  }

  const jsonSlice = html.slice(startBracket, endBracket + 1);
  try {
    const rawUrls = JSON.parse(jsonSlice) as unknown;
    if (!Array.isArray(rawUrls)) return [];

    return rawUrls.filter((url): url is string => {
      if (typeof url !== "string") return false;
      try {
        const parsed = new URL(url);
        return (
          parsed.hostname === ALLOWED_TAPHUAN_HOST &&
          parsed.pathname.startsWith("/storage/upload/taphuan/")
        );
      } catch {
        return false;
      }
    });
  } catch {
    return [];
  }
}

function requestHttpsGetOnce(
  targetUrl: string,
  signal?: AbortSignal,
): Promise<{ statusCode: number; data: Buffer; contentType: string }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      return reject(signal.reason instanceof Error ? signal.reason : new Error("Đã hủy kết nối tới taphuan.nxbgd.vn."));
    }
    const parsed = new URL(targetUrl);
    if (parsed.hostname !== ALLOWED_TAPHUAN_HOST) {
      return reject(new Error("Chỉ cho phép truy cập tài nguyên từ taphuan.nxbgd.vn"));
    }

    let settled = false;
    const req = https.get(targetUrl, { agent: httpsAgent, timeout: 25000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        const buffer = Buffer.concat(chunks);
        resolve({
          statusCode: res.statusCode || 200,
          data: buffer,
          contentType: res.headers["content-type"] || "application/octet-stream",
        });
      });
    });

    const onAbort = () => {
      if (settled) return;
      settled = true;
      req.destroy();
      reject(signal?.reason instanceof Error ? signal.reason : new Error("Đã hủy kết nối tới taphuan.nxbgd.vn."));
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    req.on("timeout", () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      req.destroy();
      reject(new Error("Kết nối tới taphuan.nxbgd.vn bị quá thời gian (timeout)."));
    });

    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      reject(err);
    });
  });
}

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) return new Promise((r) => setTimeout(r, ms));
  if (signal.aborted) {
    return Promise.reject(signal.reason instanceof Error ? signal.reason : new Error("Đã hủy kết nối tới taphuan.nxbgd.vn."));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason instanceof Error ? signal.reason : new Error("Đã hủy kết nối tới taphuan.nxbgd.vn."));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export async function requestHttpsGet(
  targetUrl: string,
  signal?: AbortSignal,
): Promise<{ statusCode: number; data: Buffer; contentType: string }> {
  const maxAttempts = 3;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    signal?.throwIfAborted();
    try {
      const result = await requestHttpsGetOnce(targetUrl, signal);
      if (result.statusCode >= 500 && attempt < maxAttempts) {
        await waitWithSignal(800 * attempt, signal);
        continue;
      }
      return result;
    } catch (err) {
      lastError = err;
      if (signal?.aborted) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("Chỉ cho phép truy cập")) throw err;
      if (attempt < maxAttempts) {
        await waitWithSignal(800 * attempt, signal);
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Không thể kết nối tới taphuan.nxbgd.vn");
}

export async function fetchTaphuanReaderPages(readerUrl: string, signal?: AbortSignal): Promise<string[]> {
  const cached = readerCache.get(readerUrl);
  if (cached && Date.now() - cached.cachedAt < READER_CACHE_TTL_MS) {
    return cached.pages;
  }

  const res = await requestHttpsGet(readerUrl, signal);
  if (res.statusCode !== 200) {
    throw new Error(`taphuan.nxbgd.vn trả về mã lỗi HTTP ${res.statusCode}`);
  }

  const html = res.data.toString("utf8");
  const pages = extractDownloadBookPagesUrls(html);
  if (pages.length === 0) {
    throw new Error("Không tìm thấy danh sách trang SGK trong reader của taphuan.nxbgd.vn");
  }

  readerCache.set(readerUrl, { pages, cachedAt: Date.now() });
  return pages;
}

export async function fetchTaphuanPageBuffer(
  pageUrl: string,
  signal?: AbortSignal,
): Promise<{ buffer: Buffer; contentType: string }> {
  const res = await requestHttpsGet(pageUrl, signal);
  if (res.statusCode !== 200) {
    throw new Error(`Không thể tải ảnh trang SGK: HTTP ${res.statusCode}`);
  }
  return {
    buffer: res.data,
    contentType: res.contentType,
  };
}

export function clearReaderCacheForTest() {
  readerCache.clear();
}
