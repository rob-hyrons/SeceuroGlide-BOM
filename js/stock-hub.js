(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const norm = SWS.norm;
  const num = SWS.num;
  const fmtGBP = SWS.fmtGBP;
  const escapeHtml = SWS.escapeHtml;

  const HUB_BASE_URL = "https://sws-stock-tool.rob-hyrons.workers.dev/";
  const STOCK_JSON_URL = HUB_BASE_URL + "stock-data.json";
  const IMAGES_JSON_URL = HUB_BASE_URL + "part-images.json";
  const PDFS_JSON_URL = HUB_BASE_URL + "part-pdfs.json";
  const DEFAULT_IMG_BASE = HUB_BASE_URL + "images/";
  const DEFAULT_PDF_BASE = HUB_BASE_URL + "pdfs/";

  let activeModalPdfUrl = "";

  function isPerMetreText(text) {
    const s = String(text || "").trim();
    if (!s) return false;
    return /per\s*(?:component\s*)?met(?:re|er)|met(?:re|er)s?|\bmtr\b|^m$/i.test(s);
  }

  function extractStockLengthM(desc) {
    const m = String(desc || "").match(/(\d+(?:\.\d+)?)\s*m\b(?!m)/i);
    if (m) {
      const v = parseFloat(m[1]);
      if (v > 0 && v <= 30) return v;
    }
    return 0;
  }

  function extractPackCount(text) {
    const s = String(text || "");
    let m = s.match(/(\d[\d,]*)\s*(?:per\s*(?:pack|box)|pack|box|pk)\b/i);
    if (m) {
      const v = parseFloat(m[1].replace(/,/g, ""));
      if (v > 1) return v;
    }
    m = s.match(/\b(?:pack|box)\s*(?:of\s*)?(\d[\d,]*)/i);
    if (m) {
      const v = parseFloat(m[1].replace(/,/g, ""));
      if (v > 1) return v;
    }
    return 0;
  }

  function parseAllowFlag(val) {
    if (val === undefined || val === null || val === "") return true;
    if (typeof val === "boolean") return val;
    if (typeof val === "number") return val !== 0;
    const s = String(val).trim().toLowerCase();
    return !["false", "0", "no", "n", "off", "disabled"].includes(s);
  }

  async function loadAll() {
    const [stockOk, imgOk, pdfOk] = await Promise.all([
      loadStockJson(),
      loadImagesJson(),
      loadPdfsJson()
    ]);
    return { stockOk, imgOk, pdfOk };
  }

  async function loadStockJson() {
    try {
      const resp = await fetch(STOCK_JSON_URL, { cache: "no-store" });
      if (!resp.ok) return false;
      const json = await resp.json();
      if (!json || !Array.isArray(json.items)) return false;

      const format = json.format === "legacy" ? "legacy" : "components";
      const stockMap = new Map();
      const stockList = [];

      for (const it of json.items) {
        const code = String(it.code || "").trim().toUpperCase();
        if (!code) continue;
        const cfName = String(it.cfName || "").trim();
        const cfDesc = String(it.cfDesc || "").trim();
        const entry = {
          format,
          code,
          desc: String(it.desc || "").trim(),
          supplier: String(it.supplier || "").trim(),
          lengthM: num(it.lengthM),
          cfName,
          cfDesc,
          stockType: cfDesc || cfName,
          costEach: num(it.costGBP),
          packQty: num(it.packQty),
          unitWeight: Math.max(0, num(it.unitWeightKg)),
          weightPerMetre: !!it.weightPerMetre,
          allowPo: it.allowPo !== false,
          inStock: it.inStock !== undefined ? num(it.inStock) : undefined
        };
        stockMap.set(code, entry);
        stockList.push(entry);
      }

      SWS.state.stockMap = stockMap;
      SWS.state.stockList = stockList;
      SWS.state.stockSource = `SWS Stock Hub (${stockList.length} items)`;
      return true;
    } catch {
      return false;
    }
  }

  async function loadImagesJson() {
    try {
      const resp = await fetch(IMAGES_JSON_URL, { cache: "no-store" });
      if (!resp.ok) return false;
      const json = await resp.json();
      if (!json || typeof json !== "object") return false;

      const rawBase = String(json.imageBaseUrl || DEFAULT_IMG_BASE).trim();
      const base = rawBase.endsWith("/") ? rawBase : rawBase + "/";
      const srcMap = (json.images && typeof json.images === "object") ? json.images : json;
      const cleaned = {};

      for (const k of Object.keys(srcMap)) {
        const code = String(k || "").trim().toUpperCase();
        const val = srcMap[k];
        if (!code || !val) continue;
        if (typeof val === "string") {
          cleaned[code] = val.trim();
        } else if (typeof val === "object" && val.file) {
          cleaned[code] = `${base}${val.file}${val.v ? `?v=${val.v}` : ""}`;
        }
      }
      SWS.state.imageMap = cleaned;
      return true;
    } catch {
      return false;
    }
  }

  async function loadPdfsJson() {
    try {
      const resp = await fetch(PDFS_JSON_URL, { cache: "no-store" });
      if (!resp.ok) return false;
      const json = await resp.json();
      if (!json || typeof json !== "object" || !json.pdfs) return false;

      const rawBase = String(json.pdfBaseUrl || DEFAULT_PDF_BASE).trim();
      const base = rawBase.endsWith("/") ? rawBase : rawBase + "/";
      const cleaned = {};

      for (const k of Object.keys(json.pdfs)) {
        const code = String(k || "").trim().toUpperCase();
        const val = json.pdfs[k];
        if (!code || !val || !val.file) continue;
        cleaned[code] = `${base}${val.file}${val.v ? `?v=${val.v}` : ""}`;
      }
      SWS.state.pdfMap = cleaned;
      return true;
    } catch {
      return false;
    }
  }

  // Emergency local Excel stock parser
  function findStockSheetInfo(wb) {
    for (const name of (wb.SheetNames || [])) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "" });
      const scanLimit = Math.min(5, rows.length);
      for (let r = 0; r < scanLimit; r++) {
        const hdr = (rows[r] || []).map(c => norm(c));
        if (hdr.some(c => c === "cn_ref" || c.includes("cn_ref"))) {
          return { rows, headerRowIdx: r, format: "components" };
        }
        if (hdr.some(c => c.includes("stock reference"))) {
          return { rows, headerRowIdx: r, format: "legacy" };
        }
      }
    }
    return null;
  }

  function isStockWorkbook(wb) {
    return !!findStockSheetInfo(wb);
  }

  function parseStockWorkbook(wb, sourceName) {
    const info = findStockSheetInfo(wb);
    if (!info) return false;

    const rawRows = info.rows;
    const hdr = rawRows[info.headerRowIdx].map(h => norm(h));
    const findCol = (needles, fallbackIdx) => {
      const list = Array.isArray(needles) ? needles : [needles];
      for (const n of list) {
        const idx = hdr.findIndex(h => h === n || h.includes(n));
        if (idx >= 0) return idx;
      }
      return fallbackIdx;
    };

    const stockMap = new Map();
    const stockList = [];

    if (info.format === "components") {
      const colRef = findCol("cn_ref", 0);
      const colDesc = findCol("cn_desc", 1);
      const colFact = findCol("cn_fact", 2);
      const colLength = findCol("length", 3);
      const colCfName = findCol("cf_name", 4);
      const colCfDesc = findCol("cf_desc", 5);
      const colCost = findCol("cn_cost", 6);
      const colUnitW = findCol(["cn_unitw", "cn_unit_w"], 7);
      const colAllowPo = findCol("cn_allowpo", 8);

      for (let r = info.headerRowIdx + 1; r < rawRows.length; r++) {
        const row = rawRows[r];
        const code = String(row[colRef] ?? "").trim().toUpperCase();
        if (!code) continue;

        const desc = String(row[colDesc] ?? "").trim();
        const lengthM = num(row[colLength]);
        const cfName = String(row[colCfName] ?? "").trim();
        const cfDesc = String(row[colCfDesc] ?? "").trim();
        const costEach = num(row[colCost]) / 100;
        const rawUnitW = Math.max(0, num(row[colUnitW]));
        const isPerMetre = isPerMetreText(cfDesc);
        const isLengthType = /\blength\b/i.test(cfDesc);
        const weightPerMetre = isPerMetre || (isLengthType && lengthM >= 1) || lengthM > 1;
        const unitWeight = (weightPerMetre && !isPerMetre && lengthM > 0)
          ? (rawUnitW / lengthM)
          : rawUnitW;

        const entry = {
          format: "components",
          code,
          desc,
          supplier: String(row[colFact] ?? "").trim(),
          lengthM,
          cfName,
          cfDesc,
          stockType: cfDesc || cfName,
          costEach,
          packQty: extractPackCount(cfName) || extractPackCount(cfDesc) || extractPackCount(desc),
          unitWeight,
          weightPerMetre,
          allowPo: parseAllowFlag(row[colAllowPo])
        };
        stockMap.set(code, entry);
        stockList.push(entry);
      }
    } else {
      const colRef = findCol("stock reference", 0);
      const colDesc = findCol("description", 1);
      const colInStock = findCol("in stock", 2);
      const colType = findCol("stock type", 3);
      const colCost = findCol("cost each", 4);
      const colAllowSales = findCol("allow sales", 7);

      for (let r = info.headerRowIdx + 1; r < rawRows.length; r++) {
        const row = rawRows[r];
        const code = String(row[colRef] ?? "").trim().toUpperCase();
        if (!code) continue;

        const desc = String(row[colDesc] ?? "").trim();
        const stockType = String(row[colType] ?? "").trim();
        const entry = {
          format: "legacy",
          code,
          desc,
          supplier: "",
          inStock: num(row[colInStock]),
          lengthM: extractStockLengthM(desc),
          cfName: stockType,
          cfDesc: stockType,
          stockType,
          costEach: num(row[colCost]),
          packQty: extractPackCount(stockType) || extractPackCount(desc),
          unitWeight: 0,
          weightPerMetre: isPerMetreText(stockType),
          allowPo: parseAllowFlag(row[colAllowSales])
        };
        stockMap.set(code, entry);
        stockList.push(entry);
      }
    }

    SWS.state.stockMap = stockMap;
    SWS.state.stockList = stockList;
    SWS.state.stockSource = `Local Override: ${sourceName} (${stockList.length} items)`;
    return true;
  }

  function getStockEntry(code) {
    const key = String(code || "").trim().toUpperCase();
    return key ? (SWS.state.stockMap.get(key) || null) : null;
  }

  function resolveUnitCost(entry, unitMode) {
    if (!entry) return { unitCost: 0, note: "Not in SWS Stock Hub" };

    const totalGBP = entry.costEach;
    const packQty = entry.packQty || extractPackCount(entry.cfName) || extractPackCount(entry.stockType) || extractPackCount(entry.desc);
    const mode = String(unitMode || "auto").toLowerCase();

    if (mode !== "whole_pack" && mode !== "per_m" && packQty > 1) {
      return {
        unitCost: Math.round((totalGBP / packQty) * 1000000) / 1000000,
        note: `£${totalGBP.toFixed(2)} ÷ ${packQty}/pack`
      };
    }

    if (mode === "per_m") {
      const perMetre = isPerMetreText(entry.cfDesc || entry.stockType) && !(entry.lengthM > 1);
      if (perMetre) {
        return { unitCost: totalGBP, note: `Per metre (£${totalGBP.toFixed(2)}/m)` };
      }
      const lenM = (entry.lengthM > 0 ? entry.lengthM : 0) || extractStockLengthM(entry.desc);
      if (lenM > 0) {
        return {
          unitCost: Math.round((totalGBP / lenM) * 1000000) / 1000000,
          note: `£${totalGBP.toFixed(2)} ÷ ${lenM}m`
        };
      }
    }

    return {
      unitCost: Math.round(totalGBP * 1000000) / 1000000,
      note: `${entry.cfDesc || entry.stockType || "EACH"} (£${totalGBP.toFixed(2)})`
    };
  }

  function computeWeightKg(entry, qty, lenMm) {
    if (!entry || !(entry.unitWeight > 0)) return 0;
    const q = Number(qty) || 0;
    if (entry.weightPerMetre) {
      const metres = lenMm > 0
        ? (q * (lenMm / 1000))
        : (q * (entry.lengthM || 0));
      return metres * entry.unitWeight;
    }
    return q * entry.unitWeight;
  }

  function cleanSlatColourName(desc, keyword) {
    const kwRegex = keyword ? new RegExp("\\b" + keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi") : null;
    let s = String(desc || "");
    if (kwRegex) s = s.replace(kwRegex, " ");
    s = s
      .replace(/\b(?:unvented|vented|slats?|laths?|solid|insulated)\b/gi, " ")
      .replace(/\(\s*\d[\d\s/x]*\s*\)/gi, " ")
      .replace(/\b\d+(?:\.\d+)?\s*m\b(?!m)/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!s) s = "Standard";
    return s.split(" ").map(w => {
      if (/^\d+$/.test(w) || /^RAL/i.test(w)) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }).join(" ");
  }

  function getSlatsForKeyword(keyword) {
    const kw = String(keyword || "").trim();
    if (!kw) return { slats: [], groups: [] };

    const kwRe = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*"), "i");
    const slats = [];

    for (const entry of SWS.state.stockList) {
      if (!kwRe.test(entry.desc)) continue;
      const isNonSlat = /\b(?:end\s*lock|endlock|sample|staple|rivet|brush|guide|box|label|flyer|switch)\b/i.test(entry.desc)
        || /^(?:EL|MK|WI|GU|BX|AX|BS|EC|MT)/i.test(entry.code);
      if (isNonSlat) continue;
      if (!entry.allowPo) continue;
      if (entry.format === "legacy" && entry.inStock !== undefined && entry.inStock <= 0) continue;
      if (!(entry.costEach > 0)) continue;

const resolved = resolveUnitCost(entry, "per_m");
      const parsedLenM = extractStockLengthM(entry.desc);
      const isRollformer = /roll\s*former|rollformer|coil/i.test(entry.desc) ||
        (isPerMetreText(entry.cfDesc || entry.stockType) && !(entry.lengthM > 1) && !(parsedLenM > 0));
      const stockLenM = isRollformer ? 0 : (entry.lengthM > 1 ? entry.lengthM : (parsedLenM > 0 ? parsedLenM : 0));
      const barMm = isRollformer ? 0 : (stockLenM > 0 ? Math.round(stockLenM * 1000) : 7000);
      const stockStepMm = barMm > 0 ? Math.round(barMm / 2) : 0;

      slats.push({
        code: entry.code,
        desc: entry.desc,
        colourName: cleanSlatColourName(entry.desc, kw),
        canonicalColour: extractCanonicalColour(entry.desc, entry.code),
        isRollformer,
        stockLenM,
        barMm,
        stockStepMm,
        pricePerM: resolved.unitCost,
        unitWeight: entry.unitWeight
      });
    }

    const nameCounts = {};
    slats.forEach(s => { nameCounts[s.colourName] = (nameCounts[s.colourName] || 0) + 1; });
    slats.forEach(s => {
      const lenTag = s.isRollformer ? "Rollformer" : (s.stockLenM > 0 ? `${s.stockLenM}m` : "7m");
      s.displayColour = nameCounts[s.colourName] > 1 ? `${s.colourName} (${lenTag})` : s.colourName;
    });

    slats.sort((a, b) => a.pricePerM - b.pricePerM);

    const groups = [];
    if (slats.length) {
      let cur = [slats[0]];
      let anchor = slats[0].pricePerM;
      for (let i = 1; i < slats.length; i++) {
        const s = slats[i];
        const prev = slats[i - 1];
        const jump = anchor > 0 ? (s.pricePerM - anchor) / anchor : 0;
        if ((jump > 0.14 && (s.pricePerM - anchor) > 0.18) || (s.pricePerM - prev.pricePerM) > 0.30) {
          groups.push(cur);
          cur = [s];
          anchor = s.pricePerM;
        } else {
          cur.push(s);
        }
      }
      groups.push(cur);
    }

    const mappedGroups = groups.map((arr, idx) => {
      const prices = arr.map(x => x.pricePerM);
      const minPrice = Math.min.apply(null, prices);
      const maxPrice = Math.max.apply(null, prices);
      const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
      const tier = groups.length === 1
        ? "All Active Colours"
        : (idx === 0 ? "Standard Colours" : (idx === groups.length - 1 ? "Premium / Woodgrain" : `Mid Tier ${idx + 1}`));
      return {
        id: `G${idx + 1}`,
        name: `Group ${idx + 1} — ${tier}`,
        slats: arr,
        minPrice,
        maxPrice,
        avgPrice,
        stockStepMm: arr[0].stockStepMm
      };
    });

    return { slats, groups: mappedGroups };
  }

  const COLOUR_RULES = [
    { key: "mill",        re: /\b(?:mill(?:\s*finish)?|unpainted|raw)\b/i },
    { key: "silver_grey", re: /\b(?:9006|9007|7035|7038|white\s*alum|silver|light\s*grey|agate)\b/i },
    { key: "white",       re: /\b(?:9016|9010|traffic\s*white|white)\b/i },
    { key: "cream",       re: /\b(?:9001|cream)\b/i },
    { key: "anthracite",  re: /\b(?:7016|anthracite(?:\s*grey)?)\b/i },
    { key: "black",       re: /\b(?:9005|jet\s*black|black)\b/i },
    { key: "chartwell",   re: /\bchartwell\b/i },
    { key: "rosewood",    re: /\b(?:rosewood|mahogany)\b/i },
    { key: "oak",         re: /\b(?:golden\s*oak|irish\s*oak|oak)\b/i },
    { key: "dark_brown",  re: /\b(?:8014|8017|8019|dark\s*brown|brown)\b/i },
    { key: "green",       re: /\b(?:6005|6009|moss\s*green|fir\s*green|racing\s*green|green)\b/i },
    { key: "burgundy",    re: /\b(?:3004|3005|burgundy|claret|wine\s*red)\b/i },
    { key: "blue",        re: /\b(?:5011|5003|5010|navy|steel\s*blue|blue)\b/i }
  ];

  function extractCanonicalColour(desc, code) {
    const cleanDesc = String(desc || "")
      .replace(/\b(?:uph\d+|cd\d+|rv\d+|gu\d+|sl\d+)\b/gi, " ")
      .replace(/\b\d+(?:\.\d+)?\s*m\b(?!m)/gi, " ");
    for (const rule of COLOUR_RULES) {
      if (rule.re.test(cleanDesc)) return rule.key;
    }
    const c = String(code || "").trim().toUpperCase();
    if (/WH$/.test(c)) return "white";
    if (/CR$/.test(c)) return "cream";
    if (/AN$/.test(c)) return "anthracite";
    if (/BK$/.test(c)) return "black";
    if (/BR$/.test(c)) return "dark_brown";
    return "";
  }

  function findGuideCandidates(profileKeyword, millCode, selectedSlatOpt, slatCode) {
    const fallback = String(millCode || "").trim().toUpperCase();
    const prof = String(profileKeyword || "").trim();
    const profRe = prof ? new RegExp(prof.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;

    // Collated Colour Group selected -> cannot guarantee a pre-coated colour -> default to Mill + PC
    let targetColour = "";
    if (!String(selectedSlatOpt || "").startsWith("group:")) {
      const slatEntry = getStockEntry(slatCode);
      if (slatEntry) targetColour = extractCanonicalColour(slatEntry.desc, slatEntry.code);
    }

    const allGuides = profRe ? SWS.state.stockList.filter(e => {
      if (!profRe.test(e.desc)) return false;
      if (!e.allowPo || !(e.costEach > 0)) return false;
      if (/^(?:BS|MK|NOTE|WI|EL|MT|EC)/i.test(e.code)) return false;
      if (/\b(?:sample|spacer|note|pc\s*cost|brush|insert|cap|block|endlock|slat|lath)\b/i.test(e.desc)) return false;
      return /\bguide\s*rail|guiderail\b/i.test(e.desc) || /^GU/i.test(e.code);
    }) : [];

    if (targetColour && targetColour !== "mill") {
      const coated = allGuides.filter(g => extractCanonicalColour(g.desc, g.code) === targetColour);
      if (coated.length) {
        return { codes: coated.map(g => g.code), needsPC: false, matchedColour: targetColour };
      }
    }

    const mills = allGuides.filter(g => extractCanonicalColour(g.desc, g.code) === "mill").map(g => g.code);
    const millCodes = mills.length ? Array.from(new Set([fallback, ...mills].filter(Boolean))) : (fallback ? [fallback] : []);
    return { codes: millCodes, needsPC: true, matchedColour: "mill" };
  }

  function hasPartImage(code) {
    const key = String(code || "").trim().toUpperCase();
    return !!(key && SWS.state.imageMap[key]);
  }

  function getPartImageSrc(code) {
    const key = String(code || "").trim().toUpperCase();
    return key ? (SWS.state.imageMap[key] || "") : "";
  }

  function getPartPdfSrc(code) {
    const key = String(code || "").trim().toUpperCase();
    return key ? (SWS.state.pdfMap[key] || "") : "";
  }

  function openPartModal(rawCode, lineMeta) {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) return;

    const entry = getStockEntry(code);
    const imgSrc = getPartImageSrc(code);
    const pdfSrc = getPartPdfSrc(code);
    activeModalPdfUrl = pdfSrc || "";

    document.getElementById("partImageModalTitle").textContent = `Part Details — ${code}`;
    document.getElementById("partImageModalFooterNote").textContent = imgSrc
      ? "Image loaded from SWS Stock Hub"
      : "No image assigned in SWS Stock Hub yet";

    const pdfBtn = document.getElementById("openPartPdfFromModalBtn");
    if (pdfBtn) pdfBtn.classList.toggle("hidden", !pdfSrc);

    const previewHtml = imgSrc
      ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(code)}" class="part-preview-img" />`
      : `<div class="part-preview-empty">
           <div style="font-size:28px;margin-bottom:6px;">&#128247;</div>
           <strong>No image assigned to <code>${escapeHtml(code)}</code> yet.</strong>
         </div>`;

    const stockInfo = entry
      ? `${entry.cfDesc || entry.stockType || "EACH"} • Cost: ${fmtGBP(entry.costEach, false)}${entry.packQty > 1 ? ` (${entry.packQty}/pk)` : ""}${entry.unitWeight > 0 ? ` • ${entry.unitWeight.toFixed(3)} ${entry.weightPerMetre ? "kg/m" : "kg/ea"}` : ""}`
      : "Not found in SWS Stock Hub";

    const bomCost = lineMeta && lineMeta.unitCost !== undefined
      ? `£${Number(lineMeta.unitCost).toFixed(lineMeta.unitCost > 0 && lineMeta.unitCost < 0.05 ? 5 : 2)} (${lineMeta.unitLabel || ""})`
      : "-";

    document.getElementById("partImageModalBody").innerHTML = `
      <div class="part-preview-wrap">${previewHtml}</div>
      <div class="part-meta-grid">
        <div class="part-meta-box"><div class="k">Stock Code</div><div class="v"><code>${escapeHtml(code)}</code></div></div>
        <div class="part-meta-box"><div class="k">Zone / Group</div><div class="v">${escapeHtml((lineMeta && `${lineMeta.zone} / ${lineMeta.group}`) || "-")}</div></div>
        <div class="part-meta-box" style="grid-column:1 / -1;"><div class="k">Description</div><div class="v">${escapeHtml((entry && entry.desc) || (lineMeta && lineMeta.desc) || "-")}</div></div>
        <div class="part-meta-box"><div class="k">BOM Unit Cost</div><div class="v">${escapeHtml(bomCost)}</div></div>
        <div class="part-meta-box"><div class="k">SWS Stock Hub</div><div class="v">${escapeHtml(stockInfo)}</div></div>
      </div>
    `;

    document.getElementById("partImageModal").classList.add("active");
  }

  const partModal = document.getElementById("partImageModal");
  const closePartModal = () => {
    if (partModal) partModal.classList.remove("active");
    const body = document.getElementById("partImageModalBody");
    if (body) body.innerHTML = "";
  };
  document.getElementById("closePartImageModalBtn")?.addEventListener("click", closePartModal);
  partModal?.addEventListener("click", e => { if (e.target.id === "partImageModal") closePartModal(); });
  document.getElementById("openPartPdfFromModalBtn")?.addEventListener("click", () => {
    if (activeModalPdfUrl) global.open(activeModalPdfUrl, "_blank", "noopener");
  });
  document.getElementById("assignPartImageFromModalBtn")?.addEventListener("click", () => {
    global.open(HUB_BASE_URL, "_blank", "noopener");
  });

  SWS.StockHub = {
    HUB_BASE_URL,
    loadAll,
    isStockWorkbook,
    parseStockWorkbook,
    getStockEntry,
    resolveUnitCost,
    computeWeightKg,
    getSlatsForKeyword,
    extractStockLengthM,
    extractCanonicalColour,
    findGuideCandidates,
    hasPartImage,
    getPartImageSrc,
    getPartPdfSrc,
    openPartModal
  };
})(window);
