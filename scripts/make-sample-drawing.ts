/** Draws the made-up practice drawing, saves its correct answers, and makes the small pictures of both samples. */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const W = 3000, H = 2100;
const tables = [
  {
    title: "Revisions", x: 1850, y: 90, widths: [110, 560, 200, 170], up: false,
    columns: ["REV", "DESCRIPTION", "DATE", "BY"],
    rows: [["A", "FIRST RELEASE", "2026-02-11", "RT"], ["B", "ADDED COVER GASKET", "2026-04-03", "LM"], ["C", "HOLE SIZE WAS 6.4", "2026-06-19", "RT"]],
  },
  {
    title: "Wire list", x: 110, y: 1180, widths: [140, 170, 170, 200, 190], up: false,
    columns: ["WIRE", "FROM", "TO", "COLOUR", "LENGTH mm"],
    rows: [["W1", "J1-1", "TB1-1", "RED", "240"], ["W2", "J1-2", "TB1-2", "BLACK", "240"], ["W3", "J1-3", "TB1-4", "WHITE", "265"], ["W4", "J1-4", "TB1-5", "GREEN", "265"], ["W5", "J2-1", "TB2-1", "BLUE", "310"], ["W6", "J2-2", "TB2-3", "ORANGE", "310"], ["W7", "J2-3", "GND", "GRN/YEL", "180"]],
  },
  {
    title: "Parts list", x: 1720, y: 1180, widths: [110, 300, 520, 110, 130], up: true,
    columns: ["ITEM", "PART NO", "DESCRIPTION", "QTY", "UNIT"],
    rows: [["8", "BX-4410-07", "LABEL, WARNING", "1", "EA"], ["7", "HW-0632-12", "SCREW, PAN HEAD, M4 X 12", "8", "EA"], ["6", "GK-2208-01", "GASKET, COVER", "", "EA"], ["5", "TB-0504-S", "TERMINAL BLOCK, 5 WAY", "2", "EA"], ["4", "CN-1804-F", "CONNECTOR, 4 WAY", "2", "EA"], ["3", "BR-3310-L", "BRACKET, LEFT", "1", "EA"], ["2", "BX-4402-03", "COVER, ENCLOSURE", "1", "EA"], ["1", "BX-4401-03", "BASE, ENCLOSURE", "1", "EA"]],
  },
];
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const text = (x: number, y: number, s: string, size = 30, extra = "") =>
  `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${esc(s)}</text>`;
const LINE = 58;

function draw(t: (typeof tables)[number]): string {
  const width = t.widths.reduce((a, b) => a + b, 0);
  const lines = t.up ? [...t.rows, t.columns] : [t.columns, ...t.rows];
  let out = t.up ? "" : text(t.x, t.y - 18, t.title.toUpperCase(), 32, 'font-weight="bold"');
  lines.forEach((cells, r) => {
    let x = t.x;
    const y = t.y + r * LINE;
    out += `<rect x="${t.x}" y="${y}" width="${width}" height="${LINE}"/>`;
    cells.forEach((value, c) => {
      out += `<path d="M${x} ${y}v${LINE}"/>` + text(x + 14, y + 40, value, 28, cells === t.columns ? 'font-weight="bold"' : "");
      x += t.widths[c]!;
    });
  });
  return out;
}
const holes = [[560, 420], [1240, 420], [560, 860], [1240, 860]].map(([x, y]) =>
  `<circle cx="${x}" cy="${y}" r="26"/><path d="M${x! - 44} ${y}h88M${x} ${y! - 44}v88" stroke-dasharray="18 6 4 6"/>`).join("");
const balloon = (x: number, y: number, tx: number, ty: number, n: string) =>
  `<path d="M${tx} ${ty}L${x} ${y}"/><circle cx="${x}" cy="${y}" r="34" fill="#fff"/>` + text(x, y + 11, n, 32, 'text-anchor="middle"');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<rect width="100%" height="100%" fill="#fff"/>
<g fill="none" stroke="#1b1b1b" stroke-width="3"><rect x="40" y="40" width="${W - 80}" height="${H - 80}"/>
<rect x="480" y="340" width="840" height="600" rx="30" stroke-width="5"/><rect x="640" y="500" width="520" height="280"/>${holes}
<path d="M480 1010h840M480 990v40M1320 990v40M390 340v600M370 340h40M370 940h40"/></g>
<g fill="none" stroke="#1b1b1b" stroke-width="2">${balloon(300, 260, 500, 370, "1")}${balloon(900, 220, 900, 500, "2")}${balloon(1500, 640, 1160, 640, "5")}${balloon(1480, 330, 1262, 408, "7")}</g>
<g font-family="Arial, Helvetica, sans-serif" fill="#1b1b1b">${text(860, 1060, "168", 32)}${text(320, 650, "120", 32)}
${text(110, 1760, "NOTES", 32, 'font-weight="bold"')}${text(110, 1810, "1. ALL DIMENSIONS IN MILLIMETRES.")}${text(110, 1855, "2. BREAK SHARP EDGES.")}${text(110, 1900, "3. PRACTICE DRAWING. NOT A REAL PRODUCT.")}
${text(1740, 1830, "JUNCTION BOX ASSEMBLY", 44, 'font-weight="bold"')}${text(1740, 1890, "DWG NO  BX-4400")}${text(2200, 1890, "SCALE  1:2")}${text(2500, 1890, "SHEET 1 OF 1")}</g>
<g font-family="Arial, Helvetica, sans-serif" fill="#1b1b1b"><g stroke="#1b1b1b" stroke-width="0">${tables.map(draw).join("").replaceAll("<rect ", '<rect fill="none" stroke="#1b1b1b" stroke-width="2" ').replaceAll("<path ", '<path fill="none" stroke="#1b1b1b" stroke-width="2" ')}</g></g></svg>`;

mkdirSync("public/samples", { recursive: true });
await sharp(Buffer.from(svg)).png({ palette: true }).toFile("public/samples/practice-drawing.png");

const ROLES: Record<string, string> = { ITEM: "item", "PART NO": "part_number", DESCRIPTION: "description", QTY: "quantity" };
let row = 0;
const answers = tables.map((t, i) => {
  const width = t.widths.reduce((a, b) => a + b, 0);
  const share = (value: number, whole: number) => Math.round((value / whole) * 1000);
  return {
    id: i + 1,
    title: t.title,
    box: {
      left: share(t.x, W), top: share(t.y, H),
      right: share(t.x + width, W), bottom: share(t.y + LINE * (t.rows.length + 1), H),
    },
    columns: t.columns.map((name) => ({ name, role: ROLES[name] ?? "other" })),
    rows: t.rows.map((cells) => ({ id: ++row, cells })),
  };
});
writeFileSync("lib/practice-tables.json", JSON.stringify(answers) + "\n");

for (const name of ["practice-drawing", "pump-parts"])
  await sharp(`public/samples/${name}.png`)
    .flatten({ background: "#fff" })
    .toColourspace("srgb")
    .resize({ width: 336, height: 252, position: "top" })
    .webp({ quality: 82 })
    .toFile(`public/samples/${name}-small.webp`);
