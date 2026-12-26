import Image from "next/image";
import { memo } from "react";

const FEATURES = [
  "Công văn 2345/BGDĐT-GDTH",
  "Chương trình GDPT 2018",
  "Xuất Word (.docx)",
] as const;

const DRUM_CENTER = 250;

function polarPoint(radius: number, angle: number) {
  const radians = ((angle - 90) * Math.PI) / 180;

  return {
    x: (DRUM_CENTER + radius * Math.cos(radians)).toFixed(3),
    y: (DRUM_CENTER + radius * Math.sin(radians)).toFixed(3),
  };
}

function createStarPoints(
  rays: number,
  outerRadius: number,
  innerRadius: number,
) {
  return Array.from({ length: rays * 2 }, (_, index) => {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const point = polarPoint(radius, (index * 180) / rays);

    return `${point.x},${point.y}`;
  }).join(" ");
}

function createZigzagPath(
  count: number,
  innerRadius: number,
  outerRadius: number,
) {
  return (
    Array.from({ length: count * 2 }, (_, index) => {
      const radius = index % 2 === 0 ? innerRadius : outerRadius;
      const point = polarPoint(radius, (index * 180) / count);

      return `${index === 0 ? "M" : "L"}${point.x} ${point.y}`;
    }).join(" ") + " Z"
  );
}

interface DotRingProps {
  radius: number;
  count: number;
  dotRadius: number;
}

function DotRing({ radius, count, dotRadius }: DotRingProps) {
  return (
    <g fill="currentColor" stroke="none">
      {Array.from({ length: count }, (_, index) => {
        const point = polarPoint(radius, (index * 360) / count);

        return (
          <circle
            key={index}
            cx={point.x}
            cy={point.y}
            r={dotRadius}
          />
        );
      })}
    </g>
  );
}

interface TangentRingProps {
  radius: number;
  count: number;
}

function TangentRing({ radius, count }: TangentRingProps) {
  const circleRadius = radius * Math.sin(Math.PI / count);

  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.15">
      {Array.from({ length: count }, (_, index) => {
        const point = polarPoint(radius, (index * 360) / count);

        return (
          <g key={index}>
            <circle
              cx={point.x}
              cy={point.y}
              r={circleRadius.toFixed(3)}
            />
            <circle
              cx={point.x}
              cy={point.y}
              r={(circleRadius * 0.53).toFixed(3)}
              strokeWidth="0.9"
            />
            <circle
              cx={point.x}
              cy={point.y}
              r="1.25"
              fill="currentColor"
              stroke="none"
            />
          </g>
        );
      })}
    </g>
  );
}

interface ConcentricRingsProps {
  radii: readonly number[];
  strokeWidth?: number;
}

function ConcentricRings({
  radii,
  strokeWidth = 1.2,
}: ConcentricRingsProps) {
  return (
    <g fill="none" stroke="currentColor" strokeWidth={strokeWidth}>
      {radii.map((radius) => (
        <circle
          key={radius}
          cx={DRUM_CENTER}
          cy={DRUM_CENTER}
          r={radius}
        />
      ))}
    </g>
  );
}

function DongSonBirdRing() {
  return (
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {Array.from({ length: 14 }, (_, index) => (
        <g
          key={index}
          transform={`rotate(${(index * 360) / 14} 250 250)`}
        >
          {/* Chim Lạc cách điệu */}
          <path
            d="M 217 81 L 235 76 L 245 68 L 256 66 L 266 70 L 273 65 L 282 64 L 274 68 L 268 76 L 254 81 L 240 82 Z"
            fill="currentColor"
            fillOpacity="0.16"
          />
          <path d="M235 76 L225 58 L248 69" />
          <path d="M239 74 L232 63 L247 69" />
          <path d="M244 72 L239 66" />
          <path d="M217 81 L230 84 L242 81" />
          <path d="M223 79 L234 80 L245 76" />
          <path d="M249 82 L245 89 L239 91" />
          <path d="M257 80 L254 87 L248 90" />
          <path d="M252 72 Q258 75 264 72" />
          <circle cx="272" cy="68" r="1" fill="currentColor" stroke="none" />
        </g>
      ))}
    </g>
  );
}

export const DongSonDrumWatermark = memo(function DongSonDrumWatermark() {
  return (
    <div
      aria-hidden="true"
      className="studio-drum-watermark pointer-events-none absolute left-1/2 top-1/2 z-10 aspect-square w-[280px] -translate-x-1/2 -translate-y-1/2 select-none opacity-[0.12] sm:w-[340px] lg:w-[390px] xl:w-[420px]"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 500 500"
        fill="none"
        focusable="false"
        className="studio-drum-spin text-[#2563eb]"
        shapeRendering="geometricPrecision"
      >
        {/* Mặt trời 14 cánh */}
        <polygon
          points={createStarPoints(14, 77, 32)}
          fill="currentColor"
          fillOpacity="0.55"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        <polygon
          points={createStarPoints(14, 64, 27)}
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Đường khắc trong từng tia mặt trời */}
        <g stroke="currentColor" strokeWidth="0.9" strokeLinecap="round">
          {Array.from({ length: 14 }, (_, index) => (
            <g key={index} transform={`rotate(${(index * 360) / 14} 250 250)`}>
              <path d="M250 181 L250 222" />
              <path d="M246 211 L250 191 L254 211" />
            </g>
          ))}
        </g>

        {/* Hoa văn giữa các tia mặt trời */}
        <g fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round">
          {Array.from({ length: 14 }, (_, index) => (
            <g
              key={index}
              transform={`rotate(${((index + 0.5) * 360) / 14} 250 250)`}
            >
              <path d="M239 179 L250 208 L261 179 Z" />
              <path d="M243 182 L250 200 L257 182 Z" />
              <path d="M246 185 L250 194 L254 185 Z" />
            </g>
          ))}
        </g>

        {/* Tâm trống */}
        <circle cx="250" cy="250" r="21" fill="currentColor" fillOpacity="0.23" />
        <ConcentricRings radii={[8, 13, 19, 23]} />
        <DotRing radius={16} count={28} dotRadius={0.9} />

        {/* Vành hoa văn thứ nhất */}
        <ConcentricRings radii={[79, 82, 91, 94]} />
        <DotRing radius={86.5} count={84} dotRadius={1.45} />

        {/* Hai vành răng cưa */}
        <g stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round">
          <path d={createZigzagPath(56, 96, 106)} />
          <path d={createZigzagPath(56, 99, 109)} />
        </g>

        <ConcentricRings radii={[111, 114]} />

        {/* Vòng tròn đồng tâm tiếp tuyến */}
        <g className="text-[#3b82f6]">
          <TangentRing radius={125} count={42} />
        </g>

        <ConcentricRings radii={[136, 139, 147, 150]} />
        <DotRing radius={143} count={112} dotRadius={1.35} />

        {/* Vành chim Lạc */}
        <DongSonBirdRing />

        <ConcentricRings radii={[195, 198, 206, 209]} />
        <DotRing radius={202} count={140} dotRadius={1.5} />

        {/* Vành hoa văn ngoài cùng */}
        <g stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
          <path d={createZigzagPath(112, 211, 222)} />
          <path d={createZigzagPath(112, 214, 225)} />
        </g>

        <ConcentricRings radii={[227, 230, 242, 246]} />
        <DotRing radius={236} count={168} dotRadius={1.65} />
      </svg>
    </div>
  );
});

function VerifiedIcon() {
  return (
    <svg
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="none"
      focusable="false"
      className="h-3.5 w-3.5 shrink-0 text-[#16A36A] sm:h-[15px] sm:w-[15px]"
    >
      <circle cx="10" cy="10" r="9" fill="currentColor" fillOpacity="0.12" />
      <circle
        cx="10"
        cy="10"
        r="8.25"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="1.25"
      />
      <path
        d="M5.8 10.1L8.6 12.9L14.2 7.2"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StudioHeroBanner() {
  return (
    <section
      aria-label="Soạn kế hoạch bài dạy"
      className="relative isolate h-[112px] w-full shrink-0 overflow-hidden bg-[#F4F7FB] sm:h-[132px]"
    >
      {/* Nền ánh sáng trung tâm mềm */}
      <div
        aria-hidden="true"
        className="studio-hero-glow pointer-events-none absolute inset-0 z-0"
      />

      {/* Lớp 1 — Cánh trái: Sách mở, hoa trắng, máy bay giấy (giữ nguyên tỷ lệ 510:181 không cắt mất hình) */}
      <div
        aria-hidden="true"
        className="studio-hero-wing studio-hero-wing-left pointer-events-none absolute inset-y-0 left-0 z-[1] hidden aspect-[510/181] h-full max-w-[33%] select-none md:block"
      >
        <Image
          src="/images/studio-banner-left.webp"
          alt=""
          fill
          priority
          draggable={false}
          sizes="(min-width: 1280px) 380px, (min-width: 768px) 300px, 0px"
          className="object-contain object-left"
        />
      </div>

      {/* Lớp 2 — Cánh phải: Cô giáo áo dài, học sinh khăn quàng đỏ, trường học & hoa phượng */}
      <div
        aria-hidden="true"
        className="studio-hero-wing studio-hero-wing-right pointer-events-none absolute inset-y-0 right-0 z-[1] hidden aspect-[510/181] h-full max-w-[33%] select-none md:block"
      >
        <Image
          src="/images/studio-banner-right.webp"
          alt=""
          fill
          priority
          draggable={false}
          sizes="(min-width: 1280px) 380px, (min-width: 768px) 300px, 0px"
          className="object-contain object-right"
        />
      </div>

      {/* Lớp 3 — Trống đồng Đông Sơn xoay chậm liên tục 60s/vòng */}
      <DongSonDrumWatermark />

      {/* Lớp 4 — Khối chữ trung tâm chuẩn sắc nét */}
      <div className="relative z-20 mx-auto flex h-full w-full max-w-[760px] flex-col items-center justify-center gap-1 px-3 text-center sm:gap-1.5 sm:px-4">
        <h1 className="m-0 whitespace-nowrap text-[clamp(19px,5.2vw,26px)] font-extrabold leading-[1.12] tracking-[-0.03em] text-[#0B224C] antialiased sm:text-[28px] lg:text-[32px] xl:text-[34px]">
          SOẠN KẾ HOẠCH{" "}
          <span className="text-[#1D56E8]">BÀI DẠY</span>
        </h1>

        <p className="m-0 max-w-[380px] text-balance text-[11px] font-medium leading-[1.4] text-[#475B78] sm:max-w-none sm:text-[13px] lg:text-[14px]">
          Trợ lý AI đồng hành cùng giáo viên tiểu học từ khâu chọn bài đến khi xuất giáo án.
        </p>

        <ul
          aria-label="Tiêu chuẩn và tính năng"
          className="m-0 flex w-full list-none flex-wrap items-center justify-center gap-y-0.5 p-0 text-[10.5px] font-semibold leading-[1.3] text-[#344B6B] sm:flex-nowrap sm:text-[12px] lg:text-[13px]"
        >
          {FEATURES.map((feature, index) => (
            <li
              key={feature}
              className="flex min-w-0 items-center justify-center"
            >
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  className="mx-1.5 h-3 w-px shrink-0 bg-[#B9C9E0] sm:mx-3 sm:h-[14px] lg:mx-4"
                />
              ) : null}

              <span className="flex min-w-0 items-center justify-center gap-1 sm:gap-1.5">
                <VerifiedIcon />
                <span className="whitespace-nowrap">{feature}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default StudioHeroBanner;
