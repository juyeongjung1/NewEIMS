import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const toolsDir = dirname(fileURLToPath(import.meta.url));
const root = join(toolsDir, "..");
const temporary = join(root, "tmp", "pdfs", "common-guide");
const output = join(root, "output", "pdf", "EIMS_Comprehensive_Exercise_Guide.pdf");
mkdirSync(temporary, { recursive: true });
mkdirSync(dirname(output), { recursive: true });
const html = join(temporary, "guide.html");
execFileSync("pandoc", [
  join(root, "EIMS_Comprehensive_Exercise_Guide.md"), "--from=gfm", "--to=html5",
  "--standalone", "--metadata", "pagetitle=EIMS アプリ総合演習ガイド",
  "--metadata", "lang=ja-JP", "--css", pathToFileURL(join(toolsDir, "common-guide.css")).href,
  "--output", html,
], { cwd: root, stdio: "inherit" });
writeFileSync(html, readFileSync(html, "utf8").replace("<head>",
  `<head><base href="${pathToFileURL(root + "/").href}">`));
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
  await page.goto(pathToFileURL(html).href);
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => {
    for (const title of document.querySelectorAll(".note > .title")) {
      title.textContent = "補足";
    }
    for (const divider of document.querySelectorAll('div[style*="page-break-before"]')) {
      if (divider.textContent.trim() || divider.children.length) continue;
      let next = divider.nextElementSibling;
      while (next && (next.tagName === "HR" || (next.tagName === "P" && !next.textContent.trim()))) {
        const following = next.nextElementSibling;
        if (next.tagName === "HR") next.remove();
        next = following;
      }
      if (next) next.style.breakBefore = "page";
      divider.remove();
    }
    // 空のアンカーが改ページ直前に残らないよう、目次のリンク先を見出しにする。
    for (const anchor of document.querySelectorAll('p > a[id^="section-"]')) {
      const paragraph = anchor.parentElement;
      const heading = paragraph.nextElementSibling;
      if (heading?.matches("h2, h3, h4")) {
        heading.id = anchor.id;
        paragraph.remove();
      }
    }
    for (const paragraph of document.querySelectorAll("p:has(>img)")) {
      const content = document.createDocumentFragment();
      let text = document.createElement("p");
      for (const child of [...paragraph.childNodes]) {
        if (child.nodeName === "IMG") {
          if (text.textContent.trim()) content.append(text);
          const figure = document.createElement("figure");
          const caption = document.createElement("figcaption");
          caption.textContent = child.alt;
          figure.append(child, caption);
          content.append(figure);
          text = document.createElement("p");
        } else text.append(child);
      }
      if (text.textContent.trim()) content.append(text);
      content.firstElementChild.style.breakBefore = paragraph.style.breakBefore;
      paragraph.replaceWith(content);
    }
    for (const block of document.querySelectorAll("pre.mermaid")) {
      const diagram = document.createElement("div");
      diagram.className = "mermaid";
      diagram.textContent = block.textContent;
      block.replaceWith(diagram);
    }
  });
  const require = createRequire(import.meta.url);
  await page.addScriptTag({ path: require.resolve("mermaid/dist/mermaid.min.js") });
  await page.evaluate(async () => {
    mermaid.initialize({ startOnLoad: false, securityLevel: "loose", theme: "base",
      fontFamily: getComputedStyle(document.body).fontFamily,
      themeVariables: {
        primaryColor: "#fff1ec", primaryBorderColor: "#e94b22", primaryTextColor: "#232323",
        secondaryColor: "#fff8f5", tertiaryColor: "#fffaf7", lineColor: "#66534e",
        clusterBkg: "#fffaf7", clusterBorder: "#ead8d2", edgeLabelBackground: "#ffffff",
        actorBkg: "#fff1ec", actorBorder: "#e94b22", actorTextColor: "#562313",
        actorLineColor: "#aa948e", labelBoxBorderColor: "#b9361c",
        noteBkgColor: "#fff1ec", noteBorderColor: "#e94b22", noteTextColor: "#562313",
      },
      flowchart: { htmlLabels: true, wrappingWidth: 270 },
      sequence: { useMaxWidth: true, width: 190, height: 66, actorMargin: 32, diagramMarginX: 24,
        messageMargin: 23, messageFontSize: 17,
        labelBoxWidth: 40, wrapPadding: 6, boxMargin: 6, boxTextMargin: 6 } });
    await mermaid.run({ querySelector: ".mermaid" });
    await document.fonts.ready;
  });
  await page.evaluate(() => {
    for (const svg of document.querySelectorAll(".mermaid svg")) {
      const diagram = svg.parentElement;
      const viewBox = svg.viewBox.baseVal;
      if (viewBox.width > 1250) diagram.classList.add("wide-diagram");
      // シーケンス図の縦線をまたぐメッセージと分岐条件に白い背景を付ける。
      const lifelines = Array.from(svg.querySelectorAll("line.actor-line"), line => line.x1.baseVal.value);
      for (const label of svg.querySelectorAll("text.messageText, text.loopText")) {
        // 丸数字を付けた処理は、対応する解説の番号と同じ色で示す。
        if (/^[①-⑨]/u.test(label.textContent.trim())) label.style.setProperty("fill", "var(--brand-dark)", "important");
        const { x, y, width, height } = label.getBBox();
        if (lifelines.some(line => x <= line && line <= x + width)) {
          label.insertAdjacentHTML("beforebegin", `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="white"/>`);
        }
      }
      // 図の見出しと説明も同じ用紙に載せ、横長の図の前後に本文だけのページを作らない。
      while (diagram.previousElementSibling?.matches("h2, h3, h4, p")) {
        const element = diagram.previousElementSibling;
        diagram.prepend(element);
        if (element.style.breakBefore === "page") {
          element.style.breakBefore = "auto";
          diagram.style.breakBefore = "page";
          break;
        }
      }
      if (diagram.nextElementSibling?.matches("p")) diagram.append(diagram.nextElementSibling);
      // クラス図とシーケンス図に続く番号付きの解説を図の隣に置く。
      if (diagram.nextElementSibling?.matches("ol")) {
        diagram.classList.add("wide-diagram", "diagram-guide");
        diagram.append(diagram.nextElementSibling);
      }
    }
  });
  const failedImages = await page.locator("img").evaluateAll(images =>
    images.filter(image => !image.complete || image.naturalWidth === 0).map(image => image.src));
  if (failedImages.length) throw new Error(`画像の読み込み失敗: ${failedImages.join(", ")}`);
  const figures = await page.locator(".mermaid svg").count();
  const diagnostics = await page.locator(".mermaid svg").evaluateAll(figures => figures.map((svg, i) => ({
    number: i + 1, viewBox: svg.getAttribute("viewBox"), width: svg.getBoundingClientRect().width,
    height: svg.getBoundingClientRect().height,
  })));
  writeFileSync(join(temporary, "diagrams.json"), JSON.stringify(diagnostics, null, 2));
  const pdfOptions = { format: "A4", printBackground: true, preferCSSPageSize: true, outline: true, tagged: true };
  await page.pdf({ ...pdfOptions, path: output });
  console.log(`共通仕様PDFを生成しました。図: ${figures}件、出力: ${output}`);

  // 講義用の抜粋には早見表で選んだ版の図と解説だけを載せる。共通の操作は両版で同じ図を使う。
  const guide = await page.evaluateHandle(() => document.body);
  for (const edition of ["正常系", "完成版"]) {
    await page.evaluate(({ guide, edition }) => {
      const body = document.createElement("body");
      const complete = edition === "完成版";
      document.title = `EIMS シーケンス図（${edition}）`;
      let pageNumber = 0;
      for (const chapter of ["section-8", "section-11"]) {
        const source = guide.querySelector(`#${chapter}`);
        const title = source.cloneNode(true);
        title.append(`　${edition}`);
        const intro = document.createElement("p");
        intro.textContent = complete
          ? "青い「完成版」の図では、正常系に分岐を加えた。右の解説で、処理が止まる条件や戻り先を確認しよう。「共通」の図は正常系と同じ手順である。"
          : "表のリンクから図を開き、矢印の丸数字と右の解説を順に照らし合わせよう。入力チェックがある操作では、すべての項目がチェックを通過した場合を追う。";
        const original = guide.querySelector(`#${chapter} ~ table`);
        const table = original.cloneNode(true);
        table.classList.add("sequence-index");
        table.tHead.rows[0].cells[1].textContent = "図を開く";
        table.tHead.rows[0].cells[2].textContent = "ページ";
        body.append(title, source.nextElementSibling.cloneNode(true), intro, table);
        pageNumber++;
        if (chapter === "section-8") {
          const scope = document.createElement("p");
          scope.textContent = "この冊子では、共通ガイドの第8章（分析）と第11章（設計）を抜粋した。両版の同じページを開くと、同じ操作を見比べられる。";
          intro.before(scope);
          if (complete) {
            const reading = original.nextElementSibling;
            body.append(reading.cloneNode(true), reading.nextElementSibling.cloneNode(true));
          }
        }
        const exercise = guide.querySelector(`#${chapter} ~ blockquote`).cloneNode(true);
        if (chapter === "section-8" && !complete) exercise.querySelector("p + p").remove();
        body.append(exercise);
        for (const row of table.tBodies[0].rows) {
          const [normal, full] = row.querySelectorAll("a");
          const diagram = guide.querySelector(normal.hash).closest(".diagram-guide").cloneNode(true);
          if (complete && normal.hash !== full.hash) {
            const expanded = guide.querySelector(full.hash).closest(".diagram-guide");
            for (const part of ["p", "svg", "ol"]) {
              diagram.querySelector(part).replaceWith(expanded.querySelector(part).cloneNode(true));
            }
            diagram.classList.add("with-branches");
            normal.textContent = full.textContent;
          } else {
            diagram.querySelector("p > strong").textContent = complete ? "共通" : "正常系";
          }
          row.cells[2].textContent = ++pageNumber;
          const back = diagram.querySelector("p > a");
          back.setAttribute("href", `#${chapter}`);
          back.textContent = "早見表に戻る";
          body.append(diagram);
        }
      }
      document.body.replaceWith(body);
    }, { guide, edition });
    const path = join(dirname(output), `EIMS_シーケンス図_${edition}.pdf`);
    await page.pdf({ ...pdfOptions, path });
    console.log(`シーケンス図の${edition}を生成しました。出力: ${path}`);
  }
} finally { await browser.close(); }
