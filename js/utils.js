(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});

  SWS.state = {
    recipes: null,
    recipeSource: "Built-in Starter Recipes",
    activeProductId: "SG_COMPACT",
    optionValues: {},
    activePriceView: "bom", // "bom" | "net" | "retail" | "mfg"
    selectedCell: null,
    drawerState: {
      cellKey: null,
      deselectedKeys: new Set(),
      customLines: []
    },
    nextCustomId: 1,
    tableZoom: 1,
    fitPageActive: false,
    currentGrid: [],
    currentGridWidths: [],
    currentGridHeights: [],
    stockMap: new Map(),
    stockList: [],
    stockSource: "Not loaded",
    imageMap: {},
    pdfMap: {},
    slatGroups: [],
    slatList: [],
    selectedSlatOption: "default"
  };

  SWS.norm = function (v) {
    return String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  };

  SWS.num = function (v) {
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    const cleaned = String(v ?? "").replace(/[£,\s]/g, "");
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : 0;
  };

  SWS.fmtGBP = function (val, roundPounds) {
    const n = Number(val) || 0;
    if (roundPounds) return "£" + Math.round(n).toLocaleString("en-GB");
    return "£" + n.toFixed(2);
  };

  SWS.escapeHtml = function (s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  };

  SWS.downloadCSV = function (filename, rows) {
    const csv = rows.map(r =>
      r.map(cell => {
        const s = String(cell ?? "");
        return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      }).join(",")
    ).join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
})(window);