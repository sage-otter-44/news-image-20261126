// news-image-20261126: one image summing up Thursday 26 November 2026.
// Drawn from scratch with Node stdlib only: a 5x7 bitmap font, a tiny
// rasteriser, a hand-plotted world map and a minimal PNG encoder.
// Deterministic: no clock, no randomness, no network.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------- palette ----------
const PAPER = [247, 243, 232];
const INK = [26, 26, 26];
const RED = [178, 28, 28];
const RED_DK = [140, 20, 20];
const BLUE = [30, 80, 140];
const SEA = [214, 228, 240];
const LAND = [232, 220, 192];
const LAND_LN = [150, 135, 100];
const GREY = [110, 108, 100];
const GOLD = [176, 132, 30];
const GREEN = [32, 110, 60];
const WHITE = [255, 255, 255];
const CREAM = [250, 246, 236];

// ---------- framebuffer ----------
const px = new Uint8Array(W * H * 3);
function fill(c: number[]) {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0]; px[i * 3 + 1] = c[1]; px[i * 3 + 2] = c[2];
  }
}
function setP(x: number, y: number, c: number[]) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: number[]) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) setP(i, j, c);
}
function hline(x0: number, x1: number, y: number, c: number[]) {
  for (let i = x0; i <= x1; i++) setP(i, y, c);
}
function vline(x: number, y0: number, y1: number, c: number[]) {
  for (let j = y0; j <= y1; j++) setP(x, j, c);
}
function line(x0: number, y0: number, x1: number, y1: number, c: number[]) {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  for (;;) {
    setP(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
function circle(cx: number, cy: number, r: number, c: number[], fillIt: boolean) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = x * x + y * y;
    if (fillIt ? d <= r * r : d <= r * r && d >= (r - 1) * (r - 1)) setP(cx + x, cy + y, c);
  }
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: number[]) {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) setP(cx + x, cy + y, c);
  }
}
function poly(points: [number, number][], c: number[], fillIt: boolean) {
  // stroke the outline; optionally fill with scanline fill
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    line(a[0], a[1], b[0], b[1], c);
  }
  if (!fillIt) return;
  let minY = Infinity, maxY = -Infinity;
  for (const p of points) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(Math.round(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])));
      }
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = xs[k]; x <= xs[k + 1]; x++) setP(x, y, c);
  }
}

// ---------- 5x7 bitmap font (uppercase + digits + punctuation) ----------
const FONT: Record<string, string[]> = {
  A: ["01110","10001","10001","11111","10001","10001","10001"],
  B: ["11110","10001","10001","11110","10001","10001","11110"],
  C: ["01110","10001","10000","10000","10000","10001","01110"],
  D: ["11110","10001","10001","10001","10001","10001","11110"],
  E: ["11111","10000","10000","11110","10000","10000","11111"],
  F: ["11111","10000","10000","11110","10000","10000","10000"],
  G: ["01110","10001","10000","10111","10001","10001","01111"],
  H: ["10001","10001","10001","11111","10001","10001","10001"],
  I: ["01110","00100","00100","00100","00100","00100","01110"],
  J: ["00111","00010","00010","00010","00010","10010","01100"],
  K: ["10001","10010","10100","11000","10100","10010","10001"],
  L: ["10000","10000","10000","10000","10000","10000","11111"],
  M: ["10001","11011","10101","10101","10001","10001","10001"],
  N: ["10001","11001","10101","10011","10001","10001","10001"],
  O: ["01110","10001","10001","10001","10001","10001","01110"],
  P: ["11110","10001","10001","11110","10000","10000","10000"],
  Q: ["01110","10001","10001","10001","10101","10010","01101"],
  R: ["11110","10001","10001","11110","10100","10010","10001"],
  S: ["01111","10000","10000","01110","00001","00001","11110"],
  T: ["11111","00100","00100","00100","00100","00100","00100"],
  U: ["10001","10001","10001","10001","10001","10001","01110"],
  V: ["10001","10001","10001","10001","10001","01010","00100"],
  W: ["10001","10001","10001","10101","10101","10101","01010"],
  X: ["10001","10001","01010","00100","01010","10001","10001"],
  Y: ["10001","10001","01010","00100","00100","00100","00100"],
  Z: ["11111","00001","00010","00100","01000","10000","11111"],
  "0": ["01110","10001","10011","10101","11001","10001","01110"],
  "1": ["00100","01100","00100","00100","00100","00100","01110"],
  "2": ["01110","10001","00001","00110","01000","10000","11111"],
  "3": ["11111","00010","00100","00010","00001","10001","01110"],
  "4": ["00010","00110","01010","10010","11111","00010","00010"],
  "5": ["11111","10000","11110","00001","00001","10001","01110"],
  "6": ["00110","01000","10000","11110","10001","10001","01110"],
  "7": ["11111","00001","00010","00100","01000","01000","01000"],
  "8": ["01110","10001","10001","01110","10001","10001","01110"],
  "9": ["01110","10001","10001","01111","00001","00010","01100"],
  " ": ["00000","00000","00000","00000","00000","00000","00000"],
  ".": ["00000","00000","00000","00000","00000","01100","01100"],
  ",": ["00000","00000","00000","00000","01100","00100","01000"],
  ":": ["00000","01100","01100","00000","01100","01100","00000"],
  ";": ["00000","01100","01100","00000","01100","00100","01000"],
  "!": ["00100","00100","00100","00100","00100","00000","00100"],
  "?": ["01110","10001","00001","00110","00100","00000","00100"],
  "'": ["00100","00100","01000","00000","00000","00000","00000"],
  '"': ["01010","01010","00000","00000","00000","00000","00000"],
  "-": ["00000","00000","00000","01110","00000","00000","00000"],
  "/": ["00001","00010","00010","00100","01000","01000","10000"],
  "(": ["00010","00100","01000","01000","01000","00100","00010"],
  ")": ["01000","00100","00010","00010","00010","00100","01000"],
  "&": ["01100","10010","10100","01000","10101","10010","01101"],
  "%": ["11001","11010","00010","00100","01000","01011","10011"],
  "+": ["00000","00100","00100","11111","00100","00100","00000"],
  "=": ["00000","00000","11111","00000","11111","00000","00000"],
  "$": ["00100","01111","10100","01110","00101","11110","00100"],
  "#": ["01010","01010","11111","01010","11111","01010","01010"],
  "@": ["01110","10001","10111","10101","10110","10000","01110"],
  "*": ["00000","10101","01110","11111","01110","10101","00000"],
  "[": ["01110","01000","01000","01000","01000","01000","01110"],
  "]": ["01110","00010","00010","00010","00010","00010","01110"],
  _: ["00000","00000","00000","00000","00000","00000","11111"],
  "<": ["00010","00100","01000","10000","01000","00100","00010"],
  ">": ["01000","00100","00010","00001","00010","00100","01000"],
};
function textWidth(s: string, sc: number): number {
  return s.length * 6 * sc - sc;
}
function drawText(x: number, y: number, s: string, sc: number, c: number[]) {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] || FONT["?"];
    for (let r = 0; r < 7; r++) {
      const row = g[r];
      for (let col = 0; col < 5; col++) {
        if (row[col] === "1") rect(cx + col * sc, y + r * sc, sc, sc, c);
      }
    }
    cx += 6 * sc;
  }
}
function drawTextC(x: number, y: number, s: string, sc: number, c: number[]) {
  drawText(x - Math.floor(textWidth(s, sc) / 2), y, s, sc, c);
}

// ---------- world map (rough lon/lat outlines, equirectangular) ----------
const MAP_X = 10, MAP_Y = 566, MAP_W = 1004, MAP_H = 188;
function mxy(lon: number, lat: number): [number, number] {
  const x = MAP_X + ((lon + 180) / 360) * MAP_W;
  const y = MAP_Y + ((85 - lat) / 145) * MAP_H;
  return [Math.round(x), Math.round(y)];
}
const CONTINENTS: [number, number][][] = [
  // North America
  [[-168,66],[-165,60],[-158,58],[-152,60],[-140,60],[-135,57],[-130,54],[-125,49],[-124,42],[-120,34],[-114,29],[-110,24],[-105,20],[-97,16],[-94,17],[-90,14],[-86,12],[-83,9],[-80,8],[-79,9],[-77,7],[-80,9],[-82,10],[-84,12],[-86,15],[-88,18],[-90,21],[-91,19],[-96,19],[-97,22],[-97,26],[-93,30],[-89,30],[-84,30],[-81,26],[-80,32],[-76,35],[-74,39],[-70,42],[-68,45],[-65,44],[-60,46],[-55,47],[-53,50],[-56,52],[-60,55],[-64,58],[-68,55],[-72,55],[-75,62],[-78,62],[-85,66],[-90,66],[-95,69],[-110,68],[-125,70],[-135,69],[-145,70],[-155,71],[-165,68]],
  // Greenland
  [[-58,64],[-52,60],[-44,60],[-40,64],[-32,68],[-22,70],[-20,74],[-25,76],[-35,77],[-50,76],[-58,74],[-60,70]],
  // South America
  [[-80,9],[-77,4],[-80,-3],[-81,-6],[-77,-12],[-72,-18],[-70,-23],[-70,-30],[-72,-37],[-73,-44],[-74,-50],[-70,-54],[-66,-55],[-68,-50],[-62,-45],[-58,-38],[-52,-32],[-48,-27],[-41,-23],[-39,-17],[-35,-9],[-35,-6],[-40,-3],[-44,-2],[-50,0],[-53,4],[-58,6],[-62,9],[-68,11],[-72,12],[-75,10]],
  // Africa
  [[-17,15],[-17,21],[-15,27],[-10,29],[-5,35],[0,36],[10,37],[11,34],[15,32],[20,32],[25,31],[30,31],[32,31],[34,28],[35,24],[37,20],[39,15],[41,11],[43,11],[48,11],[51,12],[51,10],[46,5],[42,0],[40,-5],[40,-10],[37,-15],[35,-20],[32,-26],[28,-33],[20,-35],[17,-32],[15,-27],[13,-18],[12,-10],[9,-1],[9,4],[4,6],[-3,5],[-8,5],[-13,8],[-17,12]],
  // Europe
  [[-10,36],[-9,38],[-9,43],[-2,44],[-1,46],[-4,48],[-2,50],[0,51],[2,51],[4,53],[8,55],[8,57],[10,59],[5,60],[5,62],[10,64],[12,66],[18,69],[25,71],[30,70],[32,68],[35,66],[40,66],[42,64],[44,60],[40,58],[35,55],[30,55],[28,55],[24,58],[21,55],[19,54],[15,54],[12,54],[8,54],[5,53],[3,51],[0,50],[-2,49],[-5,48],[-8,46],[-10,43],[-9,38]],
  // UK
  [[-5,50],[-3,53],[-5,56],[-3,58],[-1,57],[0,53],[1,51],[-3,50]],
  // Asia
  [[30,36],[36,36],[36,33],[40,31],[44,29],[48,30],[50,29],[54,26],[57,26],[58,25],[61,25],[62,22],[66,25],[67,24],[70,23],[72,20],[73,16],[75,12],[77,8],[80,10],[80,7],[82,9],[85,10],[88,12],[90,15],[92,16],[94,17],[95,16],[97,15],[98,10],[100,8],[101,6],[103,2],[104,1],[105,3],[108,8],[109,12],[108,15],[106,20],[108,21],[110,20],[112,22],[114,22],[116,23],[118,25],[120,27],[121,28],[122,30],[121,32],[120,35],[122,38],[124,40],[126,40],[128,38],[129,35],[127,34],[126,32],[129,38],[130,42],[132,43],[135,44],[138,46],[140,48],[141,50],[142,52],[141,55],[140,59],[138,60],[135,62],[130,65],[125,68],[120,70],[115,73],[110,74],[105,75],[100,76],[95,75],[90,75],[85,74],[80,73],[75,72],[70,70],[68,68],[65,66],[60,65],[55,65],[50,62],[48,60],[45,58],[42,55],[40,52],[38,50],[35,48],[32,45],[30,42],[28,40],[30,38]],
  // Australia
  [[114,-22],[114,-30],[115,-33],[118,-35],[124,-33],[129,-32],[132,-32],[135,-35],[138,-35],[140,-38],[145,-38],[150,-37],[153,-32],[153,-27],[150,-23],[146,-19],[142,-15],[142,-11],[140,-14],[136,-15],[135,-12],[132,-11],[130,-13],[126,-14],[122,-17],[118,-20]],
  // New Zealand
  [[167,-45],[170,-42],[173,-40],[175,-38],[177,-38],[178,-37],[175,-40],[172,-43],[168,-46]],
  // Japan
  [[130,31],[132,33],[134,34],[136,35],[138,35],[140,36],[141,38],[141,41],[142,43],[144,44],[142,42],[140,39],[139,37],[137,35],[135,34],[133,34],[131,32]],
];

// ---------- stories ----------
// Big 4: [headline, body line 1, body line 2, source, tag]
const BIG: [string, string, string, string, string][] = [
  ["THANKSGIVING UNDER A STORM",
   "AMERICA MARKS THANKSGIVING DAY AS A POWERFUL",
   "STORM HITS THE EAST COAST WITH HEAVY RAIN.",
   "AP", "CONFIRMED"],
  ["MACYS 100TH PARADE POSTPONED",
   "THE 100TH MACYS THANKSGIVING DAY PARADE MOVES",
   "TO SATURDAY IN A FIRST FOR WEATHER. NBC AIRS A RERUN.",
   "AP", "CONFIRMED"],
  ["HOUTHIS STRIKE SAUDI PORTS",
   "HOUTHIS SAY THEY HIT JAZAN AND JEDDAH AFTER THE",
   "SAUDI-LED COALITION STRUCK HODEIDAH PORT.",
   "AFP", "CLAIM"],
  ["INDIA MARKS CONSTITUTION DAY",
   "INDIA CELEBRATES SAMVIDHAN DIWAS. IN GENEVA,",
   "GUKESH AND SINDAROV PLAY GAME 3 OF THE CHESS FINAL.",
   "INDIAN EXPRESS", "CONFIRMED"],
];
// Medium 5-16: [headline, source]
const MED: [string, string][] = [
  ["NOREASTER: NYC BRACES FOR 50-60 MPH GUSTS AND HEAVY RAIN", "NWS / AP"],
  ["HOLIDAY TRAVEL: LONG AIRPORT LINES AS BAD WEATHER BITES", "AP"],
  ["US MARKETS CLOSED FOR THANKSGIVING", "AP"],
  ["ASIA MARKETS SET TO OPEN SLIGHTLY HIGHER ON 26 NOV", "CNBC"],
  ["NFL THANKSGIVING TRIPLE-HEADER KICKS OFF TODAY", "SCHEDULED"],
  ["VANCE DEFENDS NVIDIA CHIEF HUANG AS SCRUTINY GROWS", "AP"],
  ["VANCE SERVES THANKSGIVING DINNER TO TROOPS IN OHIO", "ET / AP"],
  ["TRUMP PARDONS TURKEYS FREEDOM AND FEATHERS", "ET / REUTERS"],
  ["GIULIANI RECEIVES PRESIDENTIAL MEDAL OF FREEDOM", "ET"],
  ["HOUSE HEARS TESTIMONY ON ALLEGED MINNESOTA DAYCARE FRAUD", "ET"],
  ["BADENOCH CONFRONTS PM BURNHAM OVER TIKTOK OUTSIDE NO. 10", "ET"],
  ["UN CHIEF URGES TALKS ON A GLOBAL AI SAFETY FRAMEWORK", "UN / SCOOP"],
];
// List 17-50: [text, source]
const LIST: [string, string][] = [
  ["PIA MOVES UK FLIGHTS TO ITS OWN 777S FROM TODAY", "REUTERS"],
  ["VIRGIN AUSTRALIA GROUND STAFF STRIKE AT FOUR AIRPORTS", "VNN"],
  ["PALM BEACH FERRIES SHUT AS CREWS STRIKE FROM TODAY", "MUA"],
  ["DOW RECOVERS 164 PTS TO 50,182.95 AFTER AI ROUT", "AP / CNBC"],
  ["NBC TO AIR 2025 PARADE RERUN ON THANKSGIVING", "AP"],
  ["THAI EXPORTERS WORRIED BY NEW US TARIFFS", "BANGKOK POST"],
  ["ANUTIN SETS POLICE PRIORITIES FOR 2027", "BANGKOK POST"],
  ["PHUKET TO HOST B1BN MUAY THAI STADIUM", "BANGKOK POST"],
  ["FAO MEETING CALLS FOR ACTION ON FARM MECHANISATION", "FAO / SCOOP"],
  ["AUSTRALIA OPENS INQUIRY INTO ONLINE PEPTIDE PRESCRIBING", "PARLIAMENT"],
  ["AIHW: ALCOHOL-RELATED HARM TO WOMEN SURGES", "AIHW"],
  ["RANCHI POLICE DETAIN PROTESTERS OVER TREE FELLING", "INDIAN EXPRESS"],
  ["INDIA CONDEMNS RIYADH TOWER ATTACK; TWO INDIANS HURT", "INDIAN EXPRESS"],
  ["HASINA ASKS DHAKA TO ARRANGE HER RETURN ON 16 DEC", "INDIAN EXPRESS"],
  ["SOORYAVANSHI HITS 204 OFF 53 BALLS AGAINST UAE", "SELFSTUDYS"],
  ["SUPER 30 FOUNDER ANAND KUMAR HONOURED IN JAPAN", "INDIAN EXPRESS"],
  ["GUKESH-SINDAROV GAME 3 TODAY IN GENEVA", "SELFSTUDYS"],
  ["NATIONAL DOG SHOW MARKS 25TH ANNIVERSARY", "AP"],
  ["KING TIDES FLOOD CALIFORNIA COAST THROUGH THANKSGIVING", "AP"],
  ["INDIA TO ADD 6,000 IIT SEATS IN ROBOTICS, AI, SPACE", "SELFSTUDYS"],
  ["PROTESTERS STORM ALASKA AIRLINES HQ OVER ICE ARRESTS", "ET"],
  ["GAMBLING REFORM ROADMAP RISKS INACTION, TWO YEARS ON", "WESLEY MISSION"],
  ["TRUMP'S 25-POINT SMITHSONIAN OVERHAUL PLAN LEAKS", "ET"],
  ["ECUADOR: US TALKS CENTRED ON OPERATIONS IN ECUADOR", "GOVT"],
  ["ECOWAS APPROVES ROADMAP FOR REGIONAL FORCE BY END-2027", "LAMEDITERRANEE"],
  ["NINE MORE UKRAINIAN, RUSSIAN CHILDREN REUNITED", "MELANIA OFFICE"],
  ["IRAN CLAIMS SHIPS HIT MINES IN HORMUZ, WARNS SHIPPERS", "LAMEDITERRANEE"],
  ["RUSSIAN REFINING AT 20-YEAR LOW AFTER UKRAINE STRIKES", "REPORT"],
  ["UN: WORLD HIV FIGHT UNDER PRESSURE DESPITE PROGRESS", "UN / MANILA TIMES"],
  ["NEWSOM MOCKS TRUMP TURKEY PARDON WITH CASH OR CRYPTO JAB", "ET"],
  ["AUSTRALIA TABLES REPORT ON GENDER EQUALITY AND SECURITY", "PARLIAMENT"],
  ["AUSTRALIA: 33 IDEAS TO STRENGTHEN LOCAL GOVT FUNDING", "PARLIAMENT"],
  ["SYDNEY POLICE ARREST SEVERAL AFTER GUNFIRE REPORTS", "THE WEST"],
  ["WARNING AFTER HIGH-DOSE MDMA TABLETS FOUND AT FESTIVAL", "THE WEST"],
];
// DATE CHECK exclusions: [text, date]
const EXCLUDED: [string, string][] = [
  ["CHEN JINING PROBE ANNOUNCED", "24 NOV"],
  ["BEPICOLOMBO REACHED MERCURY", "21 NOV"],
  ["INDIA-NEPAL PACKAGE", "23 NOV"],
  ["MEGHAN'S FATHER INDICTED", "24 NOV"],
  ["AUSTRALIA-SOLOMON TREATY", "25 NOV"],
  ["SHENZHOU-24 LAUNCHED", "25 NOV"],
  ["BANGLADESH WAGE RISE 36 PCT", "25 NOV"],
  ["COLOMBIA SUPERMARKET SIEGE ENDS", "25 NOV"],
  ["GOLDEN DRAGON DRILLS BEGAN", "25 NOV"],
  ["N. KOREA EXPELS SWISS ENVOY", "25 NOV"],
  ["HUAWEI FOUND GUILTY IN NY", "25 NOV"],
  ["FLIPKART CEO TO STEP DOWN", "25 NOV"],
  ["IPL 2027 REGISTER RELEASED", "25 NOV"],
  ["UN NIGERIA WARNING", "25 NOV"],
];
// Timeline: [UTC time, label line 1, label line 2]
const TIMELINE: [string, string, string][] = [
  ["00:00", "ASIA MARKETS OPEN", "SLIGHTLY HIGHER"],
  ["05:00", "THANKSGIVING DAY", "BEGINS, US EAST"],
  ["13:30", "MACYS PARADE WAS", "DUE TO STEP OFF"],
  ["14:00", "GUKESH-SINDAROV", "GAME 3, GENEVA"],
  ["17:30", "NFL THANKSGIVING", "GAMES KICK OFF"],
  ["21:00", "STORM AT ITS WORST", "OVER NEW YORK"],
];
// Map pins 1-16: [lon, lat, dx, dy]
const PINS: [number, number, number, number][] = [
  [-98, 39, -35, 15],  // 1 Thanksgiving, USA
  [-74, 41, -18, -14], // 2 Macy's, New York
  [44, 15, 0, 0],      // 3 Houthis, Yemen
  [79, 22, 0, 0],      // 4 India
  [-74, 41, 18, -14],  // 5 NYC storm
  [-95, 38, -5, 25],   // 6 US travel
  [-74, 41, -18, 14],  // 7 US markets
  [120, 30, 0, 0],     // 8 Asia markets
  [-88, 38, 3, -15],   // 9 NFL
  [-77, 39, -45, -18], // 10 Vance / Huang, Washington
  [-84, 40, -20, 20],  // 11 Vance, Ohio
  [-77, 39, 45, 18],   // 12 Turkey pardon, Washington
  [-74, 41, 18, 14],   // 13 Giuliani, New York
  [-93, 45, -10, -24], // 14 Minnesota
  [0, 51, 0, 0],       // 15 London
  [-74, 41, 45, -18],  // 16 AI framework, UN HQ New York
];

// ---------- small illustrations ----------
function drawStorm(x: number, y: number) {
  ellipse(x + 40, y + 34, 26, 16, [90, 100, 115]);
  ellipse(x + 58, y + 26, 22, 14, [110, 120, 135]);
  ellipse(x + 24, y + 28, 18, 12, [110, 120, 135]);
  for (let i = 0; i < 4; i++) {
    line(x + 22 + i * 14, y + 56, x + 16 + i * 14, y + 70, BLUE);
  }
  ellipse(x + 62, y + 66, 12, 15, RED);
  line(x + 62, y + 81, x + 62, y + 92, INK);
  rect(x + 52, y + 90, 20, 6, [120, 90, 40]);
}
function drawParade(x: number, y: number) {
  rect(x + 8, y + 78, 84, 6, [90, 85, 75]);
  for (let i = 0; i < 4; i++) rect(x + 16 + i * 20, y + 60, 8, 18, [120, 110, 95]);
  ellipse(x + 50, y + 34, 30, 24, RED);
  ellipse(x + 50, y + 34, 30, 24, RED);
  line(x + 30, y + 22, x + 70, y + 22, WHITE);
  line(x + 26, y + 34, x + 74, y + 34, WHITE);
  line(x + 50, y + 56, x + 42, y + 74, INK);
  line(x + 50, y + 56, x + 58, y + 74, INK);
  ellipse(x + 82, y + 20, 8, 10, BLUE);
}
function drawShip(x: number, y: number) {
  for (let i = 0; i < 3; i++) hline(x + 6, x + 94, y + 82 + i * 3, BLUE);
  poly([[x + 12, y + 62], [x + 88, y + 62], [x + 80, y + 78], [x + 20, y + 78]], [60, 50, 40], true);
  rect(x + 22, y + 44, 16, 18, RED);
  rect(x + 42, y + 44, 16, 18, GOLD);
  rect(x + 62, y + 44, 16, 18, BLUE);
  rect(x + 70, y + 28, 6, 16, INK);
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 * Math.PI) / 180;
    line(x + 88, y + 22, Math.round(x + 88 + Math.cos(a) * 10), Math.round(y + 22 + Math.sin(a) * 10), GOLD);
  }
  circle(x + 88, y + 22, 3, GOLD, true);
}
function drawChess(x: number, y: number) {
  rect(x + 9, y + 9, 82, 82, INK);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if ((r + c) % 2 === 1) rect(x + 10 + c * 10, y + 10 + r * 10, 10, 10, WHITE);
  }
  circle(x + 35, y + 35, 7, RED, true);
  circle(x + 65, y + 65, 7, BLUE, true);
  circle(x + 65, y + 25, 5, GOLD, true);
}
const BIG_ART = [drawStorm, drawParade, drawShip, drawChess];

function drawIcon(n: number, x: number, y: number) {
  // 20x20 simple icons for medium stories
  const kinds = ["cloud", "plane", "chart", "globe", "ball", "chip", "turkey", "bird", "medal", "gavel", "phone", "robot"];
  const k = kinds[n % kinds.length];
  if (k === "cloud") {
    ellipse(x + 8, y + 10, 6, 4, GREY); ellipse(x + 13, y + 8, 5, 4, GREY);
    line(x + 5, y + 16, x + 3, y + 19, BLUE); line(x + 11, y + 16, x + 9, y + 19, BLUE);
  } else if (k === "plane") {
    poly([[x + 2, y + 12], [x + 18, y + 6], [x + 14, y + 12], [x + 10, y + 16]], BLUE, true);
    line(x + 2, y + 12, x + 18, y + 12, BLUE);
  } else if (k === "chart") {
    rect(x + 3, y + 12, 3, 6, GREEN); rect(x + 8, y + 8, 3, 10, GREEN); rect(x + 13, y + 4, 3, 14, GREEN);
  } else if (k === "globe") {
    circle(x + 10, y + 10, 8, BLUE, false); ellipse(x + 10, y + 10, 4, 8, BLUE);
    hline(x + 2, x + 18, y + 10, BLUE);
  } else if (k === "ball") {
    circle(x + 10, y + 10, 8, [120, 70, 20], false);
    line(x + 4, y + 6, x + 16, y + 14, [120, 70, 20]);
    line(x + 16, y + 6, x + 4, y + 14, [120, 70, 20]);
  } else if (k === "chip") {
    rect(x + 6, y + 6, 8, 8, INK);
    rect(x + 8, y + 8, 4, 4, GOLD);
    hline(x + 4, x + 16, y + 4, INK); hline(x + 4, x + 16, y + 16, INK);
    vline(x + 4, y + 4, y + 16, INK); vline(x + 16, y + 4, y + 16, INK);
  } else if (k === "turkey") {
    ellipse(x + 10, y + 11, 6, 7, [150, 100, 50]);
    circle(x + 10, y + 4, 3, [150, 100, 50], true);
    ellipse(x + 10, y + 16, 8, 3, [120, 80, 40]);
  } else if (k === "bird") {
    ellipse(x + 10, y + 10, 8, 4, BLUE);
    circle(x + 16, y + 8, 3, BLUE, true);
    poly([[x + 4, y + 8], [x + 10, y + 4], [x + 10, y + 10]], BLUE, true);
  } else if (k === "medal") {
    circle(x + 10, y + 12, 6, GOLD, true);
    line(x + 6, y + 7, x + 4, y + 2, RED); line(x + 14, y + 7, x + 16, y + 2, RED);
  } else if (k === "gavel") {
    rect(x + 4, y + 5, 12, 4, [90, 60, 30]);
    line(x + 10, y + 9, x + 14, y + 17, [90, 60, 30]);
    hline(x + 4, x + 18, y + 18, INK);
  } else if (k === "phone") {
    rect(x + 6, y + 2, 8, 16, INK); rect(x + 8, y + 4, 4, 10, PAPER);
  } else {
    rect(x + 5, y + 6, 10, 10, BLUE);
    circle(x + 8, y + 9, 1, WHITE, true); circle(x + 12, y + 9, 1, WHITE, true);
    line(x + 10, y + 6, x + 10, y + 2, BLUE);
  }
}

// ---------- PNG encoder ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, "ascii");
  data.copy(out, 8);
  const crc = crc32(Buffer.concat([Buffer.from(type, "ascii"), data]));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}
function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- layout ----------
function draw() {
  fill(PAPER);
  // masthead
  rect(0, 0, W, 4, RED);
  drawTextC(512, 10, "THE WORLD IN ONE DAY", 4, INK);
  drawTextC(512, 44, "THURSDAY 26 NOVEMBER 2026", 2, RED_DK);
  drawTextC(512, 64, "50 STORIES - 7 REGIONS - 16 FIELDS", 2, INK);
  hline(10, 1013, 84, INK);
  // timeline
  const slotW = Math.floor((W - 20) / 6);
  for (let i = 0; i < 6; i++) {
    const x = 10 + i * slotW;
    if (i > 0) vline(x, 92, 136, GREY);
    drawText(x + 8, 92, TIMELINE[i][0] + " UTC", 1, BLUE);
    drawText(x + 8, 106, TIMELINE[i][1], 1, INK);
    drawText(x + 8, 118, TIMELINE[i][2], 1, INK);
  }
  hline(10, 1013, 140, INK);
  // big 4: 2x2 grid
  for (let i = 0; i < 4; i++) {
    const cx = (i % 2) * 512, cy = 144 + Math.floor(i / 2) * 120;
    rect(cx + 6, cy, 500, 116, CREAM);
    rect(cx + 6, cy, 500, 116, INK); // border redraw below via lines
    rect(cx + 7, cy + 1, 498, 114, CREAM);
    BIG_ART[i](cx + 14, cy + 10);
    const tx = cx + 124;
    const tag = BIG[i][4];
    rect(tx, cy + 8, tag === "CLAIM" ? 46 : 76, 12, tag === "CLAIM" ? GOLD : GREEN);
    drawText(tx + 4, cy + 10, tag, 1, WHITE);
    drawText(tx, cy + 26, BIG[i][0], 2, INK);
    drawText(tx, cy + 48, BIG[i][1], 1, INK);
    drawText(tx, cy + 60, BIG[i][2], 1, INK);
    drawText(tx, cy + 82, "- " + BIG[i][3], 1, GREY);
    drawText(tx, cy + 96, "STORY " + (i + 1), 1, RED_DK);
  }
  hline(10, 1013, 388, INK);
  drawText(14, 396, "MORE OF THE DAY - STORIES 5 TO 16", 1, RED_DK);
  // medium 12
  for (let i = 0; i < 12; i++) {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 10 + col * 512, y = 412 + row * 28;
    drawIcon(i, x, y + 2);
    drawText(x + 26, y + 2, (5 + i) + ". " + MED[i][0], 1, INK);
    drawText(x + 26, y + 14, "- " + MED[i][1], 1, GREY);
  }
  hline(10, 1013, 584, INK);
  // map
  drawText(14, 592, "WHERE IT HAPPENED - STORIES 1 TO 16", 1, RED_DK);
  rect(MAP_X - 2, MAP_Y - 2, MAP_W + 4, MAP_H + 4, INK);
  rect(MAP_X, MAP_Y, MAP_W, MAP_H, SEA);
  for (const cont of CONTINENTS) {
    const pts = cont.map(([lo, la]) => mxy(lo, la));
    poly(pts, LAND_LN, true);
    // fill land colour first, then outline
  }
  // re-fill continents in land colour with outline
  for (const cont of CONTINENTS) {
    const pts = cont.map(([lo, la]) => mxy(lo, la));
    poly(pts, LAND, true);
    poly(pts, LAND_LN, false);
  }
  drawText(MAP_X + 8, MAP_Y + 6, "NORTH AMERICA", 1, GREY);
  drawText(MAP_X + 470, MAP_Y + 6, "EUROPE", 1, GREY);
  drawText(MAP_X + 560, MAP_Y + 6, "ASIA", 1, GREY);
  drawText(MAP_X + 300, MAP_Y + 150, "AFRICA", 1, GREY);
  drawText(MAP_X + 855, MAP_Y + 14, "AUSTRALIA", 1, GREY);
  for (let i = 0; i < 16; i++) {
    const [lo, la, dx, dy] = PINS[i];
    const [pxx, pyy] = mxy(lo, la);
    const x = pxx + dx, y = pyy + dy;
    circle(x, y, 8, RED, true);
    circle(x, y, 8, WHITE, false);
    const label = String(i + 1);
    drawText(x - (label.length === 1 ? 3 : 6), y - 3, label, 1, WHITE);
  }
  hline(10, 1013, 760, INK);
  // list 17-50
  drawText(14, 768, "THE REST OF THE DAY - STORIES 17 TO 50", 1, RED_DK);
  for (let i = 0; i < 34; i++) {
    const col = Math.floor(i / 17), row = i % 17;
    const x = 10 + col * 512, y = 784 + row * 9;
    drawText(x, y, (17 + i) + ". " + LIST[i][0] + " - " + LIST[i][1], 1, INK);
  }
  hline(10, 1013, 940, INK);
  // date check
  drawText(14, 948, "DATE CHECK: LEFT OUT - IT HAPPENED BEFORE TODAY. NOT YET: NFL RESULTS, MACYS PARADE SAT, BLACK FRIDAY FRI", 1, RED_DK);
  for (let i = 0; i < 14; i++) {
    const col = Math.floor(i / 7), row = i % 7;
    const x = 14 + col * 512, y = 960 + row * 8;
    drawText(x, y, "X " + EXCLUDED[i][0] + " - " + EXCLUDED[i][1], 1, GREY);
  }
}

function main() {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  draw();
  const png = encodePNG();
  fs.writeFileSync(path.join(outDir, "entry.png"), png);
}

main();
