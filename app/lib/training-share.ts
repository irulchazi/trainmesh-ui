import interFontUrl from "../assets/InterVariable.woff2?url";

export interface ShareMetric {
  label: string;
  value: string;
  unit?: string;
  detail: string;
}

export interface TrainingShareSummary {
  range: { start: string; end: string };
  rangeLabel: string;
  sportLabel: string;
  demo: boolean;
  metrics: readonly [ShareMetric, ShareMetric, ShareMetric, ShareMetric];
}

export const shareStyles = [
  { id: "midnight", label: "Midnight", description: "Navy metric grid" },
  { id: "daylight", label: "Daylight", description: "Bright scoreboard" },
  { id: "track", label: "Track", description: "Cobalt with a distance highlight" },
] as const;

export const shareFormats = [
  { id: "feed", label: "Feed", ratio: "4:5", height: 1350 },
  { id: "story", label: "Story", ratio: "9:16", height: 1920 },
] as const;

export type ShareStyle = typeof shareStyles[number]["id"];
export type ShareFormat = typeof shareFormats[number];

const width = 1080;
const inset = 76;
const contentWidth = width - inset * 2;
let brandAssets: Promise<HTMLImageElement> | undefined;

function loadBrandAssets() {
  brandAssets ??= (async () => {
    const logo = new Image();
    logo.src = "/favicon.svg";
    const font = new FontFace("TrainMesh Inter", `url(${interFontUrl})`, { weight: "100 900" });
    await Promise.all([font.load(), logo.decode()]);
    document.fonts.add(font);
    return logo;
  })().catch((error: unknown) => {
    brandAssets = undefined;
    throw error;
  });
  return brandAssets;
}

function drawText(
  context: CanvasRenderingContext2D, text: string, x: number, y: number,
  { size, weight = 500, color, maxWidth = contentWidth }: { size: number; weight?: number; color: string; maxWidth?: number },
) {
  const font = (fontSize: number) => `${weight} ${fontSize}px "TrainMesh Inter", sans-serif`;
  context.font = font(size);
  const measuredWidth = context.measureText(text).width;
  if (measuredWidth > maxWidth) context.font = font(Math.floor(size * maxWidth / measuredWidth));
  context.fillStyle = color;
  context.fillText(text, x, y, maxWidth);
}

function panel(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, border?: string) {
  context.beginPath();
  context.roundRect(x, y, w, h, 26);
  context.fillStyle = fill;
  context.fill();
  if (border) {
    context.strokeStyle = border;
    context.lineWidth = 2;
    context.stroke();
  }
}

function rule(context: CanvasRenderingContext2D, x: number, y: number, length: number, color: string) {
  context.fillStyle = color;
  context.fillRect(x, y, length, 2);
}

function value(metric: ShareMetric) {
  return metric.unit ? `${metric.value} ${metric.unit}` : metric.value;
}

function drawHeader(
  context: CanvasRenderingContext2D, logo: HTMLImageElement, summary: TrainingShareSummary,
  { ink, muted, twoLines }: { ink: string; muted: string; twoLines: boolean },
) {
  context.drawImage(logo, inset, 78, 60, 60);
  drawText(context, "TrainMesh", inset + 78, 121, { size: 41, weight: 760, color: ink });

  context.textAlign = "right";
  const scope = summary.demo ? `${summary.sportLabel} · Demo data` : summary.sportLabel;
  drawText(context, scope, width - inset, 119, { size: 30, weight: 620, color: muted, maxWidth: 540 });
  context.textAlign = "left";

  if (twoLines) {
    drawText(context, "Training", inset, 323, { size: 134, weight: 810, color: ink });
    drawText(context, "recap", inset, 451, { size: 134, weight: 810, color: ink });
  } else {
    drawText(context, "Training recap", inset, 348, { size: 111, weight: 790, color: ink });
  }
  drawText(context, summary.rangeLabel, inset, twoLines ? 524 : 423, { size: 38, color: muted });
}

function drawMidnight(context: CanvasRenderingContext2D, logo: HTMLImageElement, summary: TrainingShareSummary) {
  const ink = "#f7faff";
  const muted = "#c2d5f2";
  const glow = context.createRadialGradient(877, 242, 30, 877, 242, 970);
  glow.addColorStop(0, "#244c88");
  glow.addColorStop(1, "#0c1a31");
  context.fillStyle = glow;
  context.fillRect(0, -300, width, 2000);
  context.strokeStyle = "#9dc1ff24";
  context.lineWidth = 2;
  for (const radius of [161, 225, 289, 353, 417]) {
    context.beginPath();
    context.arc(922, 330, radius, 0, Math.PI * 2);
    context.stroke();
  }
  drawHeader(context, logo, summary, { ink, muted, twoLines: true });

  const gap = 24;
  const cellWidth = (contentWidth - gap) / 2;
  summary.metrics.forEach((metric, index) => {
    const x = inset + (index % 2) * (cellWidth + gap);
    const y = 625 + Math.floor(index / 2) * 286;
    panel(context, x, y, cellWidth, 262, "#102441d9", "#7898cd58");
    drawText(context, metric.label, x + 35, y + 63, { size: 33, weight: 620, color: muted });
    drawText(context, value(metric), x + 35, y + 159, { size: 69, weight: 780, color: ink, maxWidth: cellWidth - 70 });
    drawText(context, metric.detail, x + 35, y + 216, { size: 27, color: muted, maxWidth: cellWidth - 70 });
  });
}

function drawDaylight(context: CanvasRenderingContext2D, logo: HTMLImageElement, summary: TrainingShareSummary) {
  const ink = "#142e59";
  const muted = "#415d85";
  context.fillStyle = "#f7faff";
  context.fillRect(0, -300, width, 2000);
  context.fillStyle = "#e3edfb";
  context.fillRect(0, -300, width, 801);
  context.fillStyle = "#183a74";
  context.fillRect(0, 0, 13, 501);
  drawHeader(context, logo, summary, { ink, muted, twoLines: false });

  summary.metrics.forEach((metric, index) => {
    const y = 570 + index * 172;
    drawText(context, metric.label, inset, y + 32, { size: 32, weight: 650, color: muted });
    drawText(context, value(metric), inset, y + 111, { size: 70, weight: 770, color: ink, maxWidth: 500 });
    context.textAlign = "right";
    drawText(context, metric.detail, width - inset, y + 108, { size: 29, color: muted, maxWidth: 390 });
    context.textAlign = "left";
    rule(context, inset, y + 147, contentWidth, "#cbd9ed");
  });
}

function drawTrack(context: CanvasRenderingContext2D, logo: HTMLImageElement, summary: TrainingShareSummary) {
  const ink = "#f7fbff";
  const muted = "#e0e9ff";
  const [distance, activeTime, sessions, ascent] = summary.metrics;
  context.fillStyle = "#1641b0";
  context.fillRect(0, -300, width, 2000);
  context.strokeStyle = "#c9dbff39";
  context.lineWidth = 3;
  for (const lane of [0, 1, 2, 3, 4, 5]) {
    context.beginPath();
    context.moveTo(726 + lane * 37, -300);
    context.lineTo(675 + lane * 37, 253);
    context.bezierCurveTo(656 + lane * 37, 438, 769 + lane * 37, 484, 1080, 550 - lane * 32);
    context.stroke();
  }
  drawHeader(context, logo, summary, { ink, muted, twoLines: true });

  panel(context, inset, 595, contentWidth, 272, "#dcff75");
  const highlightInk = "#142700";
  drawText(context, distance.label, inset + 39, 658, { size: 36, weight: 690, color: highlightInk });
  drawText(context, value(distance), inset + 39, 773, { size: 110, weight: 820, color: highlightInk, maxWidth: contentWidth - 78 });
  drawText(context, distance.detail, inset + 39, 825, { size: 32, color: highlightInk, maxWidth: contentWidth - 78 });

  drawText(context, activeTime.label, inset, 932, { size: 32, weight: 650, color: muted });
  drawText(context, value(activeTime), inset, 1005, { size: 68, weight: 780, color: ink, maxWidth: 500 });
  context.textAlign = "right";
  drawText(context, activeTime.detail, width - inset, 1004, { size: 29, color: muted, maxWidth: 390 });
  context.textAlign = "left";
  rule(context, inset, 1043, contentWidth, "#a8beff8f");

  [sessions, ascent].forEach((metric, index) => {
    const x = inset + index * 474;
    drawText(context, metric.label, x, 1106, { size: 32, weight: 650, color: muted });
    drawText(context, value(metric), x, 1179, { size: 68, weight: 780, color: ink, maxWidth: 438 });
    drawText(context, metric.detail, x, 1230, { size: 29, color: muted, maxWidth: 438 });
  });
}

const drawStyles = { midnight: drawMidnight, daylight: drawDaylight, track: drawTrack };

export async function createTrainingShareFile(summary: TrainingShareSummary, style: ShareStyle, format: ShareFormat): Promise<File> {
  const logo = await loadBrandAssets();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = format.height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Image rendering is unavailable.");

  // Center the feed layout in the Story so controls at either edge do not cover the totals.
  context.translate(0, (format.height - shareFormats[0].height) / 2);
  drawStyles[style](context, logo, summary);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((image) => image ? resolve(image) : reject(new Error("Image rendering failed.")), "image/png");
  });
  return new File([blob], `trainmesh-${summary.range.start}-${summary.range.end}-${style}-${format.id}.png`, { type: "image/png" });
}
