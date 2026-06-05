import { C, slides, addBg, addTitle, card, pill, arrow, metric, speaker } from "./shared.mjs";

function wheels(slide, ctx, x, y, scale = 1, color = C.red) {
  ctx.addShape(slide, { geometry: "ellipse", x, y, w: 42 * scale, h: 42 * scale, fill: color });
  ctx.addShape(slide, { geometry: "ellipse", x: x + 150 * scale, y, w: 42 * scale, h: 42 * scale, fill: color });
  ctx.addShape(slide, { x: x + 16 * scale, y: y - 36 * scale, w: 164 * scale, h: 38 * scale, fill: color });
  ctx.addShape(slide, { geometry: "parallelogram", x: x + 54 * scale, y: y - 82 * scale, w: 88 * scale, h: 48 * scale, fill: color });
}

function hero(slide, ctx) {
  wheels(slide, ctx, 820, 398, 1.65, C.red);
  ctx.addShape(slide, { x: 740, y: 480, w: 420, h: 3, fill: "#706B61" });
  ctx.addText(slide, { text: "100店舗・全国展開は\n目的ではなく、手段。", x: 735, y: 170, w: 430, h: 128, fontSize: 36, bold: true, color: C.white, typeface: "Yu Gothic" });
  ctx.addText(slide, { text: "流通を透明にし、売り手と買い手の不利益をなくす。", x: 742, y: 312, w: 370, h: 60, fontSize: 20, color: "#EEEAE2", typeface: "Yu Gothic" });
}

function current(slide, ctx) {
  metric(slide, ctx, 690, 175, "60億", "年商約", C.red);
  metric(slide, ctx, 890, 175, "15", "拠点", C.blue);
  metric(slide, ctx, 1090, 175, "100", "目標店舗", C.green);
  const items = ["買取", "販売", "整備", "板金塗装", "陸送", "保険"];
  items.forEach((t, i) => card(slide, ctx, 690 + (i % 3) * 170, 320 + Math.floor(i / 3) * 92, 146, 64, t, "インフラ機能", { bodySize: 12, accent: [C.red, C.blue, C.green, C.gold, C.red2, C.gray][i] }));
}

function pain(slide, ctx) {
  card(slide, ctx, 660, 145, 180, 270, "売り手", "適正価格が分からない\nもっと高く売れる可能性\n業者との情報格差", { accent: C.red });
  card(slide, ctx, 870, 145, 180, 270, "買い手", "もっと安く買える可能性\n車両状態が不透明\n保証や品質に不安", { accent: C.blue });
  card(slide, ctx, 1080, 145, 140, 270, "業界", "流通コストが高い\n情報格差が大きい\n流動性が低い", { accent: C.green, bodySize: 14 });
  ctx.addText(slide, { text: "同じ1台なのに、\n売り手も買い手も\n納得しきれない。", x: 755, y: 462, w: 360, h: 92, fontSize: 28, bold: true, color: C.ink, align: "center", typeface: "Yu Gothic" });
}

function latent(slide, ctx) {
  ctx.addShape(slide, { x: 690, y: 185, w: 490, h: 60, fill: "#E7E1D5" });
  ctx.addShape(slide, { x: 690, y: 325, w: 490, h: 60, fill: "#E7E1D5" });
  ctx.addShape(slide, { x: 810, y: 248, w: 250, h: 74, fill: C.red });
  ctx.addText(slide, { text: "売りたいが、まだ売っていない人", x: 710, y: 203, w: 450, h: 28, fontSize: 20, bold: true, color: C.ink, align: "center", typeface: "Yu Gothic" });
  ctx.addText(slide, { text: "買いたいが、まだ買っていない人", x: 710, y: 343, w: 450, h: 28, fontSize: 20, bold: true, color: C.ink, align: "center", typeface: "Yu Gothic" });
  ctx.addText(slide, { text: "価格と信頼のギャップ", x: 810, y: 274, w: 250, h: 28, fontSize: 20, bold: true, color: C.white, align: "center", typeface: "Yu Gothic" });
  arrow(slide, ctx, 930, 245, 930, 320, C.red);
}

function notC2C(slide, ctx) {
  pill(slide, ctx, 700, 180, 150, "売り手", C.red);
  pill(slide, ctx, 1030, 180, 150, "買い手", C.blue);
  ctx.addShape(slide, { x: 850, y: 255, w: 180, h: 110, fill: C.ink });
  ctx.addText(slide, { text: "Tauros", x: 850, y: 292, w: 180, h: 36, fontSize: 28, bold: true, color: C.white, align: "center", typeface: "Aptos Display" });
  arrow(slide, ctx, 780, 250, 850, 305, C.red);
  arrow(slide, ctx, 1030, 305, 1100, 250, C.blue);
  card(slide, ctx, 720, 420, 400, 92, "単なる個人売買との違い", "価格・品質・手続き・保証・責任を、Taurosが取引基盤として支える。", { accent: C.gold });
}

function oneStop(slide, ctx) {
  const labels = ["査定", "価格発見", "車両検査", "保証", "名義変更", "決済", "陸送", "整備", "車検", "保険"];
  labels.forEach((t, i) => {
    const angle = (i / labels.length) * Math.PI * 2 - Math.PI / 2;
    const x = 940 + Math.cos(angle) * 210;
    const y = 340 + Math.sin(angle) * 155;
    pill(slide, ctx, x - 55, y - 17, 110, t, i % 2 ? C.blue : C.red);
  });
  ctx.addShape(slide, { geometry: "ellipse", x: 840, y: 265, w: 200, h: 150, fill: C.ink });
  ctx.addText(slide, { text: "安心して\n取引できる", x: 865, y: 309, w: 150, h: 60, fontSize: 25, bold: true, color: C.white, align: "center", typeface: "Yu Gothic" });
}

function flywheel(slide, ctx) {
  const steps = [["流通コスト低下", C.red], ["売り手が増える", C.blue], ["買い手が増える", C.green], ["市場が活性化", C.gold]];
  steps.forEach(([t, color], i) => {
    const pos = [[850,145],[1060,285],[850,425],[640,285]][i];
    ctx.addShape(slide, { geometry: "ellipse", x: pos[0], y: pos[1], w: 170, h: 90, fill: color });
    ctx.addText(slide, { text: t, x: pos[0] + 12, y: pos[1] + 30, w: 146, h: 28, fontSize: 18, bold: true, color: C.white, align: "center", typeface: "Yu Gothic" });
  });
  arrow(slide, ctx, 1008, 205, 1065, 320, C.gray);
  arrow(slide, ctx, 1060, 388, 995, 450, C.gray);
  arrow(slide, ctx, 840, 455, 752, 365, C.gray);
  arrow(slide, ctx, 735, 283, 848, 200, C.gray);
}

function difference(slide, ctx) {
  card(slide, ctx, 660, 150, 245, 300, "既存モデルの詰まり", "売り手集客中心\n買い手不足\n責任問題\n保証問題\n名義変更問題", { accent: C.gray });
  card(slide, ctx, 970, 150, 245, 300, "Taurosが先に解く", "買い手集客\n保証\n名義変更\n決済\n陸送", { accent: C.red });
  arrow(slide, ctx, 905, 300, 970, 300, C.red);
  ctx.addText(slide, { text: "安心して買えるから、\n安心して売れる市場になる。", x: 735, y: 500, w: 420, h: 70, fontSize: 26, bold: true, color: C.ink, align: "center", typeface: "Yu Gothic" });
}

function roadmap(slide, ctx) {
  const stages = ["中古車買取販売会社", "全国買取網", "全国販売網", "関連サービス全国展開", "中古車流通インフラ", "グローバルPF"];
  stages.forEach((t, i) => {
    const x = 650 + i * 95;
    const h = 70 + i * 28;
    ctx.addShape(slide, { x, y: 520 - h, w: 78, h, fill: [C.gray, C.red, C.blue, C.green, C.gold, C.ink][i] });
    ctx.addText(slide, { text: `${i + 1}`, x, y: 528 - h, w: 78, h: 24, fontSize: 16, bold: true, color: C.white, align: "center" });
    ctx.addText(slide, { text: t, x: x - 8, y: 540, w: 94, h: 48, fontSize: 12, bold: true, color: C.ink, align: "center", typeface: "Yu Gothic" });
  });
  ctx.addText(slide, { text: "今日の延長線上に、世界への流通がある。", x: 700, y: 160, w: 430, h: 40, fontSize: 26, bold: true, color: C.ink, align: "center", typeface: "Yu Gothic" });
}

function network(slide, ctx) {
  const nodes = [[760,200,"関東"],[1040,205,"関西"],[900,330,"中部"],[720,450,"九州"],[1110,450,"東北"]];
  nodes.forEach(([x,y,t], i) => {
    ctx.addShape(slide, { geometry: "ellipse", x, y, w: 92, h: 92, fill: i < 2 ? C.red : C.white, line: ctx.line(i < 2 ? C.red : C.line, 2) });
    ctx.addText(slide, { text: t, x, y: y + 32, w: 92, h: 24, fontSize: 17, bold: true, color: i < 2 ? C.white : C.ink, align: "center", typeface: "Yu Gothic" });
  });
  arrow(slide, ctx, 840, 245, 1040, 245, C.gray);
  arrow(slide, ctx, 805, 285, 920, 340, C.gray);
  arrow(slide, ctx, 1035, 285, 955, 340, C.gray);
  arrow(slide, ctx, 900, 395, 770, 455, C.gray);
  arrow(slide, ctx, 970, 395, 1110, 455, C.gray);
  ctx.addText(slide, { text: "点ではなく、面で支える", x: 795, y: 548, w: 360, h: 34, fontSize: 24, bold: true, color: C.ink, align: "center", typeface: "Yu Gothic" });
}

function org(slide, ctx) {
  ctx.addShape(slide, { geometry: "ellipse", x: 860, y: 250, w: 170, h: 120, fill: C.ink });
  ctx.addText(slide, { text: "顧客体験", x: 860, y: 294, w: 170, h: 32, fontSize: 24, bold: true, color: C.white, align: "center", typeface: "Yu Gothic" });
  ["買取","販売","整備","板金","陸送","保険","管理"].forEach((t, i) => {
    const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
    const x = 945 + Math.cos(a) * 230;
    const y = 310 + Math.sin(a) * 165;
    pill(slide, ctx, x - 50, y - 17, 100, t, [C.red,C.blue,C.green,C.gold,C.red2,C.gray,C.ink][i]);
  });
}

function behavior(slide, ctx) {
  const b = ["正確な査定", "誠実な説明", "速い手続き", "品質への責任", "約束を守る納車"];
  b.forEach((t, i) => card(slide, ctx, 660, 145 + i * 78, 520, 56, `${String(i + 1).padStart(2, "0")}  ${t}`, "この積み重ねが、Taurosの信頼を作る。", { titleSize: 18, bodySize: 12, accent: [C.red,C.blue,C.green,C.gold,C.ink][i] }));
}

function destination(slide, ctx) {
  card(slide, ctx, 690, 170, 160, 250, "売り手", "もっと納得して売れる", { accent: C.red });
  card(slide, ctx, 860, 170, 160, 250, "買い手", "もっと安心して買える", { accent: C.blue });
  card(slide, ctx, 1030, 170, 160, 250, "社会", "良い車が正しく流通する", { accent: C.green });
  ctx.addText(slide, { text: "日本一透明で信頼される\n中古車流通インフラ", x: 705, y: 482, w: 470, h: 72, fontSize: 29, bold: true, color: C.ink, align: "center", typeface: "Yu Gothic" });
}

function closing(slide, ctx) {
  ctx.addText(slide, { text: "信頼の総量を、大きくする。", x: 675, y: 205, w: 520, h: 58, fontSize: 38, bold: true, color: C.red, align: "center", typeface: "Yu Gothic" });
  ctx.addText(slide, { text: "次の一台。次の一人。次の一拠点。\nその積み重ねが、Tauros Japanの未来を作る。", x: 700, y: 310, w: 470, h: 90, fontSize: 25, bold: true, color: C.white, align: "center", typeface: "Yu Gothic" });
  wheels(slide, ctx, 830, 510, 1.1, C.red);
}

const renderers = { hero, current, pain, latent, "not-c2c": notC2C, "one-stop": oneStop, flywheel, difference, roadmap, network, org, behavior, destination, closing };

export async function renderTaurosSlide(presentation, ctx, n) {
  const s = slides[n - 1];
  const dark = n === 1 || n === 14;
  const slide = presentation.slides.add();
  addBg(slide, ctx, dark);
  addTitle(slide, ctx, s, dark);
  renderers[s.diagram](slide, ctx);
  speaker(slide, `タイトル: ${s.title}\n\n本文: ${s.lead}\n\n図解イメージ: ${s.diagram}\n\n説明内容: ${s.notes}`);
  return slide;
}
