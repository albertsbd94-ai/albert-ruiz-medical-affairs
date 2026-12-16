// Builds the downloadable PDF of one campus lesson from COURSE_DATA in
// dmsl-course-campus.html (Spanish), with the lesson text and the same
// schema boxes (chips / steps / mindmap) shown on screen.
//
// Usage:
//   node build-lesson-pdf.js <moduleNum> <lessonIndex0> <out.pdf> [--font path/to/BricolageGrotesque.ttf]
// Example (M2 L1, part 2):
//   node build-lesson-pdf.js 2 1 ../../assets/lesson-pdfs/m02-l01-p2.pdf --font /tmp/BricolageGrotesque.ttf
//
// Needs Playwright (Chromium). Bricolage Grotesque is the brand display font
// (Google Fonts, OFL); without --font it falls back to a locally installed copy.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const [, , modArg, idxArg, outArg] = process.argv;
if (!modArg || idxArg === undefined || !outArg) {
  console.error("Usage: node build-lesson-pdf.js <moduleNum> <lessonIndex0> <out.pdf> [--font file.ttf]");
  process.exit(1);
}
const fontIdx = process.argv.indexOf("--font");
const fontFile = fontIdx > 0 ? path.resolve(process.argv[fontIdx + 1]) : null;

const root = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(root, "dmsl-course-campus.html"), "utf8");
const line = html.split("\n").find(l => l.startsWith("const COURSE_DATA"));
const COURSE = JSON.parse(line.replace(/^const COURSE_DATA = /, "").replace(/;\s*$/, ""));
const mod = COURSE.find(m => m.num === +modArg);
const lesson = mod && mod.lessons[+idxArg];
if (!lesson) { console.error("Lesson not found"); process.exit(1); }

// Display number: parts of a split lesson share the lesson number.
let num = 0;
for (let i = 0; i <= +idxArg; i++) if (!(mod.lessons[i].part > 1)) num++;
const totalNums = mod.lessons.filter(l => !(l.part > 1)).length;
const lessonLabel = `MÓDULO ${mod.num} · LECCIÓN ${num}/${totalNums}` + (lesson.part ? ` · PARTE ${lesson.part}/${lesson.parts}` : "");

const logo = fs.readFileSync(path.join(root, "scripts", "slidegen", "assets_dmsl-logo.png")).toString("base64");
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function schema(s) {
  if (!s) return "";
  const title = s.title || s.center;
  const head = title ? `<div class="box-title">${esc(title)}</div>` : "";
  if (s.type === "chips") return `<div class="box">${head}<ul>${s.items.map(it => `<li>${esc(it.text)}</li>`).join("")}</ul></div>`;
  if (s.type === "mindmap") return `<div class="box">${head}<ul class="arrows">${s.items.map(it => `<li>${esc(typeof it === "string" ? it : it.text)}</li>`).join("")}</ul></div>`;
  if (s.type === "steps") return `<div class="box">${head}<ol>${s.items.map(it => `<li><b>${esc(it.label)}</b> ${esc(it.text)}</li>`).join("")}</ol></div>`;
  return "";
}

const paras = lesson.text.split(/\n\n+/).filter(p => p.trim());
const body = paras.map((p, i) => `<p>${esc(p)}</p>${schema(lesson.schemas && lesson.schemas[i])}`).join("");
const fontSrc = fontFile
  ? `url(data:font/ttf;base64,${fs.readFileSync(fontFile).toString("base64")}) format("truetype")`
  : `local("Bricolage Grotesque")`;

const page = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>
@font-face{font-family:"Brico";src:${fontSrc};font-weight:200 800;}
@page{size:A4;margin:22mm 20mm 20mm 20mm;}
body{font-family:"DejaVu Sans",sans-serif;color:#29232F;font-size:10.5pt;line-height:1.55;margin:0;}
.eyebrow{font-family:"Brico";font-weight:800;color:#7A00E6;font-size:8pt;letter-spacing:.02em;text-transform:uppercase;margin:0 0 2pt;}
h1{font-family:"Brico";font-weight:800;font-size:19pt;line-height:1.15;margin:0 0 12pt;}
p{margin:0 0 10pt;}
.box{background:#F5F3F7;border-left:3px solid #AB30E8;padding:8pt 12pt;margin:4pt 0 16pt;font-family:"Brico";font-size:9.5pt;break-inside:avoid;}
.box-title{color:#7A00E6;font-weight:700;margin-bottom:3pt;}
.box ul,.box ol{margin:0;padding-left:14pt;}
.box li{margin:2pt 0;}
.box ul li::marker{color:#7A00E6;}
.box ul.arrows{list-style:none;padding-left:0;font-weight:700;}
.box ul.arrows li::before{content:"→";color:#AB30E8;display:inline-block;width:22pt;font-weight:400;}
</style></head><body>
<div class="eyebrow">MÓDULO ${mod.num} · ${esc(mod.title)}</div>
<h1>${esc(lesson.title)}</h1>
${body}
</body></html>`;

const header = `<div style="font-family:'DejaVu Sans',sans-serif;width:100%;margin:0 20mm;display:flex;align-items:center;justify-content:space-between;font-size:7pt;">
  <span style="display:flex;align-items:center;gap:6px;color:#66616B;font-weight:700;letter-spacing:.03em;">
    <img src="data:image/png;base64,${logo}" style="height:16px;width:16px;">CURSO ONLINE DIGITAL MEDICAL SCIENCE LIAISON</span>
  <span style="color:#7A00E6;font-weight:700;">${lessonLabel}</span></div>`;
const footer = `<div style="font-family:'DejaVu Sans',sans-serif;width:100%;margin:0 20mm;border-top:1px solid #E6E2E9;padding-top:6px;text-align:center;font-size:7pt;color:#66616B;">
  Albert Ruiz de la Oliva · albertruizdelaoliva.com &nbsp; <span style="color:#29232F;font-size:9pt;" class="pageNumber"></span></div>`;

(async () => {
  const browser = await chromium.launch();
  const pg = await browser.newPage();
  await pg.setContent(page, { waitUntil: "load" });
  await pg.evaluate(() => document.fonts.ready);
  await pg.pdf({
    path: path.resolve(outArg), format: "A4", printBackground: true,
    displayHeaderFooter: true, headerTemplate: header, footerTemplate: footer,
    margin: { top: "22mm", bottom: "20mm", left: "20mm", right: "20mm" },
  });
  await browser.close();
  console.log("Wrote", outArg, "·", lessonLabel);
})();
