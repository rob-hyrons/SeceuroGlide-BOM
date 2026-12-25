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
      hasSbShaft: false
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
    const slatSel = resolveSlatSelection(prod);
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
    const lines = [];
    let materialTotal = 0;
    let wasteTotal = 0;
    let totalWeightKg = 0;

    prodRecipeRows.forEach((row, idx) => {
      if (!Expr.evalBool(row.condition, ctx)) return;

      const resolvedCode = tokenMap[row.stock_code] !== undefined ? tokenMap[row.stock_code] : row.stock_code;
      const code = String(resolvedCode || "").trim().toUpperCase();
      if (!code || code === "-" || code === "NONE") return;

      const qty = Math.max(0, Expr.evalNum(row.qty_formula, ctx, 0));
      if (qty <= 0) return;

      const lenMm = Math.max(0, Expr.evalNum(row.len_formula_mm, ctx, 0));
      const stockEntry = StockHub.getStockEntry(code);

let effMode = row.unit_mode || "auto";
      const isIncluded = effMode === "included" || effMode === "no_cost";
      if (effMode === "auto" || isIncluded) effMode = lenMm > 0 ? "per_m" : "per_each";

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

      const matCost = (effMode === "per_m" && lenMm > 0)
        ? qty * (lenMm / 1000) * unitCost
        : qty * unitCost;

      let wasteMm = 0;
      let wasteCost = 0;
      let wasteRuleText = "No waste";

      if (lenMm > 0 && row.waste_rule && row.waste_rule !== "none") {
        let barMm = row.stock_bar_mm || 0;
        if (barMm <= 0) {
          if (row.stock_code === "@SLAT_CODE" && slatSel.stockStepMm > 0) {
            barMm = slatSel.stockStepMm * 2;
          } else if (stockEntry && stockEntry.lengthM > 0) {
            barMm = stockEntry.lengthM * 1000;
          } else {
            barMm = 6000;
          }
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
        zone: row.zone || "Accessories",
        group: row.group_label || row.zone || "Component",
        code,
        desc,
        qty,
        lenMm,
        unitCost,
        unitLabel: effMode === "per_m" ? "£ / m" : "£ each",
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
