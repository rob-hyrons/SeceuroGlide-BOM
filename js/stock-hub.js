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

  const ROLLFORMER_SLAT_CODES = new Set(["SL770WH"]);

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
          extendedDesc: String(it.extendedDesc || "").trim(),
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
          inStock: it.inStock !== undefined ? num(it.inStock) : undefined,
          lastIssued: String(it.lastIssued || "").trim()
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
          extendedDesc: "",
          supplier: String(row[colFact] ?? "").trim(),
          lengthM,
          cfName,
          cfDesc,
          stockType: cfDesc || cfName,
          costEach,
          packQty: extractPackCount(cfName) || extractPackCount(cfDesc) || extractPackCount(desc),
          unitWeight,
          weightPerMetre,
          allowPo: parseAllowFlag(row[colAllowPo]),
          lastIssued: ""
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
          extendedDesc: "",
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
          allowPo: parseAllowFlag(row[colAllowSales]),
          lastIssued: ""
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

    if (mode === "direct_m") {
      return {
        unitCost: Math.round(totalGBP * 1000000) / 1000000,
        note: `Direct per m (£${totalGBP.toFixed(2)}/m)`
      };
    }

    if (mode !== "whole_pack" && mode !== "per_m" && packQty > 1) {
      return {
        unitCost: Math.round((totalGBP / packQty) * 1000000) / 1000000,
        note: `£${totalGBP.toFixed(2)} ÷ ${packQty}/pack`
      };
    }

    if (mode === "per_m") {
      const perMetre = isPerMetreText(entry.cfDesc || entry.stockType);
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

  const COLOUR_RULES = [
    { key: "mill",        re: /\b(?:mill(?:\s*finish)?|unpainted|raw)\b/i },
    { key: "silver_grey", re: /\b(?:9006|9007|7035|7038|white\s*alum|silver|light\s*grey|agate)\b/i },
    { key: "white",       re: /\b(?:9016|9010|traffic\s*white|white)\b/i },
    { key: "cream",       re: /\b(?:9001|cream)\b/i },
    { key: "graphite",    re: /\b(?:7024|graphite)\b/i },
    { key: "anthracite",  re: /\b(?:7016|anthracite(?:\s*grey)?)\b/i },
    { key: "black",       re: /\b(?:9005|jet\s*black|black)\b/i },
    { key: "chartwell",   re: /\bchartwell\b/i },
    { key: "rosewood",    re: /\b(?:rosewood|mahogany)\b/i },
    { key: "oak",         re: /\b(?:golden\s*oak|irish\s*oak|oak)\b/i },
    { key: "dark_brown",  re: /\b(?:8014|8017|8019[a-z]?|dark\s*brown|brown)\b/i },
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
    if (/BK$|BL$/.test(c)) return "black";
    if (/BR$|DB$/.test(c)) return "dark_brown";
    if (/GR$/.test(c)) return "anthracite";
    return "";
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

  function getSlatMaxAgeMonths(keyword) {
    const kw = String(keyword || "").trim().toUpperCase();
    const all = (SWS.state.recipes && SWS.state.recipes.slatGroups) || [];
    const hit = all.find(r => r.keyword === kw && r.row_type === "SETTING" && r.id_or_code === "MAX_AGE_MONTHS")
      || all.find(r => r.keyword === "*" && r.row_type === "SETTING" && r.id_or_code === "MAX_AGE_MONTHS");
    if (hit) return Math.max(0, Number(hit.max_price) || 0);
    return 24;
  }

  function isWithinLastIssuedMonths(isoDate, maxMonths) {
    const months = Number(maxMonths) || 0;
    if (months <= 0) return true;
    const s = String(isoDate || "").trim();
    if (!s) return true; // Keep blank dates so newly added codes still appear
    const d = new Date(s.length === 10 ? s + "T00:00:00Z" : s);
    if (isNaN(d.getTime())) return true;
    const cutoff = new Date();
    cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
    return d >= cutoff;
  }

  function getDefaultTiersForKeyword(keyword) {
    const kw = String(keyword || "").trim().toUpperCase();
    return [
      { keyword: kw, row_type: "TIER", id_or_code: "G_RF",  label: "Rollformer (In-House)", min_price: 0,    max_price: 999,  notes: "rollformer" },
      { keyword: kw, row_type: "TIER", id_or_code: "G_REN", label: "Renolit / Woodgrain",   min_price: 0,    max_price: 999,  notes: "renolit" },
      { keyword: kw, row_type: "TIER", id_or_code: "G_T1",  label: "Tier 1 — Standard",     min_price: 0,    max_price: 1.75, notes: "tier" },
      { keyword: kw, row_type: "TIER", id_or_code: "G_T2",  label: "Tier 2 — Mid",          min_price: 1.75, max_price: 2.25, notes: "tier" },
      { keyword: kw, row_type: "TIER", id_or_code: "G_T3",  label: "Tier 3 — Special",      min_price: 2.25, max_price: 3.00, notes: "tier" },
      { keyword: kw, row_type: "TIER", id_or_code: "G_T4",  label: "Tier 4 — Premium",      min_price: 3.00, max_price: 999,  notes: "tier" }
    ];
  }

  function getSlatConfigRows(keyword) {
    const kw = String(keyword || "").trim().toUpperCase();
    const all = (SWS.state.recipes && SWS.state.recipes.slatGroups) || [];
    const tierRows = all.filter(r => r.keyword === kw && r.row_type === "TIER");
    const slatRows = all.filter(r => r.keyword === kw && r.row_type === "SLAT");
    return {
      tiers: tierRows.length ? tierRows : getDefaultTiersForKeyword(kw),
      slatOverrides: slatRows
    };
  }

  function getAllRawSlatsForKeyword(keyword) {
    const kw = String(keyword || "").trim();
    if (!kw) return [];
    const kwRe = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*"), "i");
    const { slatOverrides } = getSlatConfigRows(kw);
    const ovMap = new Map(slatOverrides.map(r => [r.id_or_code, r]));
    const maxMonths = getSlatMaxAgeMonths(kw);

    const slats = [];
    for (const entry of SWS.state.stockList) {
      if (!kwRe.test(entry.desc)) continue;
      const isNonSlat = /\b(?:end\s*lock|endlock|sample|staple|rivet|brush|guide|box|label|decal|flyer|switch)\b/i.test(entry.desc)
        || /^(?:EL|MK|WI|GU|BX|AX|BS|EC|MT|LA)/i.test(entry.code);
      if (isNonSlat) continue;
      if (!entry.allowPo) continue;
      if (entry.format === "legacy" && entry.inStock !== undefined && entry.inStock <= 0) continue;
      if (!(entry.costEach > 0)) continue;

      const resolved = resolveUnitCost(entry, "per_m");
      const parsedLenM = extractStockLengthM(entry.desc);
      const isRenolit = /renolit/i.test(entry.desc);
      const isCutToSize = /cut\s*to\s*size/i.test(entry.desc);
      const isRollformerCoil = !isRenolit && (
        ROLLFORMER_SLAT_CODES.has(entry.code) ||
        /roll\s*former|rollformer|coil/i.test(entry.desc) ||
        (isPerMetreText(entry.cfDesc || entry.stockType) && !(entry.lengthM > 1) && !(parsedLenM > 0))
      );

      // Rollformer OR Renolit ordered Cut-to-Size has 0 bar-cut waste
      const noWaste = isRollformerCoil || (isRenolit && isCutToSize);
      const slatCategory = isRenolit ? "renolit" : (isRollformerCoil ? "rollformer" : "standard");
      const stockLenM = noWaste ? 0 : (entry.lengthM > 1 ? entry.lengthM : (parsedLenM > 0 ? parsedLenM : 7));
      const barMm = noWaste ? 0 : Math.round(stockLenM * 1000);
      const stockStepMm = barMm > 0 ? Math.round(barMm / 2) : 0;

      const ov = ovMap.get(entry.code);
      slats.push({
        code: entry.code,
        desc: entry.desc,
        colourName: cleanSlatColourName(entry.desc, kw),
        canonicalColour: extractCanonicalColour(entry.desc, entry.code),
        slatCategory,
        isRollformer: noWaste,
        isCutToSize,
        stockLenM,
        barMm,
        stockStepMm,
        pricePerM: resolved.unitCost,
        unitWeight: entry.unitWeight,
        excluded: ov ? !!ov.excluded : false,
        lastIssued: entry.lastIssued || "",
        isStaleDate: !isWithinLastIssuedMonths(entry.lastIssued, maxMonths),
        groupOverride: ov ? ov.group_id : "",
        guideAlign: ov ? (ov.guide_align || "auto") : "auto",
        hoodAlign: ov ? (ov.hood_align || "auto") : "auto",
        bottomSlatAlign: ov ? (ov.bottom_slat_align || "auto") : "auto"
      });
    }

    const nameCounts = {};
    slats.forEach(s => { nameCounts[s.colourName] = (nameCounts[s.colourName] || 0) + 1; });
    slats.forEach(s => {
      const lenTag = s.isCutToSize ? "Cut To Size" : (s.isRollformer ? "Rollformer" : `${s.stockLenM}m`);
      s.displayColour = nameCounts[s.colourName] > 1 ? `${s.colourName} (${lenTag})` : s.colourName;
    });

    slats.sort((a, b) => a.pricePerM - b.pricePerM);
    return slats;
  }

  function assignSlatToTier(slat, tiers) {
    if (slat.groupOverride) {
      const hit = tiers.find(t => t.id_or_code === slat.groupOverride);
      if (hit) return hit;
    }
    if (slat.slatCategory === "rollformer") {
      const rf = tiers.find(t => t.notes === "rollformer" || t.id_or_code === "G_RF");
      if (rf) return rf;
    }
    if (slat.slatCategory === "renolit") {
      const ren = tiers.find(t => t.notes === "renolit" || t.id_or_code === "G_REN");
      if (ren) return ren;
    }
    const priceTiers = tiers.filter(t => t.notes !== "rollformer" && t.notes !== "renolit");
    const hit = priceTiers.find(t => slat.pricePerM >= t.min_price && slat.pricePerM <= t.max_price);
    return hit || priceTiers[priceTiers.length - 1] || tiers[0];
  }

  function getSlatsForKeyword(keyword) {
    const kw = String(keyword || "").trim();
    if (!kw) return { slats: [], groups: [] };

    const allSlats = getAllRawSlatsForKeyword(kw);
    const activeSlats = allSlats.filter(s => !s.excluded && !s.isStaleDate);
    const { tiers } = getSlatConfigRows(kw);

    const bucketMap = new Map();
    tiers.forEach(t => bucketMap.set(t.id_or_code, []));

    activeSlats.forEach(s => {
      const t = assignSlatToTier(s, tiers);
      s.assignedGroupId = t ? t.id_or_code : "";
      if (t) {
        if (!bucketMap.has(t.id_or_code)) bucketMap.set(t.id_or_code, []);
        bucketMap.get(t.id_or_code).push(s);
      }
    });

    const mappedGroups = [];
    tiers.forEach(t => {
      const arr = bucketMap.get(t.id_or_code) || [];
      if (!arr.length) return;
      const prices = arr.map(x => x.pricePerM);
      const minPrice = Math.min.apply(null, prices);
      const maxPrice = Math.max.apply(null, prices);
      const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
      const allRollformer = arr.every(x => x.isRollformer);
      const withBars = arr.find(x => x.stockStepMm > 0);
      mappedGroups.push({
        id: t.id_or_code,
        name: t.label || t.id_or_code,
        slats: arr,
        minPrice,
        maxPrice,
        avgPrice,
        isRollformer: allRollformer,
        stockStepMm: allRollformer ? 0 : (withBars ? withBars.stockStepMm : 3500)
      });
    });

    return { slats: activeSlats, groups: mappedGroups };
  }

  function getSlatAlignment(slatFilterKeyword, slatCode, partType) {
    const { slatOverrides } = getSlatConfigRows(slatFilterKeyword || "");
    const ov = slatOverrides.find(r => r.id_or_code === String(slatCode || "").trim().toUpperCase());
    if (!ov) return "auto";
    if (partType === "hood") return ov.hood_align || "auto";
    if (partType === "bottom") return ov.bottom_slat_align || "auto";
    return ov.guide_align || "auto";
  }

  function findProfileCandidates(profileKeyword, millCode, partType, selectedSlatOpt, slatCode, slatFilterKeyword) {
    const fallback = String(millCode || "").trim().toUpperCase();
    const prof = String(profileKeyword || "").trim();
    const profRe = prof ? new RegExp(prof.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;

    const typeFilter = e => {
      if (!e.allowPo || !(e.costEach > 0)) return false;
      if (/^(?:MK|NOTE|WI|EL|MT|EC|LA)/i.test(e.code)) return false;
      if (/\b(?:sample|spacer|note|pc\s*cost|brush|insert|cap|block|endlock|decal)\b/i.test(e.desc)) return false;
      if (partType === "guide") {
        if (/^(?:BS|BX)/i.test(e.code)) return false;
        return /\bguide\s*rail|guiderail\b/i.test(e.desc) || /^GU/i.test(e.code);
      }
      if (partType === "hood") {
        if (/^(?:BS|GU)/i.test(e.code)) return false;
        return /^BX/i.test(e.code) || /\bbox\b|\bhood\b/i.test(e.desc);
      }
      if (partType === "bottom") {
        if (/^(?:GU|BX)/i.test(e.code)) return false;
        return /^BS/i.test(e.code) || /\bbottom\b/i.test(e.desc);
      }
      return true;
    };

    const allMatches = profRe
      ? SWS.state.stockList.filter(e => profRe.test(e.desc) && typeFilter(e))
      : [];

    // Collated Colour Group selected -> default to Mill + PC
    if (String(selectedSlatOpt || "").startsWith("group:")) {
      const mills = allMatches.filter(g => extractCanonicalColour(g.desc, g.code) === "mill").map(g => g.code);
      const millCodes = mills.length ? Array.from(new Set([fallback, ...mills].filter(Boolean))) : (fallback ? [fallback] : []);
      return { codes: millCodes, needsPC: true, matchedColour: "mill" };
    }

    // Check explicit alignment override from Slat_Groups
    const alignVal = getSlatAlignment(slatFilterKeyword, slatCode, partType);

    if (alignVal && alignVal.toLowerCase() !== "auto") {
      if (alignVal.toLowerCase() === "mill") {
        const mills = allMatches.filter(g => extractCanonicalColour(g.desc, g.code) === "mill").map(g => g.code);
        const millCodes = mills.length ? Array.from(new Set([fallback, ...mills].filter(Boolean))) : (fallback ? [fallback] : []);
        return { codes: millCodes, needsPC: true, matchedColour: "mill" };
      }

      const directEntry = getStockEntry(alignVal);
      if (directEntry) {
        const isMillDirect = extractCanonicalColour(directEntry.desc, directEntry.code) === "mill";
        return { codes: [directEntry.code], needsPC: isMillDirect, matchedColour: alignVal };
      }

      const coatedByAlign = allMatches.filter(g => extractCanonicalColour(g.desc, g.code) === alignVal.toLowerCase());
      if (coatedByAlign.length) {
        return { codes: coatedByAlign.map(g => g.code), needsPC: false, matchedColour: alignVal };
      }
    }

    // Auto match using slat's canonical colour
    const slatEntry = getStockEntry(slatCode);
    const targetColour = slatEntry ? extractCanonicalColour(slatEntry.desc, slatEntry.code) : "";
    if (targetColour && targetColour !== "mill") {
      const coated = allMatches.filter(g => extractCanonicalColour(g.desc, g.code) === targetColour);
      if (coated.length) {
        return { codes: coated.map(g => g.code), needsPC: false, matchedColour: targetColour };
      }
    }

    const mills = allMatches.filter(g => extractCanonicalColour(g.desc, g.code) === "mill").map(g => g.code);
    const millCodes = mills.length ? Array.from(new Set([fallback, ...mills].filter(Boolean))) : (fallback ? [fallback] : []);
    return { codes: millCodes, needsPC: true, matchedColour: "mill" };
  }

  function findGuideCandidates(profileKeyword, millCode, selectedSlatOpt, slatCode, slatFilterKeyword) {
    return findProfileCandidates(profileKeyword, millCode, "guide", selectedSlatOpt, slatCode, slatFilterKeyword);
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
        <div class="part-meta-box" style="grid-column:1 / -1;">
          <div class="k">Description</div>
          <div class="v">${escapeHtml((entry && entry.desc) || (lineMeta && lineMeta.desc) || "-")}</div>
          ${entry && entry.extendedDesc ? `<div style="font-size:11.5px;color:#1e40af;margin-top:3px;">${escapeHtml(entry.extendedDesc)}</div>` : ""}
          ${entry && entry.lastIssued ? `<div style="font-size:10.5px;color:var(--text-muted);margin-top:2px;">Last Issued: ${escapeHtml(entry.lastIssued)}</div>` : ""}
        </div>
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
    COLOUR_RULES,
    loadAll,
    isStockWorkbook,
    parseStockWorkbook,
    getStockEntry,
    resolveUnitCost,
    computeWeightKg,
    getSlatsForKeyword,
    getAllRawSlatsForKeyword,
    getSlatConfigRows,
    getSlatMaxAgeMonths,
    isWithinLastIssuedMonths,
    assignSlatToTier,
    extractStockLengthM,
    extractCanonicalColour,
    findProfileCandidates,
    findGuideCandidates,
    hasPartImage,
    getPartImageSrc,
    getPartPdfSrc,
    openPartModal
  };
})(window);