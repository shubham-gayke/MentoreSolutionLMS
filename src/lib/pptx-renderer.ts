import { XMLParser } from "fast-xml-parser";
import JSZip from "jszip";

export interface SlideParagraph {
  text: string;
  align: "left" | "center" | "right";
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  color: string;
  bullet: boolean;
}

export interface SlideShapeElement {
  kind: "shape";
  x: number;
  y: number;
  w: number;
  h: number;
  geom: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  paragraphs: SlideParagraph[];
}

export interface SlideImageElement {
  kind: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  bytes: Uint8Array;
  mimeType: string;
}

export interface SlideTableCell {
  text: string;
  fillColor?: string;
  bold?: boolean;
  color?: string;
}

export interface SlideTableElement {
  kind: "table";
  x: number;
  y: number;
  w: number;
  h: number;
  colWidths: number[];
  rowHeights: number[];
  rows: SlideTableCell[][];
}

export type SlideElement = SlideShapeElement | SlideImageElement | SlideTableElement;

export interface ParsedSlide {
  index: number;
  backgroundColor: string;
  backgroundImage?: { bytes: Uint8Array; mimeType: string };
  elements: SlideElement[];
  isLegacyTextFallback?: boolean;
}

export interface ParsedPptxDeck {
  width: number;
  height: number;
  slides: ParsedSlide[];
  isLegacyPpt: boolean;
}

const EMU_PER_PX = 9525; // 914400 EMU/in / 96 px/in

function emuToPx(val: unknown): number {
  const num = Number(val);
  return Number.isFinite(num) ? num / EMU_PER_PX : 0;
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val == null) return [];
  return Array.isArray(val) ? val : [val];
}

function guessImageMime(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  if (ext === "svg") return "image/svg+xml";
  return "image/png";
}

function normalizeColor(hex: string | undefined): string | undefined {
  if (!hex || typeof hex !== "string") return undefined;
  const clean = hex.replace("#", "").trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean}`;
  return undefined;
}

const DEFAULT_THEME_COLORS: Record<string, string> = {
  dk1: "#0f172a",
  lt1: "#ffffff",
  dk2: "#1e293b",
  lt2: "#f1f5f9",
  tx1: "#0f172a",
  tx2: "#334155",
  bg1: "#ffffff",
  bg2: "#f8fafc",
  accent1: "#2563eb",
  accent2: "#ea580c",
  accent3: "#0d9488",
  accent4: "#7c3aed",
  accent5: "#db2777",
  accent6: "#ca8a04",
};

function resolveFillColor(
  node: Record<string, unknown> | undefined,
  themeColors: Record<string, string>
): string | undefined {
  if (!node) return undefined;
  if (node["a:noFill"] !== undefined) return undefined;

  const solidFill = node["a:solidFill"] as Record<string, unknown> | undefined;
  if (!solidFill) return undefined;

  const srgb = solidFill["a:srgbClr"] as Record<string, unknown> | undefined;
  if (srgb && typeof srgb["@_val"] === "string") {
    return normalizeColor(srgb["@_val"]);
  }

  const scheme = solidFill["a:schemeClr"] as Record<string, unknown> | undefined;
  if (scheme && typeof scheme["@_val"] === "string") {
    return themeColors[scheme["@_val"]] || DEFAULT_THEME_COLORS[scheme["@_val"]];
  }

  return undefined;
}

function parseParagraphs(
  txBody: Record<string, unknown> | undefined,
  themeColors: Record<string, string>,
  fallbackColor = "#0f172a"
): SlideParagraph[] {
  if (!txBody) return [];
  const paragraphs: SlideParagraph[] = [];

  for (const p of asArray(txBody["a:p"] as Record<string, unknown> | Record<string, unknown>[])) {
    const pPr = (p["a:pPr"] || {}) as Record<string, unknown>;
    const algn = pPr["@_algn"];
    const align: "left" | "center" | "right" =
      algn === "ctr" ? "center" : algn === "r" ? "right" : "left";

    const hasBullet =
      pPr["a:buChar"] !== undefined ||
      pPr["a:buAutoNum"] !== undefined ||
      (typeof pPr["@_lvl"] === "string" && Number(pPr["@_lvl"]) > 0 && pPr["a:buNone"] === undefined);

    const runs = asArray(p["a:r"] as Record<string, unknown> | Record<string, unknown>[]);
    const fields = asArray(p["a:fld"] as Record<string, unknown> | Record<string, unknown>[]);
    const allTextNodes = [...runs, ...fields];

    let text = "";
    let fontSizePt = 18;
    let bold = false;
    let italic = false;
    let color = fallbackColor;

    for (const r of allTextNodes) {
      const tVal = r["a:t"];
      if (typeof tVal === "string") {
        text += tVal;
      } else if (typeof tVal === "number") {
        text += String(tVal);
      } else if (tVal && typeof tVal === "object" && "#text" in (tVal as Record<string, unknown>)) {
        text += String((tVal as Record<string, unknown>)["#text"] ?? "");
      }

      const rPr = r["a:rPr"] as Record<string, unknown> | undefined;
      if (rPr) {
        if (rPr["@_sz"] !== undefined) {
          const sz = Number(rPr["@_sz"]);
          if (Number.isFinite(sz) && sz > 0) fontSizePt = sz / 100;
        }
        if (rPr["@_b"] === "1" || rPr["@_b"] === true) bold = true;
        if (rPr["@_i"] === "1" || rPr["@_i"] === true) italic = true;
        const resolved = resolveFillColor(rPr, themeColors);
        if (resolved) color = resolved;
      }
    }

    if (text.trim().length > 0 || paragraphs.length === 0) {
      paragraphs.push({
        text,
        align,
        fontSizePt,
        bold,
        italic,
        color,
        bullet: Boolean(hasBullet && text.trim().length > 0),
      });
    }
  }

  return paragraphs.filter((p) => p.text.trim().length > 0);
}

function extractLegacyPptSlides(bytes: Uint8Array): ParsedPptxDeck {
  // Best-effort text extraction for legacy binary .ppt (OLE2) files
  const chunks: string[] = [];
  let current = "";

  // Scan UTF-16LE runs commonly used for PPT slide text atoms
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if ((code >= 32 && code <= 126) || code === 10 || code === 13) {
      current += String.fromCharCode(code);
    } else {
      if (current.trim().length >= 6) {
        chunks.push(current.trim());
      }
      current = "";
    }
  }
  if (current.trim().length >= 6) chunks.push(current.trim());

  // Also scan ASCII strings if UTF-16LE yielded very little
  if (chunks.length < 3) {
    let ascii = "";
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if ((b >= 32 && b <= 126) || b === 10 || b === 13) {
        ascii += String.fromCharCode(b);
      } else {
        if (ascii.trim().length >= 8 && /[a-zA-Z]{3,}/.test(ascii)) {
          chunks.push(ascii.trim());
        }
        ascii = "";
      }
    }
  }

  const filtered = Array.from(
    new Set(
      chunks
        .map((c) => c.replace(/\r/g, "\n").trim())
        .filter(
          (c) =>
            c.length >= 4 &&
            !c.includes("Root Entry") &&
            !c.includes("PowerPoint Document") &&
            !c.includes("SummaryInformation")
        )
    )
  ).slice(0, 120);

  const linesPerSlide = 8;
  const slides: ParsedSlide[] = [];
  for (let i = 0; i < Math.max(1, filtered.length); i += linesPerSlide) {
    const slice = filtered.slice(i, i + linesPerSlide);
    slides.push({
      index: slides.length + 1,
      backgroundColor: "#ffffff",
      isLegacyTextFallback: true,
      elements: [
        {
          kind: "shape",
          x: 64,
          y: 64,
          w: 832,
          h: 420,
          geom: "rect",
          fillColor: "#f8fafc",
          strokeColor: "#e2e8f0",
          strokeWidth: 1,
          paragraphs:
            slice.length > 0
              ? slice.map((text, idx) => ({
                  text,
                  align: "left",
                  fontSizePt: idx === 0 ? 22 : 15,
                  bold: idx === 0,
                  italic: false,
                  color: "#0f172a",
                  bullet: idx > 0,
                }))
              : [
                  {
                    text: "Legacy .PPT binary file detected. For rich slide layouts and diagrams, please export and upload as .PPTX or .PDF.",
                    align: "center",
                    fontSizePt: 18,
                    bold: true,
                    italic: false,
                    color: "#334155",
                    bullet: false,
                  },
                ],
        },
      ],
    });
  }

  return { width: 960, height: 540, slides, isLegacyPpt: true };
}

export async function parsePresentationDeck(bytes: Uint8Array): Promise<ParsedPptxDeck> {
  // Check ZIP header (PK\x03\x04) for .pptx
  const isZip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  if (!isZip) {
    return extractLegacyPptSlides(bytes);
  }

  const zip = await JSZip.loadAsync(bytes);
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: false,
  });

  // 1. Parse slide dimensions from ppt/presentation.xml
  let width = 960;
  let height = 540;
  const presFile = zip.file("ppt/presentation.xml");
  if (presFile) {
    const presXml = parser.parse(await presFile.async("string"));
    const sldSz = presXml?.["p:presentation"]?.["p:sldSz"];
    if (sldSz) {
      const cx = emuToPx(sldSz["@_cx"]);
      const cy = emuToPx(sldSz["@_cy"]);
      if (cx > 100 && cy > 100) {
        width = cx;
        height = cy;
      }
    }
  }

  // 2. Parse theme colors from ppt/theme/theme1.xml
  const themeColors: Record<string, string> = { ...DEFAULT_THEME_COLORS };
  const themeFile = zip.file("ppt/theme/theme1.xml");
  if (themeFile) {
    const themeXml = parser.parse(await themeFile.async("string"));
    const clrScheme =
      themeXml?.["a:theme"]?.["a:themeElements"]?.["a:clrScheme"] as
        | Record<string, Record<string, Record<string, string>>>
        | undefined;
    if (clrScheme) {
      for (const key of Object.keys(clrScheme)) {
        if (key.startsWith("@_")) continue;
        const cleanKey = key.replace("a:", "");
        const entry = clrScheme[key];
        const hex =
          entry?.["a:srgbClr"]?.["@_val"] || entry?.["a:sysClr"]?.["@_lastClr"];
        const norm = normalizeColor(hex);
        if (norm) themeColors[cleanKey] = norm;
      }
      themeColors.tx1 = themeColors.dk1;
      themeColors.tx2 = themeColors.dk2;
      themeColors.bg1 = themeColors.lt1;
      themeColors.bg2 = themeColors.lt2;
    }
  }

  // 3. Find and sort slides numerically
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return na - nb;
    });

  const slides: ParsedSlide[] = [];

  for (let sIdx = 0; sIdx < slidePaths.length; sIdx++) {
    const slidePath = slidePaths[sIdx];
    const slideFile = zip.file(slidePath);
    if (!slideFile) continue;

    // Load slide relationships for embedded images
    const slideFileName = slidePath.split("/").pop()!;
    const relsPath = `ppt/slides/_rels/${slideFileName}.rels`;
    const relMap = new Map<string, string>();
    const relsFile = zip.file(relsPath);
    if (relsFile) {
      const relsXml = parser.parse(await relsFile.async("string"));
      for (const rel of asArray(relsXml?.Relationships?.Relationship)) {
        if (rel?.["@_Id"] && rel?.["@_Target"]) {
          const target = String(rel["@_Target"]).replace(/^\.\.\//, "ppt/");
          relMap.set(String(rel["@_Id"]), target);
        }
      }
    }

    const slideXml = parser.parse(await slideFile.async("string"));
    const cSld = slideXml?.["p:sld"]?.["p:cSld"];
    const bgPr = cSld?.["p:bg"]?.["p:bgPr"] as Record<string, unknown> | undefined;
    const backgroundColor = resolveFillColor(bgPr, themeColors) || "#ffffff";

    let backgroundImage: { bytes: Uint8Array; mimeType: string } | undefined;
    const bgBlip = (bgPr?.["a:blipFill"] as Record<string, unknown> | undefined)?.[
      "a:blip"
    ] as Record<string, unknown> | undefined;
    const bgRelId = bgBlip?.["@_r:embed"] as string | undefined;
    if (bgRelId && relMap.has(bgRelId)) {
      const mediaPath = relMap.get(bgRelId)!;
      const mediaFile = zip.file(mediaPath);
      if (mediaFile) {
        backgroundImage = {
          bytes: await mediaFile.async("uint8array"),
          mimeType: guessImageMime(mediaPath),
        };
      }
    }

    const spTree = cSld?.["p:spTree"] as Record<string, unknown> | undefined;
    const elements: SlideElement[] = [];

    const collectTree = async (
      tree: Record<string, unknown> | undefined,
      offsetX = 0,
      offsetY = 0
    ) => {
      if (!tree) return;

      // Shapes
      for (const sp of asArray(tree["p:sp"] as Record<string, unknown> | Record<string, unknown>[])) {
        const spPr = sp["p:spPr"] as Record<string, unknown> | undefined;
        const xfrm = spPr?.["a:xfrm"] as Record<string, unknown> | undefined;
        const off = xfrm?.["a:off"] as Record<string, unknown> | undefined;
        const ext = xfrm?.["a:ext"] as Record<string, unknown> | undefined;

        const x = offsetX + emuToPx(off?.["@_x"]);
        const y = offsetY + emuToPx(off?.["@_y"]);
        const w = emuToPx(ext?.["@_cx"]) || width * 0.8;
        const h = emuToPx(ext?.["@_cy"]) || 60;

        const prstGeom = spPr?.["a:prstGeom"] as Record<string, unknown> | undefined;
        const geom = typeof prstGeom?.["@_prst"] === "string" ? prstGeom["@_prst"] : "rect";

        const fillColor = resolveFillColor(spPr, themeColors);
        const ln = spPr?.["a:ln"] as Record<string, unknown> | undefined;
        const strokeColor = resolveFillColor(ln, themeColors);
        const strokeWidth = ln?.["@_w"] ? Math.max(1, emuToPx(ln["@_w"])) : undefined;

        const txBody = sp["p:txBody"] as Record<string, unknown> | undefined;
        const paragraphs = parseParagraphs(txBody, themeColors, themeColors.tx1 || "#0f172a");

        if (fillColor || strokeColor || paragraphs.length > 0) {
          elements.push({
            kind: "shape",
            x,
            y,
            w,
            h,
            geom,
            fillColor,
            strokeColor,
            strokeWidth,
            paragraphs,
          });
        }
      }

      // Pictures
      for (const pic of asArray(tree["p:pic"] as Record<string, unknown> | Record<string, unknown>[])) {
        const spPr = pic["p:spPr"] as Record<string, unknown> | undefined;
        const xfrm = spPr?.["a:xfrm"] as Record<string, unknown> | undefined;
        const off = xfrm?.["a:off"] as Record<string, unknown> | undefined;
        const ext = xfrm?.["a:ext"] as Record<string, unknown> | undefined;

        const x = offsetX + emuToPx(off?.["@_x"]);
        const y = offsetY + emuToPx(off?.["@_y"]);
        const w = emuToPx(ext?.["@_cx"]);
        const h = emuToPx(ext?.["@_cy"]);

        const blipFill = pic["p:blipFill"] as Record<string, unknown> | undefined;
        const blip = blipFill?.["a:blip"] as Record<string, unknown> | undefined;
        const embedId = blip?.["@_r:embed"] as string | undefined;

        if (embedId && relMap.has(embedId) && w > 0 && h > 0) {
          const mediaPath = relMap.get(embedId)!;
          const mediaFile = zip.file(mediaPath);
          if (mediaFile) {
            elements.push({
              kind: "image",
              x,
              y,
              w,
              h,
              bytes: await mediaFile.async("uint8array"),
              mimeType: guessImageMime(mediaPath),
            });
          }
        }
      }

      // Tables inside graphicFrame
      for (const gf of asArray(
        tree["p:graphicFrame"] as Record<string, unknown> | Record<string, unknown>[]
      )) {
        const xfrm = gf["p:xfrm"] as Record<string, unknown> | undefined;
        const off = xfrm?.["a:off"] as Record<string, unknown> | undefined;
        const ext = xfrm?.["a:ext"] as Record<string, unknown> | undefined;
        const x = offsetX + emuToPx(off?.["@_x"]);
        const y = offsetY + emuToPx(off?.["@_y"]);
        const w = emuToPx(ext?.["@_cx"]);
        const h = emuToPx(ext?.["@_cy"]);

        const graphicData = (
          gf["a:graphic"] as Record<string, unknown> | undefined
        )?.["a:graphicData"] as Record<string, unknown> | undefined;
        const tbl = graphicData?.["a:tbl"] as Record<string, unknown> | undefined;
        if (tbl) {
          const gridCols = asArray(
            (tbl["a:tblGrid"] as Record<string, unknown> | undefined)?.["a:gridCol"] as
              | Record<string, unknown>
              | Record<string, unknown>[]
          );
          const colWidths = gridCols.map((c) => emuToPx(c["@_w"]) || 100);
          const rawRows = asArray(
            tbl["a:tr"] as Record<string, unknown> | Record<string, unknown>[]
          );
          const rowHeights = rawRows.map((r) => emuToPx(r["@_h"]) || 32);

          const rows: SlideTableCell[][] = rawRows.map((r, rIdx) =>
            asArray(r["a:tc"] as Record<string, unknown> | Record<string, unknown>[]).map(
              (tc) => {
                const txBody = tc["a:txBody"] as Record<string, unknown> | undefined;
                const ps = parseParagraphs(txBody, themeColors);
                const tcPr = tc["a:tcPr"] as Record<string, unknown> | undefined;
                return {
                  text: ps.map((p) => p.text).join(" "),
                  fillColor:
                    resolveFillColor(tcPr, themeColors) ||
                    (rIdx === 0 ? "#e2e8f0" : "#ffffff"),
                  bold: rIdx === 0 || ps.some((p) => p.bold),
                  color: ps[0]?.color || "#0f172a",
                };
              }
            )
          );

          if (rows.length > 0) {
            elements.push({
              kind: "table",
              x,
              y,
              w,
              h,
              colWidths,
              rowHeights,
              rows,
            });
          }
        }
      }

      // Grouped shapes
      for (const grp of asArray(
        tree["p:grpSp"] as Record<string, unknown> | Record<string, unknown>[]
      )) {
        const grpPr = grp["p:grpSpPr"] as Record<string, unknown> | undefined;
        const xfrm = grpPr?.["a:xfrm"] as Record<string, unknown> | undefined;
        const off = xfrm?.["a:off"] as Record<string, unknown> | undefined;
        const chOff = xfrm?.["a:chOff"] as Record<string, unknown> | undefined;
        const dx = emuToPx(off?.["@_x"]) - emuToPx(chOff?.["@_x"]);
        const dy = emuToPx(off?.["@_y"]) - emuToPx(chOff?.["@_y"]);
        await collectTree(grp, offsetX + dx, offsetY + dy);
      }
    };

    await collectTree(spTree);

    slides.push({
      index: sIdx + 1,
      backgroundColor,
      backgroundImage,
      elements,
    });
  }

  return {
    width,
    height,
    slides:
      slides.length > 0
        ? slides
        : [
            {
              index: 1,
              backgroundColor: "#ffffff",
              elements: [
                {
                  kind: "shape",
                  x: 80,
                  y: 180,
                  w: width - 160,
                  h: 160,
                  geom: "rect",
                  paragraphs: [
                    {
                      text: "No renderable slides found in this PowerPoint file.",
                      align: "center",
                      fontSizePt: 20,
                      bold: true,
                      italic: false,
                      color: "#334155",
                      bullet: false,
                    },
                  ],
                },
              ],
            },
          ],
    isLegacyPpt: false,
  };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderSlideToCanvas(
  deck: ParsedPptxDeck,
  slideIndex: number,
  canvas: HTMLCanvasElement,
  zoom = 1
): Promise<void> {
  const slide = deck.slides[slideIndex];
  if (!slide) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const displayWidth = Math.round(deck.width * zoom);
  const displayHeight = Math.round(deck.height * zoom);

  canvas.width = Math.round(displayWidth * dpr);
  canvas.height = Math.round(displayHeight * dpr);
  canvas.style.width = `${displayWidth}px`;
  canvas.style.height = `${displayHeight}px`;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr * zoom, dpr * zoom);

  // Slide background
  ctx.fillStyle = slide.backgroundColor;
  ctx.fillRect(0, 0, deck.width, deck.height);

  if (slide.backgroundImage) {
    try {
      const blob = new Blob([new Uint8Array(slide.backgroundImage.bytes)], {
        type: slide.backgroundImage.mimeType,
      });
      const bmp = await createImageBitmap(blob);
      ctx.drawImage(bmp, 0, 0, deck.width, deck.height);
      bmp.close();
    } catch {
      // Ignore malformed background image
    }
  }

  for (const el of slide.elements) {
    if (el.kind === "image") {
      try {
        const blob = new Blob([new Uint8Array(el.bytes)], { type: el.mimeType });
        const bmp = await createImageBitmap(blob);
        ctx.drawImage(bmp, el.x, el.y, el.w, el.h);
        bmp.close();
      } catch {
        // Ignore unsupported embedded image format
      }
      continue;
    }

    if (el.kind === "table") {
      let curY = el.y;
      for (let r = 0; r < el.rows.length; r++) {
        const row = el.rows[r];
        const rowH = el.rowHeights[r] || 32;
        let curX = el.x;
        for (let c = 0; c < row.length; c++) {
          const cell = row[c];
          const colW = el.colWidths[c] || 100;
          ctx.fillStyle = cell.fillColor || "#ffffff";
          ctx.fillRect(curX, curY, colW, rowH);
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 1;
          ctx.strokeRect(curX, curY, colW, rowH);

          ctx.fillStyle = cell.color || "#0f172a";
          ctx.font = `${cell.bold ? "600" : "400"} 13px system-ui, sans-serif`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          const clipped = cell.text.slice(0, 48);
          ctx.fillText(clipped, curX + 8, curY + rowH / 2, colW - 16);
          curX += colW;
        }
        curY += rowH;
      }
      continue;
    }

    // Shape + Text
    if (el.fillColor || el.strokeColor) {
      ctx.beginPath();
      if (el.geom === "ellipse") {
        ctx.ellipse(el.x + el.w / 2, el.y + el.h / 2, el.w / 2, el.h / 2, 0, 0, Math.PI * 2);
      } else if (el.geom === "roundRect" && ctx.roundRect) {
        ctx.roundRect(el.x, el.y, el.w, el.h, 12);
      } else {
        ctx.rect(el.x, el.y, el.w, el.h);
      }
      if (el.fillColor) {
        ctx.fillStyle = el.fillColor;
        ctx.fill();
      }
      if (el.strokeColor) {
        ctx.strokeStyle = el.strokeColor;
        ctx.lineWidth = el.strokeWidth || 1.5;
        ctx.stroke();
      }
    }

    if (el.paragraphs.length > 0) {
      const padX = 12;
      let cursorY = el.y + 14;
      const maxTextWidth = Math.max(40, el.w - padX * 2);

      for (const p of el.paragraphs) {
        const pxSize = Math.max(11, Math.min(48, Math.round(p.fontSizePt * 1.25)));
        ctx.font = `${p.italic ? "italic " : ""}${p.bold ? "700" : "400"} ${pxSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = p.color;
        ctx.textAlign = p.align;
        ctx.textBaseline = "top";

        const rawText = p.bullet ? `• ${p.text}` : p.text;
        const lines = wrapTextLines(ctx, rawText, maxTextWidth);
        const lineHeight = pxSize * 1.32;

        for (const line of lines) {
          if (cursorY + lineHeight > el.y + el.h + 12) break;
          const drawX =
            p.align === "center"
              ? el.x + el.w / 2
              : p.align === "right"
              ? el.x + el.w - padX
              : el.x + padX;
          ctx.fillText(line, drawX, cursorY, maxTextWidth);
          cursorY += lineHeight;
        }
        cursorY += pxSize * 0.28;
      }
    }
  }

  ctx.restore();
}
