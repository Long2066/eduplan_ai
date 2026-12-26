import type { ElementaryGrade } from "@/lib/subject-catalog";

export const UNIFIED_BOOK_LABEL = "Bộ sách Thống nhất";
export const TAPHUAN_SOURCE_LABEL = "taphuan.nxbgd.vn";
export const TAPHUAN_COPYRIGHT_LABEL = "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)";

export type TaphuanTextbook = {
  key: string;
  grade: ElementaryGrade;
  subject: string;
  volume?: "Tập một" | "Tập hai";
  title: string;
  readerUrl: string;
  sgvReaderUrl?: string;
  sgvTitle?: string;
  source: typeof TAPHUAN_SOURCE_LABEL;
  copyright: typeof TAPHUAN_COPYRIGHT_LABEL;
};

export const taphuanCatalog: TaphuanTextbook[] = [
  {
    "key": "lop-1-tieng-viet-tap-1",
    "grade": "Lớp 1",
    "subject": "Tiếng Việt",
    "volume": "Tập một",
    "title": "SGK Tiếng Việt 1, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-1-tap-mot.4695822132",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tieng-viet-1-tap-mot.4906431608",
    "sgvTitle": "SGV Tiếng Việt 1, tập một",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-1-tieng-viet-tap-2",
    "grade": "Lớp 1",
    "subject": "Tiếng Việt",
    "volume": "Tập hai",
    "title": "SGK Tiếng Việt 1, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-1-tap-hai.4698214319",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgvtieng-viet-1-tap-hai.4906436719",
    "sgvTitle": "SGV Tiếng Việt 1, tập hai",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-1-toan-tap-1",
    "grade": "Lớp 1",
    "subject": "Toán",
    "volume": "Tập một",
    "title": "SGK Toán 1, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-1-tap-mot.4698216815",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-1.4906251711",
    "sgvTitle": "SGV Toán 1",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-1-toan-tap-2",
    "grade": "Lớp 1",
    "subject": "Toán",
    "volume": "Tập hai",
    "title": "SGK Toán 1, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-1-tap-hai.4712748878",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-1.4906405691",
    "sgvTitle": "SGV Toán 1",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-1-tu-nhien-va-xa-hoi",
    "grade": "Lớp 1",
    "subject": "Tự nhiên và Xã hội",
    "title": "SGK Tự nhiên và Xã hội 1",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tu-nhien-va-xa-hoi-1.4698227889",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tu-nhien-va-xa-hoi-1.4906444861",
    "sgvTitle": "SGV Tự nhiên và Xã hội 1",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-1-dao-duc",
    "grade": "Lớp 1",
    "subject": "Đạo đức",
    "title": "SGK Đạo đức 1",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-dao-duc-1.4698230722",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-dao-duc-1.4906415408",
    "sgvTitle": "SGV Đạo đức 1",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-1-am-nhac",
    "grade": "Lớp 1",
    "subject": "Âm nhạc",
    "title": "SGK Âm nhạc 1",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-am-nhac-1.4698234437",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-am-nhac-1.4906411182",
    "sgvTitle": "SGV Âm nhạc 1",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-1-mi-thuat",
    "grade": "Lớp 1",
    "subject": "Mĩ thuật",
    "title": "SGK Mĩ thuật 1",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-mi-thuat-1.4698235425",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-mi-thuat-1.4906430173",
    "sgvTitle": "SGV Mĩ thuật 1",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-1-hoat-dong-trai-nghiem",
    "grade": "Lớp 1",
    "subject": "Hoạt động trải nghiệm",
    "title": "SGK Hoạt động trải nghiệm 1",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-hoat-dong-trai-nghiem-1.4698574271",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-hoat-dong-trai-nghiem-1.4906423147",
    "sgvTitle": "SGV Hoạt động trải nghiệm 1",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-1-giao-duc-the-chat",
    "grade": "Lớp 1",
    "subject": "Giáo dục thể chất",
    "title": "SGK Giáo dục thể chất 1",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-giao-duc-the-chat-1.4698581785",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-giao-duc-the-chat-1.4906420831",
    "sgvTitle": "SGV Giáo dục thể chất 1",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-tieng-viet-tap-1",
    "grade": "Lớp 2",
    "subject": "Tiếng Việt",
    "volume": "Tập một",
    "title": "SGK Tiếng Việt 2, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-2-tap-mot.4698590737",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tieng-viet-2-tap-mot.4906469624",
    "sgvTitle": "SGV Tiếng Việt 2, tập một",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-tieng-viet-tap-2",
    "grade": "Lớp 2",
    "subject": "Tiếng Việt",
    "volume": "Tập hai",
    "title": "SGK Tiếng Việt 2, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-2-tap-hai.4698600732",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tieng-viet-2-tap-hai.4906473137",
    "sgvTitle": "SGV Tiếng Việt 2, tập hai",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-toan-tap-1",
    "grade": "Lớp 2",
    "subject": "Toán",
    "volume": "Tập một",
    "title": "SGK Toán 2, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-2-tap-mot.4698648594",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-2.4906477769",
    "sgvTitle": "SGV Toán 2",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-toan-tap-2",
    "grade": "Lớp 2",
    "subject": "Toán",
    "volume": "Tập hai",
    "title": "SGK Toán 2, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-2-tap-hai.4713893812",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-2.4906486149",
    "sgvTitle": "SGV Toán 2",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-tu-nhien-va-xa-hoi",
    "grade": "Lớp 2",
    "subject": "Tự nhiên và Xã hội",
    "title": "SGK Tự nhiên và Xã hội 2",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tu-nhien-va-xa-hoi-2.4698656504",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tu-nhien-va-xa-hoi-2.4906488990",
    "sgvTitle": "SGV Tự nhiên và Xã hội 2",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-dao-duc",
    "grade": "Lớp 2",
    "subject": "Đạo đức",
    "title": "SGK Đạo đức 2",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-dao-duc-2.4698659171",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-dao-duc-2.4906453347",
    "sgvTitle": "SGV Đạo đức 2",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-am-nhac",
    "grade": "Lớp 2",
    "subject": "Âm nhạc",
    "title": "SGK Âm nhạc 2",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-am-nhac-2.4698663453",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-am-nhac-2.4906451285",
    "sgvTitle": "SGV Âm nhạc 2",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-mi-thuat",
    "grade": "Lớp 2",
    "subject": "Mĩ thuật",
    "title": "SGK Mĩ thuật 2",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-mi-thuat-2.4698668259",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-mi-thuat-2.4906464296",
    "sgvTitle": "SGV Mĩ thuật 2",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-hoat-dong-trai-nghiem",
    "grade": "Lớp 2",
    "subject": "Hoạt động trải nghiệm",
    "title": "SGK Hoạt động trải nghiệm 2",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-hoat-dong-trai-nghiem-2.4698673621",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-hoat-dong-trai-nghiem-2.4906460332",
    "sgvTitle": "SGV Hoạt động trải nghiệm 2",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-2-giao-duc-the-chat",
    "grade": "Lớp 2",
    "subject": "Giáo dục thể chất",
    "title": "SGK Giáo dục thể chất 2",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-giao-duc-the-chat-2.4698675828",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-giao-duc-the-chat-2.4906456807",
    "sgvTitle": "SGV Giáo dục thể chất 2",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-tieng-viet-tap-1",
    "grade": "Lớp 3",
    "subject": "Tiếng Việt",
    "volume": "Tập một",
    "title": "SGK Tiếng Việt 3, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-3-tap-mot.4698680579",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tieng-viet-3-tap-mot.4913379572",
    "sgvTitle": "SGV Tiếng Việt 3, tập một",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-tieng-viet-tap-2",
    "grade": "Lớp 3",
    "subject": "Tiếng Việt",
    "volume": "Tập hai",
    "title": "SGK Tiếng Việt 3, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-3-tap-hai.4698697436",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tieng-viet-3-tap-hai.4913387432",
    "sgvTitle": "SGV Tiếng Việt 3, tập hai",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-toan-tap-1",
    "grade": "Lớp 3",
    "subject": "Toán",
    "volume": "Tập một",
    "title": "SGK Toán 3, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-3-tap-mot.4698702815",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-3.4913391110",
    "sgvTitle": "SGV Toán 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-toan-tap-2",
    "grade": "Lớp 3",
    "subject": "Toán",
    "volume": "Tập hai",
    "title": "SGK Toán 3, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-3-tap-hai.4714081721",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-3.4913394326",
    "sgvTitle": "SGV Toán 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-tu-nhien-va-xa-hoi",
    "grade": "Lớp 3",
    "subject": "Tự nhiên và Xã hội",
    "title": "SGK Tự nhiên và Xã hội 3",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tu-nhien-va-xa-hoi-3.4698707453",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tu-nhien-va-xa-hoi-3.4913390276",
    "sgvTitle": "SGV Tự nhiên và Xã hội 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-dao-duc",
    "grade": "Lớp 3",
    "subject": "Đạo đức",
    "title": "SGK Đạo đức 3",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-dao-duc-3.4698713497",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-dao-duc-3.4967410606",
    "sgvTitle": "SGV Đạo đức 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-am-nhac",
    "grade": "Lớp 3",
    "subject": "Âm nhạc",
    "title": "SGK Âm nhạc 3",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-am-nhac-3.4698722151",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-am-nhac-3.4913309358",
    "sgvTitle": "SGV Âm nhạc 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-mi-thuat",
    "grade": "Lớp 3",
    "subject": "Mĩ thuật",
    "title": "SGK Mĩ thuật 3",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-mi-thuat-3.4698724767",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-mi-thuat-3.4913360521",
    "sgvTitle": "SGV Mĩ thuật 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-cong-nghe",
    "grade": "Lớp 3",
    "subject": "Công nghệ",
    "title": "SGK Công nghệ 3",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-cong-nghe-3.4698732122",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-cong-nghe-3.4913313866",
    "sgvTitle": "SGV Công nghệ 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-tin-hoc",
    "grade": "Lớp 3",
    "subject": "Tin học",
    "title": "SGK Tin học 3",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tin-hoc-3.4698739161",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tin-hoc-3.4913389523",
    "sgvTitle": "SGV Tin học 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-hoat-dong-trai-nghiem",
    "grade": "Lớp 3",
    "subject": "Hoạt động trải nghiệm",
    "title": "SGK Hoạt động trải nghiệm 3",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-hoat-dong-trai-nghiem-3.4698751308",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-hoat-dong-trai-nghiem-3.4913320170",
    "sgvTitle": "SGV Hoạt động trải nghiệm 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-3-giao-duc-the-chat",
    "grade": "Lớp 3",
    "subject": "Giáo dục thể chất",
    "title": "SGK Giáo dục thể chất 3",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-giao-duc-the-chat-3.4698759404",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-giao-duc-the-chat-3.4913315512",
    "sgvTitle": "SGV Giáo dục thể chất 3",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-tieng-viet-tap-1",
    "grade": "Lớp 4",
    "subject": "Tiếng Việt",
    "volume": "Tập một",
    "title": "SGK Tiếng Việt 4, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-4-tap-mot.4698846675",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tieng-viet-4-tap-mot.4915428237",
    "sgvTitle": "SGV Tiếng Việt 4, tập một",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-tieng-viet-tap-2",
    "grade": "Lớp 4",
    "subject": "Tiếng Việt",
    "volume": "Tập hai",
    "title": "SGK Tiếng Việt 4, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-4-tap-hai.4698852686",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tieng-viet-4-tap-hai.4915429576",
    "sgvTitle": "SGV Tiếng Việt 4, tập hai",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-toan-tap-1",
    "grade": "Lớp 4",
    "subject": "Toán",
    "volume": "Tập một",
    "title": "SGK Toán 4, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-4-tap-mot.4714093295",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-4.4915432412",
    "sgvTitle": "SGV Toán 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-toan-tap-2",
    "grade": "Lớp 4",
    "subject": "Toán",
    "volume": "Tập hai",
    "title": "SGK Toán 4, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-4-tap-hai.4698870230",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-4.4915435263",
    "sgvTitle": "SGV Toán 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-khoa-hoc",
    "grade": "Lớp 4",
    "subject": "Khoa học",
    "title": "SGK Khoa học 4",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-khoa-hoc-4.4698873264",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-khoa-hoc-4.4915415703",
    "sgvTitle": "SGV Khoa học 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-dao-duc",
    "grade": "Lớp 4",
    "subject": "Đạo đức",
    "title": "SGK Đạo đức 4",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-dao-duc-4.4698882156",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-dao-duc-4.4915405134",
    "sgvTitle": "SGV Đạo đức 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-am-nhac",
    "grade": "Lớp 4",
    "subject": "Âm nhạc",
    "title": "SGK Âm nhạc 4",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-am-nhac-4.4698889466",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-am-nhac-4.4915399165",
    "sgvTitle": "SGV Âm nhạc 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-mi-thuat",
    "grade": "Lớp 4",
    "subject": "Mĩ thuật",
    "title": "SGK Mĩ thuật 4",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-mi-thuat-4.4698896486",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-mi-thuat-4.4915418804",
    "sgvTitle": "SGV Mĩ thuật 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-cong-nghe",
    "grade": "Lớp 4",
    "subject": "Công nghệ",
    "title": "SGK Công nghệ 4",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-cong-nghe-4.4698906593",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-cong-nghe-4.4915403363",
    "sgvTitle": "SGV Công nghệ 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-lich-su-va-dia-li",
    "grade": "Lớp 4",
    "subject": "Lịch sử và Địa lí",
    "title": "SGK Lịch sử và Địa lí 4",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-lich-su-va-dia-li-4.4756030172",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-lich-su-va-dia-li-4.4932818586",
    "sgvTitle": "SGV Lịch sử và Địa lí 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-tin-hoc",
    "grade": "Lớp 4",
    "subject": "Tin học",
    "title": "SGK Tin học 4",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tin-hoc-4.4698914396",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tin-hoc-4.4915430514",
    "sgvTitle": "SGV Tin học 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-4-hoat-dong-trai-nghiem",
    "grade": "Lớp 4",
    "subject": "Hoạt động trải nghiệm",
    "title": "SGK Hoạt động trải nghiệm 4",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-hoat-dong-trai-nghiem-4.4698921153",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-hoat-dong-trai-nghiem-4.4915414617",
    "sgvTitle": "SGV Hoạt động trải nghiệm 4",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-tieng-viet-tap-1",
    "grade": "Lớp 5",
    "subject": "Tiếng Việt",
    "volume": "Tập một",
    "title": "SGK Tiếng Việt 5, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-5-tap-mot.4699740998",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tieng-viet-5-tap-1.4915606794",
    "sgvTitle": "SGV Tiếng Việt 5, tập 1",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-tieng-viet-tap-2",
    "grade": "Lớp 5",
    "subject": "Tiếng Việt",
    "volume": "Tập hai",
    "title": "SGK Tiếng Việt 5, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tieng-viet-5-tap-hai.4699750731",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tieng-viet-5-tap-hai.4915613577",
    "sgvTitle": "SGV Tiếng Việt 5, tập hai",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-toan-tap-1",
    "grade": "Lớp 5",
    "subject": "Toán",
    "volume": "Tập một",
    "title": "SGK Toán 5, tập một",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-5-tap-mot.4699756373",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-5.4915621383",
    "sgvTitle": "SGV Toán 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-toan-tap-2",
    "grade": "Lớp 5",
    "subject": "Toán",
    "volume": "Tập hai",
    "title": "SGK Toán 5, tập hai",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-toan-5-tap-hai.4714103431",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-toan-5.4915629681",
    "sgvTitle": "SGV Toán 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-khoa-hoc",
    "grade": "Lớp 5",
    "subject": "Khoa học",
    "title": "SGK Khoa học 5",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-khoa-hoc-5.4699767702",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-khoa-hoc-5.4915593158",
    "sgvTitle": "SGV Khoa học 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-dao-duc",
    "grade": "Lớp 5",
    "subject": "Đạo đức",
    "title": "SGK Đạo đức 5",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-dao-duc-5.4699777693",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-dao-duc-5.4915587476",
    "sgvTitle": "SGV Đạo đức 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-am-nhac",
    "grade": "Lớp 5",
    "subject": "Âm nhạc",
    "title": "SGK Âm nhạc 5",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-am-nhac-5.4699781141",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-am-nhac-5.4915564449",
    "sgvTitle": "SGV Âm nhạc 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-mi-thuat",
    "grade": "Lớp 5",
    "subject": "Mĩ thuật",
    "title": "SGK Mĩ thuật 5",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-mi-thuat-5.4699804883",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-mi-thuat-5.4915597929",
    "sgvTitle": "SGV Mĩ thuật 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-cong-nghe",
    "grade": "Lớp 5",
    "subject": "Công nghệ",
    "title": "SGK Công nghệ 5",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-cong-nghe-5.4699808744",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-cong-nghe-5.4915586682",
    "sgvTitle": "SGV Công nghệ 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-lich-su-va-dia-li",
    "grade": "Lớp 5",
    "subject": "Lịch sử và Địa lí",
    "title": "SGK Lịch sử và Địa lí 5",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-lich-su-va-dia-li-5.4843863100",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-lich-su-va-dia-li-5.4931425219",
    "sgvTitle": "SGV Lịch sử và Địa lí 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-tin-hoc",
    "grade": "Lớp 5",
    "subject": "Tin học",
    "title": "SGK Tin học 5",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-tin-hoc-5.4699814459",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-tin-hoc-5.4915618483",
    "sgvTitle": "SGV Tin học 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  },
  {
    "key": "lop-5-hoat-dong-trai-nghiem",
    "grade": "Lớp 5",
    "subject": "Hoạt động trải nghiệm",
    "title": "SGK Hoạt động trải nghiệm 5",
    "readerUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgk-hoat-dong-trai-nghiem-5.4699823204",
    "sgvReaderUrl": "https://taphuan.nxbgd.vn/tap-huan/doc-sach/sgv-hoat-dong-trai-nghiem-5.4915591780",
    "sgvTitle": "SGV Hoạt động trải nghiệm 5",
    "source": "taphuan.nxbgd.vn",
    "copyright": "Nhà xuất bản Giáo dục Việt Nam (NXBGDVN)"
  }
];

export function getTaphuanBooksByGradeSubject(
  grade: string,
  subject: string,
): TaphuanTextbook[] {
  if (!grade || !subject) return [];
  return taphuanCatalog.filter((item) => item.grade === grade && item.subject === subject);
}

export function findTaphuanBook(
  grade: string,
  subject: string,
  volume?: string,
): TaphuanTextbook | null {
  if (!grade || !subject) return null;
  const matches = getTaphuanBooksByGradeSubject(grade, subject);
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];

  if (volume && volume !== "auto" && volume !== "Auto") {
    const volMatch = matches.find((item) => item.volume === volume);
    if (volMatch) return volMatch;
  }
  return matches[0];
}

export function getTaphuanBookByKey(key: string): TaphuanTextbook | null {
  return taphuanCatalog.find((item) => item.key === key) || null;
}
