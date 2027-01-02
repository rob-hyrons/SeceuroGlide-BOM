(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const Expr = SWS.Expr;
  const StockHub = SWS.StockHub;

  function getRecipes() {
    if (!SWS.state.recipes) {
      SWS.state.recipes = SWS.Recipes.createStarterRecipes();
    }
    return SWS.state.recipes;
  }

  function getProductById(productId) {
    const r = getRecipes();
    return r.products.find(p => p.product_id === productId) || r.products[0] || null;
  }

  function getProductOptions(productId) {
    const r = getRecipes();
    return (r.options || []).filter(o => o.product_id === "*" || o.product_id === productId);
  }

  function getGridWidths(prod) {
    const arr = [];
    const step = Math.max(50, prod.w_step_mm || 100);
    for (let w = prod.min_w_mm; w <= prod.max_w_mm; w += step) {
      arr.push(w);
    }
    return arr;
  }

  function getGridHeights(prod) {
    const arr = [];
    const step = Math.max(25, prod.h_step_mm || 50);
    for (let h = prod.min_h_mm; h <= prod.max_h_mm; h += step) {
      arr.push(h);
    }
    return arr;
  }

  function resolveSlatSelection(prod) {
    const sel = SWS.state.selectedSlatOption || "default";
    const slats = SWS.state.slatList || [];
    const groups = SWS.state.slatGroups || [];

    if (sel.startsWith("group:")) {
      const gid = sel.slice(6);
      const grp = groups.find(g => g.id === gid);
      if (grp) {
        const rep = grp.slats[0];
        return {
          code: rep ? rep.code : prod.default_slat_code,
          label: grp.name,
          pricePerM: grp.avgPrice,
          stockStepMm: grp.stockStepMm,
          isRollformer: !!grp.isRollformer,
          unitWeight: rep ? rep.unitWeight : 0
        };
      }
    }

    if (sel.startsWith("slat:")) {
      const code = sel.slice(5).toUpperCase();
      const hit = slats.find(s => s.code === code);
      if (hit) {
        return {
          code: hit.code,
          label: `${hit.displayColour} (${hit.code})`,
          pricePerM: hit.pricePerM,
          stockStepMm: hit.stockStepMm,
          isRollformer: !!hit.isRollformer,
          unitWeight: hit.unitWeight
        };
      }
    }

    const defCode = prod.default_slat_code || "";
    const defEntry = StockHub.getStockEntry(defCode);
    const resolved = StockHub.resolveUnitCost(defEntry, "per_m");
    const lenM = defEntry && defEntry.lengthM > 1 ? defEntry.lengthM : 7;
    return {
      code: defCode,
      label: defCode ? `Default (${defCode})` : "Default Slat",
      pricePerM: resolved.unitCost,
      stockStepMm: Math.round((lenM * 1000) / 2),
      isRollformer: false,
      unitWeight: defEntry ? defEntry.unitWeight : 0
    };
  }

  function computeOffcutWasteMm(qty, lenMm, barMm, wasteRule) {
    if (qty <= 0 || lenMm <= 0 || barMm <= 0 || wasteRule === "none") return 0;

    if (wasteRule === "half_bar") {
      const halfMm = barMm / 2;
      if (lenMm <= halfMm) {
        const perHalf = Math.max(1, Math.floor(halfMm / lenMm));
        const halvesNeeded = Math.ceil(qty / perHalf);
        return Math.max(0, halvesNeeded * halfMm - qty * lenMm);
      }
    }

    if (lenMm <= barMm) {
      const perBar = Math.max(1, Math.floor(barMm / lenMm));
      const barsNeeded = Math.ceil(qty / perBar);
      return Math.max(0, barsNeeded * barMm - qty * lenMm);
    }
    return 0;
  }

  function resolveBestSlatForCurtain(prod, slatQty, curtainW) {
    const baseSel = resolveSlatSelection(prod);
    const selOpt = SWS.state.selectedSlatOption || "default";
    if (selOpt.startsWith("group:")) {
      return Object.assign({
        isRollformer: !!baseSel.isRollformer,
        barMm: baseSel.isRollformer ? 0 : (baseSel.stockStepMm * 2),
        tooShort: false
      }, baseSel);
    }

    const activeSlats = SWS.state.slatList || [];
    const slats = activeSlats.some(s => s.code === baseSel.code)
      ? activeSlats
      : StockHub.getSlatsForKeyword(prod.slat_filter_keyword || "").slats;

    const baseEntry = StockHub.getStockEntry(baseSel.code);
    const baseItem = slats.find(s => s.code === baseSel.code);

    let candidates = [];
    if (baseItem && baseItem.colourName) {
      candidates = slats.filter(s => s.colourName === baseItem.colourName);
    } else {
      const targetColour = (baseItem && baseItem.canonicalColour) ||
        (StockHub.extractCanonicalColour && baseEntry ? StockHub.extractCanonicalColour(baseEntry.desc, baseEntry.code) : "");
      candidates = targetColour
        ? slats.filter(s => s.canonicalColour === targetColour)
        : (baseItem ? [baseItem] : []);
    }

    if (!candidates.length && baseEntry) {
      const lenM = baseEntry.lengthM > 1 ? baseEntry.lengthM : (StockHub.extractStockLengthM ? StockHub.extractStockLengthM(baseEntry.desc) : 0);
      const isRen = /renolit/i.test(baseEntry.desc);
      const isCts = /cut\s*to\s*size/i.test(baseEntry.desc);
      const isRf = (!isRen && (baseEntry.code === "SL770WH" || /roll\s*former|rollformer|coil/i.test(baseEntry.desc))) || (isRen && isCts);
      candidates = [{
        code: baseSel.code,
        desc: baseEntry.desc,
        displayColour: baseSel.label,
        isRollformer: isRf,
        barMm: isRf ? 0 : (lenM > 0 ? Math.round(lenM * 1000) : 7000),
        stockStepMm: baseSel.stockStepMm,
        pricePerM: baseSel.pricePerM,
        unitWeight: baseSel.unitWeight
      }];
    }

    const fitting = candidates.filter(s => s.isRollformer || s.barMm >= curtainW);
    if (!fitting.length) {
      const widest = candidates.slice().sort((a, b) => (b.barMm || 0) - (a.barMm || 0))[0];
      if (widest && widest.barMm > 0 && curtainW > widest.barMm) {
        return {
          code: widest.code,
          label: `${widest.displayColour} (${widest.code})`,
          pricePerM: widest.pricePerM,
          stockStepMm: widest.stockStepMm,
          unitWeight: widest.unitWeight,
          isRollformer: false,
          barMm: widest.barMm,
          tooShort: true
        };
      }
      return Object.assign({ isRollformer: false, barMm: baseSel.stockStepMm * 2, tooShort: false }, baseSel);
    }

    let best = null;
    for (const s of fitting) {
      const wasteMm = s.isRollformer ? 0 : computeOffcutWasteMm(slatQty, curtainW, s.barMm, "half_bar");
      const totalBarCost = (slatQty * (curtainW / 1000) * s.pricePerM) + ((wasteMm / 1000) * s.pricePerM);
      if (
        !best ||
        wasteMm < best.wasteMm - 0.5 ||
        (Math.abs(wasteMm - best.wasteMm) <= 0.5 && totalBarCost < best.totalBarCost)
      ) {
        best = { s, wasteMm, totalBarCost };
      }
    }

    const chosen = best.s;
    return {
      code: chosen.code,
      label: `${chosen.displayColour} (${chosen.code})`,
      pricePerM: chosen.pricePerM,
      stockStepMm: chosen.stockStepMm,
      unitWeight: chosen.unitWeight,
      isRollformer: !!chosen.isRollformer,
      barMm: chosen.barMm || 0,
      tooShort: false
    };
  }

  function getBarMmForEntry(stockEntry, row, slatSel) {
    if (stockEntry && stockEntry.lengthM > 0) return stockEntry.lengthM * 1000;
    if (stockEntry && StockHub.extractStockLengthM) {
      const parsed = StockHub.extractStockLengthM(stockEntry.desc);
      if (parsed > 0) return parsed * 1000;
    }
    if (row.stock_bar_mm > 0) return row.stock_bar_mm;
    if (row.stock_code === "@SLAT_CODE" && slatSel.stockStepMm > 0) return slatSel.stockStepMm * 2;
    return 6000;
  }

  function pickBestBarCandidate(candidateCodes, qty, lenMm, effMode, row, slatSel) {
    const clean = candidateCodes
      .map(c => String(c || "").trim().toUpperCase())
      .filter(c => c && c !== "-" && c !== "NONE");
    if (!clean.length) return null;
    if (clean.length === 1 || lenMm <= 0 || !row.waste_rule || row.waste_rule === "none") {
      return { code: clean[0], barMm: 0, multiCount: clean.length };
    }

    let best = null;
    for (const code of clean) {
      const entry = StockHub.getStockEntry(code);
      if (!entry && !(row.cost_fallback > 0)) continue;
      const barMm = getBarMmForEntry(entry, row, slatSel);
      const fitsSingle = lenMm <= barMm ? 0 : 1;
      const wasteMm = computeOffcutWasteMm(qty, lenMm, barMm, row.waste_rule);
      const unitCost = entry ? StockHub.resolveUnitCost(entry, effMode).unitCost : (row.cost_fallback || 0);
      const trueBarCost = (qty * (lenMm / 1000) * unitCost) + ((wasteMm / 1000) * unitCost);

      if (
        !best ||
        fitsSingle < best.fitsSingle ||
        (fitsSingle === best.fitsSingle && wasteMm < best.wasteMm - 0.5) ||
        (fitsSingle === best.fitsSingle && Math.abs(wasteMm - best.wasteMm) <= 0.5 && trueBarCost < best.trueBarCost)
      ) {
        best = { code, barMm, fitsSingle, wasteMm, trueBarCost, multiCount: clean.length };
      }
    }
    return best || { code: clean[0], barMm: 0, multiCount: clean.length };
  }

  function calculateBOM(inputW, inputH, opts) {
    const recipes = getRecipes();
    const prod = getProductById(opts.productId || SWS.state.activeProductId);
    if (!prod) return { valid: false, reason: "no_product", w: inputW, h: inputH };

    const optVals = Object.assign({}, opts.optionValues || {});
    const ctx = Object.assign({}, optVals, {
      W: inputW,
      H: inputH,
      OW: inputW,
      GH: inputH,
      guideH: inputH,
      clearW: inputW,
      clearH: inputH,
      overallH: inputH,
      epSize: 0,
      boxSize: 0,
      slatQty: 0,
      slats: 0,
      visibleSlats: 0,
      curtainW: inputW,
      curtainWidth: inputW,
      axleLen: inputW,
      axleLength: inputW,
      curtainWeightKg: 0,
      torqueNm: 0,
      hasSafetyBrake: false,
      hasSbShaft: false,
      guideNeedsPC: true,
      hoodNeedsPC: true,
      bottomNeedsPC: true
    });

    // 1. Box / Endplate lookup
    const prodEpRows = (recipes.boxEndplates || []).filter(r => r.product_id === prod.product_id);
    let epRow = null;
    if (prodEpRows.length) {
      epRow = prodEpRows.find(r => inputH >= r.min_h_mm && inputH <= r.max_h_mm) || null;
      if (!epRow) {
        return { valid: false, reason: "exceeds_endplate_height", w: inputW, h: inputH };
      }
      ctx.epSize = epRow.ep_size_mm || 0;
      ctx.boxSize = epRow.box_size_mm || epRow.ep_size_mm || 0;
    }

    // 2. Dimensional formulas
    ctx.clearW = Math.round(Expr.evalNum(prod.clear_w_formula, ctx, inputW));
    ctx.clearH = Math.round(Expr.evalNum(prod.clear_h_formula, ctx, inputH));
    ctx.overallH = Math.round(Expr.evalNum(prod.overall_h_formula, ctx, inputH + ctx.boxSize));
    ctx.slatQty = Math.max(0, Math.round(Expr.evalNum(prod.slat_qty_formula, ctx, 0)));
    ctx.slats = ctx.slatQty;
    ctx.visibleSlats = prod.slat_pitch_mm > 0 ? Math.floor(ctx.clearH / prod.slat_pitch_mm) : ctx.slatQty;
    ctx.curtainW = Math.max(0, Math.round(Expr.evalNum(prod.curtain_w_formula, ctx, inputW)));
    ctx.curtainWidth = ctx.curtainW;
    ctx.axleLen = Math.max(0, Math.round(Expr.evalNum(prod.axle_len_formula, ctx, inputW)));
    ctx.axleLength = ctx.axleLen;

    // 3. Estimate curtain weight & torque
    const slatSel = resolveBestSlatForCurtain(prod, ctx.slatQty, ctx.curtainW);
    if (slatSel.tooShort) {
      return { valid: false, reason: `exceeds_slat_width (max ${slatSel.barMm}mm)`, w: inputW, h: inputH };
    }
    const slatWeightPerM = slatSel.unitWeight || (StockHub.getStockEntry(slatSel.code)?.unitWeight || 0);
    const curtainWeightKg = ctx.slatQty * (ctx.curtainW / 1000) * slatWeightPerM;
    ctx.curtainWeightKg = curtainWeightKg;

    const baseDiaMm = prod.axle_diameter_mm || 60;
    const safetyFactor = prod.torque_safety_factor || 1.3;
    ctx.torqueNm = curtainWeightKg * 9.81 * (baseDiaMm / 2000) * safetyFactor;

    // 4. Axle & Safety Brake Lookup
    const prodAxleRows = (recipes.axlesSb || []).filter(r => r.product_id === prod.product_id);
    let axleRow = null;
    if (prodAxleRows.length) {
      axleRow = prodAxleRows.find(r =>
        inputW >= r.min_width_mm && inputW <= r.max_width_mm &&
        ctx.torqueNm >= r.min_torque_nm && ctx.torqueNm <= r.max_torque_nm &&
        ctx.curtainWeightKg >= r.min_weight_kg && ctx.curtainWeightKg <= r.max_weight_kg
      ) || null;
      if (!axleRow) {
        return { valid: false, reason: "exceeds_axle_sb", w: inputW, h: inputH };
      }
      if (axleRow.axle_dia_mm > 0 && axleRow.axle_dia_mm !== baseDiaMm) {
        ctx.torqueNm = curtainWeightKg * 9.81 * (axleRow.axle_dia_mm / 2000) * safetyFactor;
      }
      ctx.hasSafetyBrake = !!(axleRow.sb_code && axleRow.sb_code !== "-" && axleRow.sb_code !== "NONE");
      ctx.hasSbShaft = !!(axleRow.sb_shaft_code && axleRow.sb_shaft_code !== "-" && axleRow.sb_shaft_code !== "NONE");
    }

    // 5. Motor Lookup
    const motorGroup = String(ctx.motor_group || "default");
    const allMotorRows = (recipes.motors || []).filter(r => r.product_id === prod.product_id);
    let motorRow = null;
    if (allMotorRows.length) {
      const groupRows = allMotorRows.filter(r => r.motor_group === motorGroup || r.motor_group === "default" || r.motor_group === "*");
      motorRow = groupRows.find(r =>
        ctx.torqueNm >= r.min_torque_nm && ctx.torqueNm <= r.max_torque_nm &&
        ctx.curtainWeightKg >= r.min_weight_kg && ctx.curtainWeightKg <= r.max_weight_kg &&
        inputW <= r.max_width_mm && inputH <= r.max_height_mm
      ) || null;
      if (!motorRow) {
        return { valid: false, reason: "exceeds_motor", w: inputW, h: inputH };
      }
    }

    const tokenMap = {
      "@SLAT_CODE": slatSel.code,
      "@MOTOR_CODE": motorRow ? motorRow.motor_code : "",
      "@ENDPLATE_CODE": epRow ? epRow.endplate_code : "",
      "@BOX_TOP_CODE": epRow ? epRow.box_top_code : "",
      "@BOX_BOT_CODE": epRow ? epRow.box_bot_code : "",
      "@AXLE_CODE": axleRow ? axleRow.axle_code : "",
      "@SB_CODE": axleRow ? axleRow.sb_code : "",
      "@SB_SHAFT_CODE": axleRow ? axleRow.sb_shaft_code : "",
      "@COLLAR_CODE": axleRow ? axleRow.collar_code : ""
    };

    // 6. Evaluate BOM Recipe Rows
    const prodRecipeRows = (recipes.bomRecipes || []).filter(r => r.product_id === prod.product_id || r.product_id === "*");

    // Pre-resolve @GUIDE:, @HOOD:, @BOTTOM: tokens so *NeedsPC flags are ready regardless of row order
    const profileTokenMap = {};
    if (StockHub.findProfileCandidates) {
      for (const row of prodRecipeRows) {
        if (!Expr.evalBool(row.condition, ctx)) continue;
        const sc = row.stock_code;
        if (sc.startsWith("@GUIDE:") || sc.startsWith("@HOOD:") || sc.startsWith("@BOTTOM:")) {
          const parts = sc.split(":");
          const tokType = parts[0];
          const profKw = parts[1] || "";
          const millDef = parts[2] || "";
          const partType = tokType === "@HOOD" ? "hood" : (tokType === "@BOTTOM" ? "bottom" : "guide");
          const match = StockHub.findProfileCandidates(
            profKw, millDef, partType, SWS.state.selectedSlatOption, slatSel.code, prod.slat_filter_keyword
          );
          profileTokenMap[sc] = match;
          if (partType === "guide") ctx.guideNeedsPC = match.needsPC;
          else if (partType === "hood") ctx.hoodNeedsPC = match.needsPC;
          else if (partType === "bottom") ctx.bottomNeedsPC = match.needsPC;
        }
      }
    }

    const lines = [];
    const deferredPctRows = [];
    let materialTotal = 0;
    let wasteTotal = 0;
    let totalWeightKg = 0;

    prodRecipeRows.forEach((row, idx) => {
      if (!Expr.evalBool(row.condition, ctx)) return;

      let candidateCodes;
      if (profileTokenMap[row.stock_code]) {
        candidateCodes = profileTokenMap[row.stock_code].codes;
      } else {
        const rawResolved = tokenMap[row.stock_code] !== undefined ? tokenMap[row.stock_code] : row.stock_code;
        candidateCodes = String(rawResolved || "").split("|").map(s => s.trim().toUpperCase()).filter(Boolean);
      }
      if (!candidateCodes.length || candidateCodes[0] === "-" || candidateCodes[0] === "NONE") return;

      const qty = Math.max(0, Expr.evalNum(row.qty_formula, ctx, 0));
      if (qty <= 0) return;

      const lenMm = Math.max(0, Expr.evalNum(row.len_formula_mm, ctx, 0));
      const rawMode = row.unit_mode || "auto";
      const isIncluded = rawMode === "included" || rawMode === "no_cost";
      let effMode = rawMode;
      if (effMode === "auto" || isIncluded) effMode = lenMm > 0 ? "per_m" : "per_each";

      const picked = pickBestBarCandidate(candidateCodes, qty, lenMm, effMode, row, slatSel);
      if (!picked) return;
      const code = picked.code;
      const stockEntry = StockHub.getStockEntry(code);

      if (rawMode === "pct_bom" || rawMode === "pct_mat") {
        deferredPctRows.push({ row, idx, code, pct: qty, lenMm, stockEntry });
        return;
      }

      let unitCost = 0;
      let unitNote = "";
      if (isIncluded) {
        unitCost = 0;
        unitNote = "Included in kit (£0.00)";
      } else if (row.stock_code === "@SLAT_CODE" && slatSel.pricePerM > 0) {
        unitCost = slatSel.pricePerM;
        unitNote = `£${unitCost.toFixed(2)}/m`;
      } else if (stockEntry) {
        const resCost = StockHub.resolveUnitCost(stockEntry, effMode);
        unitCost = resCost.unitCost;
        unitNote = resCost.note;
      } else if (row.cost_fallback > 0) {
        unitCost = row.cost_fallback;
        unitNote = `Recipe fallback (£${unitCost.toFixed(2)})`;
      }

      if (picked.multiCount > 1 && picked.barMm > 0) {
        unitNote += ` • Best fit ${(picked.barMm / 1000).toFixed(1)}m`;
      }

      const isPerMetreMode = effMode === "per_m" || effMode === "direct_m";
      const matCost = (isPerMetreMode && lenMm > 0)
        ? qty * (lenMm / 1000) * unitCost
        : qty * unitCost;

      let wasteMm = 0;
      let wasteCost = 0;
      let wasteRuleText = "No waste";

      const skipSlatWaste = row.stock_code === "@SLAT_CODE" && slatSel.isRollformer;
      if (!skipSlatWaste && lenMm > 0 && row.waste_rule && row.waste_rule !== "none") {
        let barMm = (row.stock_code === "@SLAT_CODE" && slatSel.barMm > 0)
          ? slatSel.barMm
          : (picked.barMm > 0 ? picked.barMm : (row.stock_bar_mm || 0));
        if (barMm <= 0) {
          barMm = getBarMmForEntry(stockEntry, row, slatSel);
        }
        wasteMm = computeOffcutWasteMm(qty, lenMm, barMm, row.waste_rule);
        if (wasteMm > 0) {
          wasteRuleText = `${row.waste_rule === "half_bar" ? "Half" : "Full"} (${Math.round(wasteMm)}mm)`;
          if (opts.includeWaste) {
            wasteCost = (wasteMm / 1000) * unitCost;
          }
        }
      }

      const weightKg = StockHub.computeWeightKg(stockEntry, qty, lenMm);
      const lineTotal = matCost + wasteCost;
      materialTotal += matCost;
      wasteTotal += wasteCost;
      totalWeightKg += weightKg;

      const ruleTag = row.rule_tag || "F";
      const ruleClass = ruleTag === "W" ? "pill-w" : (ruleTag === "H" ? "pill-h" : (ruleTag === "W/H" ? "pill-l" : "pill-f"));

      const desc = row.desc_override || (stockEntry && stockEntry.desc) ||
        (row.stock_code === "@MOTOR_CODE" && motorRow ? motorRow.motor_name : code);

      lines.push({
        lineKey: `${idx}:${code}`,
        recipeRow: row,
        zone: row.zone || "Accessories",
        group: row.group_label || row.zone || "Component",
        code,
        desc,
        qty,
        lenMm,
        unitCost,
        unitLabel: isPerMetreMode ? "£ / m" : "£ each",
        unitNote,
        matCost,
        waste: wasteCost,
        wasteMm,
        wasteRule: wasteRuleText,
        lineTotal,
        weightKg,
        ruleTag,
        ruleClass
      });
    });

    const prePkgBase = materialTotal + wasteTotal;
    deferredPctRows.forEach(({ row, idx, code, pct, lenMm, stockEntry }) => {
      const matCost = prePkgBase * (pct / 100);
      const weightKg = StockHub.computeWeightKg(stockEntry, 1, lenMm);
      materialTotal += matCost;
      totalWeightKg += weightKg;

      const ruleTag = row.rule_tag || "F";
      const ruleClass = ruleTag === "W" ? "pill-w" : (ruleTag === "H" ? "pill-h" : (ruleTag === "W/H" ? "pill-l" : "pill-f"));
      const desc = row.desc_override || (stockEntry && stockEntry.desc) || code;

      lines.push({
        lineKey: `${idx}:${code}`,
        recipeRow: row,
        zone: row.zone || "Accessories",
        group: row.group_label || row.zone || "Component",
        code,
        desc,
        qty: 1,
        lenMm,
        unitCost: matCost,
        unitLabel: `${pct}% BOM`,
        unitNote: `${pct}% of £${prePkgBase.toFixed(2)}`,
        matCost,
        waste: 0,
        wasteMm: 0,
        wasteRule: "No waste",
        lineTotal: matCost,
        weightKg,
        ruleTag,
        ruleClass
      });
    });

    // 7. Manufacturing Time & Cost
    const build = String(ctx.build || "none");
    const isCurtainOnly = build === "curtain_only";
    const isAxleOnly = build === "axle_only";
    const owM = inputW / 1000;
    const ghM = inputH / 1000;
    const rate = opts.mfgHourlyRate !== undefined ? opts.mfgHourlyRate : 14;

    const mfgBreakdown = [];
    const addMfg = (name, formula, mins) => {
      mfgBreakdown.push({ name, formula, time: mins, cost: (mins / 60) * rate });
    };

    if (prod.mfg_prepick_min > 0) {
      addMfg("Pre-picking", `${prod.mfg_prepick_min} min`, prod.mfg_prepick_min);
    }
    if (!isAxleOnly) {
      const cutMins = (ctx.slatQty * owM) * (prod.mfg_cut_factor || 0);
      if (cutMins > 0) addMfg("Slat Cutting", `(${ctx.slatQty} * ${owM.toFixed(2)}m) * ${prod.mfg_cut_factor}`, cutMins);
      const asmMins = (ctx.slatQty * (prod.mfg_asm_per_slat || 0)) + (prod.mfg_asm_base || 0);
      if (asmMins > 0) addMfg("Curtain Assembly", `(${ctx.slatQty} * ${prod.mfg_asm_per_slat}) + ${prod.mfg_asm_base}`, asmMins);
      if (prod.mfg_bottom_min > 0) addMfg("Bottom Slat & Edge", `${prod.mfg_bottom_min} min`, prod.mfg_bottom_min);
    }
    if (!isCurtainOnly) {
      const axleMins = (owM * (prod.mfg_axle_per_m || 0)) + (prod.mfg_axle_base || 0)
        + (motorRow ? motorRow.extra_time_min : 0)
        + (axleRow ? axleRow.extra_time_min : 0);
      if (axleMins > 0) addMfg("Axle & Motor Assembly", `(${owM.toFixed(2)}m * ${prod.mfg_axle_per_m}) + ${prod.mfg_axle_base}`, axleMins);
    }
    if (build === "none") {
      const guideMins = (ghM * (prod.mfg_guide_per_m || 0)) + (prod.mfg_guide_base || 0);
      if (guideMins > 0) addMfg("Box & Guide Prep", `(${ghM.toFixed(2)}m * ${prod.mfg_guide_per_m}) + ${prod.mfg_guide_base}`, guideMins);
    }
    if (prod.mfg_pack_min > 0) {
      addMfg("Packing & Dispatch", `${prod.mfg_pack_min} min`, prod.mfg_pack_min);
    }

    const mfgTimeMin = mfgBreakdown.reduce((s, x) => s + x.time, 0);
    const mfgHours = mfgTimeMin / 60;
    const mfgCost = mfgHours * rate;

    // 8. Totals, Margin & Discount
    const bomCost = materialTotal + wasteTotal;
    const mFrac = Math.min(0.95, Math.max(0, (opts.marginPct || 0) / 100));
    const dFrac = Math.min(0.95, Math.max(0, (opts.discountPct || 0) / 100));
    const netCost = bomCost / (1 - mFrac);
    const retailPrice = netCost / (1 - dFrac);

    const view = SWS.state.activePriceView || "bom";
    const displayPrice = view === "net" ? netCost : (view === "retail" ? retailPrice : bomCost);

    return {
      valid: true,
      product: prod,
      w: inputW,
      h: inputH,
      ow: ctx.OW,
      gh: ctx.GH,
      clearW: ctx.clearW,
      clearH: ctx.clearH,
      overallH: ctx.overallH,
      epSize: ctx.epSize,
      boxSize: ctx.boxSize,
      slatQty: ctx.slatQty,
      visibleSlats: ctx.visibleSlats,
      curtainW: ctx.curtainW,
      axleLen: ctx.axleLen,
      curtainWeightKg,
      torqueNm: ctx.torqueNm,
      totalWeightKg,
      slatSel,
      motorName: motorRow ? motorRow.motor_name : "-",
      motorCode: motorRow ? motorRow.motor_code : "-",
      axleName: axleRow ? axleRow.axle_name : "-",
      axleCode: axleRow ? axleRow.axle_code : "-",
      sbName: axleRow ? (axleRow.sb_name || "None") : "None",
      hasSafetyBrake: ctx.hasSafetyBrake,
      optionValues: optVals,
      lines,
      materialTotal,
      wasteTotal,
      bomCost,
      netCost,
      retailPrice,
      displayPrice,
      mfgTimeMin,
      mfgHours,
      mfgCost,
      mfgRatePerHr: rate,
      mfgBreakdown
    };
  }

  SWS.Engine = {
    getRecipes,
    getProductById,
    getProductOptions,
    getGridWidths,
    getGridHeights,
    calculateBOM
  };
})(window);