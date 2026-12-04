/* Bitta gazeta sonini gazeta kōrinişida (2 ustunli) PDF qiladi. jsPDF bilan brauzerda işlaydi. */
(function (root) {
  const PW = 210, PH = 297, M = 14, GAP = 6, CW = (PW - 2 * M - GAP) / 2, FULL = PW - 2 * M;
  const BOT = PH - M - 4;
  const GREEN = [10, 77, 60], INK = [20, 24, 31], MUT = [105, 115, 110], LINE = [190, 196, 192];
  const MN = ["Yanvar","Fevral","Mart","Aprel","May","Iyun","Iyul","Avgust","Sentabr","Oktabr","Noyabr","Dekabr"];
  const fmt = d => { const [y, m, k] = d.split("-"); return `${+k}-${MN[+m - 1]}, ${y}`; };
  const mm = pt => pt * 0.3528;                 // pt → mm
  const lh = pt => mm(pt) * 1.3;                // qator balandligi (mm)

  function build(jsPDF, o) {
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    doc.addFileToVFS("LibSerif-Regular.ttf", o.fonts.regular); doc.addFont("LibSerif-Regular.ttf", "LibSerif", "normal");
    doc.addFileToVFS("LibSerif-Bold.ttf", o.fonts.bold);       doc.addFont("LibSerif-Bold.ttf", "LibSerif", "bold");
    const T = (size, style = "normal", color = INK) => { doc.setFont("LibSerif", style); doc.setFontSize(size); doc.setTextColor(...color); };
    const iss = o.issue, arts = iss.articles;
    const used2 = {};                           // qaysi sahifada 2-ustun işlatilgan
    let col = 0, y = 0, colTop = 0;
    const X = () => M + col * (CW + GAP);
    const put = (txt, x, size) => { doc.text(txt, x, y + mm(size) * 0.82); y += lh(size); };
    const img = (im, x, w, maxH) => {             // rasm: nisbatni saqlab siḡdiradi
      const ar = im.h / im.w; let h = w * ar, ww = w;
      if (h > maxH) { h = maxH; ww = h / ar; }
      return { h, ww, x: x + (w - ww) / 2 };
    };

    function newColumn() {
      if (col === 0) { col = 1; y = colTop; used2[doc.getNumberOfPages()] = true; }
      else { doc.addPage(); col = 0; colTop = M + 7; y = colTop; }
    }
    const need = h => { if (y + h > BOT) newColumn(); };

    /* ---- Sarlavha qismi (masthead) ---- */
    let my = M;
    if (o.logo) doc.addImage(o.logo.data, "JPEG", M, my, 22, 22, undefined, "FAST");
    T(32, "bold"); doc.text("NAVQIRON NARPAY", PW / 2 + 8, my + 11, { align: "center" });
    T(10, "normal", MUT); doc.text("Tuman jamoatçilik gazetasi", PW / 2 + 8, my + 18, { align: "center" });
    doc.setDrawColor(...INK); doc.setLineWidth(0.8); doc.line(M, my + 25, PW - M, my + 25);
    doc.setLineWidth(0.2); doc.line(M, my + 26.4, PW - M, my + 26.4);
    T(10.5, "bold"); doc.text(`№ ${iss.number}`, M, my + 32);
    doc.text(fmt(iss.date), PW - M, my + 32, { align: "right" });
    doc.setLineWidth(0.2); doc.line(M, my + 34.5, PW - M, my + 34.5);
    y = my + 40; colTop = y;

    const rubric = (r, x) => { T(7.5, "bold", GREEN); put(String(r).toUpperCase(), x, 7.5); };
    const titleLines = (text, size, width) => { T(size, "bold"); return doc.splitTextToSize(text, width); };

    function body(a) {
      for (const par of String(a.content).split(/\n\s*\n/)) {
        T(9.6);
        const ls = doc.splitTextToSize(par.replace(/\s+/g, " ").trim(), CW);
        for (const l of ls) { need(lh(9.6)); T(9.6); put(l, X(), 9.6); }
        y += 1.6;
      }
    }

    /* ---- 1-maqola: butun kenglikda ---- */
    arts.forEach((a, i) => {
      if (i === 0) {
        rubric(a.rubric, M);
        const tl = titleLines(a.title, 25, FULL);
        for (const l of tl) { T(25, "bold"); put(l, M, 25); }
        y += 2;
        const im = o.images[a.id];
        if (im) { const r = img(im, M, FULL, 84); doc.addImage(im.data, "JPEG", r.x, y, r.ww, r.h, undefined, "FAST"); y += r.h + 4; }
        colTop = y; col = 0;
        body(a); y += 4;
        return;
      }
      /* ---- Qolgan maqolalar: ustunlarda ---- */
      const tl = titleLines(a.title, 13.5, CW);
      const im = o.images[a.id], dims = im ? img(im, 0, CW, 62) : null;
      // sarlavha, rasm va kamida 3 qator matn bir ustunda birga turişi uçun joy tekşiriladi
      need(lh(7.5) + tl.length * lh(13.5) + 1.5 + (dims ? dims.h + 3 : 0) + lh(9.6) * 3 + 6);
      if (y > colTop + 1) { doc.setDrawColor(...LINE); doc.setLineWidth(0.25); doc.line(X(), y - 1.8, X() + CW, y - 1.8); }
      rubric(a.rubric, X());
      for (const l of tl) { T(13.5, "bold"); put(l, X(), 13.5); }
      y += 1.5;
      if (im) {
        const r = img(im, X(), CW, 62);
        doc.addImage(im.data, "JPEG", r.x, y, r.ww, r.h, undefined, "FAST"); y += r.h + 3;
      }
      body(a); y += 4;
    });

    /* ---- Ustunlar orasidagi çiziq, sahifa raqamlari ---- */
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      if (used2[p]) { doc.setDrawColor(...LINE); doc.setLineWidth(0.25); doc.line(M + CW + GAP / 2, p === 1 ? my + 40 : M + 7, M + CW + GAP / 2, BOT); }
      if (p > 1) {
        T(8, "bold", MUT); doc.text("NAVQIRON NARPAY", M, M - 1);
        doc.text(`№ ${iss.number} · ${fmt(iss.date)}`, PW - M, M - 1, { align: "right" });
        doc.setDrawColor(...INK); doc.setLineWidth(0.3); doc.line(M, M + 1.2, PW - M, M + 1.2);
      }
      doc.setDrawColor(...LINE); doc.setLineWidth(0.25); doc.line(M, PH - M, PW - M, PH - M);
      T(8, "normal", MUT);
      doc.text(`NAVQIRON NARPAY · № ${iss.number} · ${fmt(iss.date)}`, M, PH - M + 4);
      doc.text(`${p} / ${total}`, PW - M, PH - M + 4, { align: "right" });
    }
    return doc;
  }

  root.NNPdf = { build };
  if (typeof module !== "undefined") module.exports = root.NNPdf;
})(typeof window !== "undefined" ? window : globalThis);
