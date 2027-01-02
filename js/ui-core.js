(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const StockHub = SWS.StockHub;
  const Recipes = SWS.Recipes;
  const Engine = SWS.Engine;
  const fmtGBP = SWS.fmtGBP;
  const escapeHtml = SWS.escapeHtml;

  function getGlobalOptions() {
    const prodId = SWS.state.activeProductId;
    const mfgRateEl = document.getElementById("mfgHourlyRate");
    return {
      productId: prodId,
      optionValues: SWS.state.optionValues[prodId] || {},
      includeWaste: document.getElementById("includeWaste").checked,
      marginPct: parseFloat(document.getElementById("marginPct").value) || 0,
      discountPct: parseFloat(document.getElementById("discountPct").value) || 0,
      mfgHourlyRate: mfgRateEl ? (mfgRateEl.value === "" ? 0 : (parseFloat(mfgRateEl.value) || 0)) : 14
    };
  }

  function updateStatusBadge() {
    const badge = document.getElementById("fileStatusBadge");
    const txt = document.getElementById("fileStatusText");
    if (!badge || !txt) return;
    badge.classList.remove("missing");
    txt.textContent = `${SWS.state.recipeSource} • ${SWS.state.stockSource}`;
  }

  function populateProductSelect() {
    const sel = document.getElementById("productSelect");
    if (!sel) return;
    const products = Engine.getRecipes().products || [];
    sel.innerHTML = products.map(p =>
      `<option value="${escapeHtml(p.product_id)}">${escapeHtml(p.product_name)}</option>`
    ).join("");
    if (!products.some(p => p.product_id === SWS.state.activeProductId) && products.length) {
      SWS.state.activeProductId = products[0].product_id;
    }
    sel.value = SWS.state.activeProductId;
  }

  function renderDynamicOptions() {
    const host = document.getElementById("dynamicOptionsHost");
    if (!host) return;
    const prodId = SWS.state.activeProductId;
    const optDefs = Engine.getProductOptions(prodId);

    if (!SWS.state.optionValues[prodId]) SWS.state.optionValues[prodId] = {};
    const vals = SWS.state.optionValues[prodId];

    let html = "";
    for (const def of optDefs) {
      if (def.control_type === "checkbox") {
        if (vals[def.option_key] === undefined) {
          vals[def.option_key] = String(def.default_value).toLowerCase() === "true";
        }
        html += `
          <label class="checkbox-label">
            <input type="checkbox" data-dyn-opt="${escapeHtml(def.option_key)}" ${vals[def.option_key] ? "checked" : ""} />
            ${escapeHtml(def.label)}
          </label>
        `;
      } else {
        const pairs = String(def.choices || "").split("|").filter(Boolean).map(chunk => {
          const idx = chunk.indexOf(":");
          return idx >= 0
            ? { val: chunk.slice(0, idx).trim(), label: chunk.slice(idx + 1).trim() }
            : { val: chunk.trim(), label: chunk.trim() };
        });
        if (vals[def.option_key] === undefined) {
          vals[def.option_key] = def.default_value || (pairs[0] ? pairs[0].val : "");
        }
        html += `
          <div class="control-group">
            <label for="dyn_${escapeHtml(def.option_key)}">${escapeHtml(def.label)}:</label>
            <select id="dyn_${escapeHtml(def.option_key)}" data-dyn-opt="${escapeHtml(def.option_key)}">
              ${pairs.map(c => `<option value="${escapeHtml(c.val)}" ${vals[def.option_key] === c.val ? "selected" : ""}>${escapeHtml(c.label)}</option>`).join("")}
            </select>
          </div>
        `;
      }
    }
    host.innerHTML = html;
  }

  function populateSlatColourDropdown() {
    const prod = Engine.getProductById(SWS.state.activeProductId);
    const groupEl = document.getElementById("slatColourGroup");
    const selEl = document.getElementById("slatColourSelect");
    if (!prod || !selEl) return;

    const kw = prod.slat_filter_keyword || "";
    const { slats, groups } = StockHub.getSlatsForKeyword(kw);
    SWS.state.slatList = slats;
    SWS.state.slatGroups = groups;

    if (!kw && !prod.default_slat_code) {
      if (groupEl) groupEl.classList.add("hidden");
      SWS.state.selectedSlatOption = "default";
      return;
    }
    if (groupEl) groupEl.classList.remove("hidden");

    const defEntry = StockHub.getStockEntry(prod.default_slat_code);
    const defPrice = defEntry ? StockHub.resolveUnitCost(defEntry, "per_m").unitCost : 0;

    let html = "";
    if (groups.length) {
      html += `<optgroup label="Collated Colour Groups (${escapeHtml(kw)})">`;
      groups.forEach(g => {
        const rangeTxt = Math.abs(g.maxPrice - g.minPrice) < 0.01
          ? `£${g.avgPrice.toFixed(2)}/m`
          : `Avg £${g.avgPrice.toFixed(2)}/m (£${g.minPrice.toFixed(2)}–£${g.maxPrice.toFixed(2)})`;
        html += `<option value="group:${escapeHtml(g.id)}">${escapeHtml(g.name)} (${g.slats.length}) — ${rangeTxt}</option>`;
      });
      html += `</optgroup>`;
    }

    if (slats.length) {
      html += `<optgroup label="Individual ${escapeHtml(kw)} Colours">`;
      slats.forEach(s => {
        html += `<option value="slat:${escapeHtml(s.code)}">${escapeHtml(s.displayColour)} (${escapeHtml(s.code)}) — £${s.pricePerM.toFixed(2)}/m</option>`;
      });
      html += `</optgroup>`;
    }

    html += `<optgroup label="Default"><option value="default">Default (${escapeHtml(prod.default_slat_code || "None")}${defPrice > 0 ? ` • £${defPrice.toFixed(2)}/m` : ""})</option></optgroup>`;
    selEl.innerHTML = html;

    const cur = SWS.state.selectedSlatOption;
    const valid = (cur.startsWith("group:") && groups.some(g => `group:${g.id}` === cur)) ||
                  (cur.startsWith("slat:") && slats.some(s => `slat:${s.code}` === cur)) ||
                  cur === "default";
    if (!valid) {
      const defHit = slats.find(s => s.code === prod.default_slat_code);
      SWS.state.selectedSlatOption = defHit ? `slat:${defHit.code}` : (groups.length ? `group:${groups[0].id}` : "default");
    }
    selEl.value = SWS.state.selectedSlatOption;
  }

  function applyTableScale() {
    const wrapper = document.getElementById("matrixWrapper");
    const table = document.getElementById("matrixTable");
    const zoomResetBtn = document.getElementById("zoomResetBtn");
    const fitPageBtn = document.getElementById("fitPageBtn");
    if (!wrapper || !table) return;

    const supportsZoom = "zoom" in document.documentElement.style;
    table.style.zoom = "";
    table.style.transform = "";
    table.style.transformOrigin = "";

    let scale = SWS.state.tableZoom || 1;
    if (SWS.state.fitPageActive) {
      const availW = wrapper.clientWidth - 6;
      const availH = wrapper.clientHeight - 6;
      const naturalW = table.scrollWidth;
      const naturalH = table.scrollHeight;
      if (naturalW > 0 && naturalH > 0 && availW > 0 && availH > 0) {
        scale = Math.max(0.2, Math.min(availW / naturalW, availH / naturalH, 1));
      } else {
        scale = 1;
      }
      SWS.state.tableZoom = scale;
    }

    if (Math.abs(scale - 1) > 0.001) {
      if (supportsZoom) {
        table.style.zoom = scale.toFixed(4);
      } else {
        table.style.transformOrigin = "top left";
        table.style.transform = `scale(${scale.toFixed(4)})`;
      }
    }

    if (zoomResetBtn) zoomResetBtn.textContent = `${Math.round(scale * 100)}%`;
    if (fitPageBtn) {
      fitPageBtn.classList.toggle("btn-active", SWS.state.fitPageActive);
      fitPageBtn.innerHTML = SWS.state.fitPageActive ? "&#10530; Fit: On" : "&#9974; Fit to Page";
    }
  }

  function renderMatrix() {
    const opts = getGlobalOptions();
    const prod = Engine.getProductById(opts.productId);
    if (!prod) return;

    const cwEl = document.getElementById("customW");
    const chEl = document.getElementById("customH");
    const cwLbl = document.getElementById("customWLbl");
    const chLbl = document.getElementById("customHLbl");
    if (cwLbl) cwLbl.textContent = prod.dim_mode === "clear_opening" ? "W:" : "OW:";
    if (chLbl) chLbl.textContent = prod.dim_mode === "clear_opening" ? "H:" : "Guide H:";
    if (cwEl) { cwEl.min = prod.min_w_mm; cwEl.max = prod.max_w_mm; }
    if (chEl) { chEl.min = prod.min_h_mm; chEl.max = prod.max_h_mm; }

    const widths = Engine.getGridWidths(prod);
    const heights = Engine.getGridHeights(prod);
    SWS.state.currentGridWidths = widths;
    SWS.state.currentGridHeights = heights;

    const matrixTabBtn = document.querySelector('.tab-btn[data-tab="matrixPanel"]');
    if (matrixTabBtn) matrixTabBtn.innerHTML = `Matrix (${widths.length}&times;${heights.length})`;

    const currentGrid = [];
    const validPrices = [];
    for (let hi = 0; hi < heights.length; hi++) {
      const row = [];
      for (let wi = 0; wi < widths.length; wi++) {
        const res = Engine.calculateBOM(widths[wi], heights[hi], opts);
        row.push(res);
        if (res.valid) validPrices.push(res.bomCost);
      }
      currentGrid.push(row);
    }
    SWS.state.currentGrid = currentGrid;

    const minCost = validPrices.length ? Math.min.apply(null, validPrices) : 0;
    const maxCost = validPrices.length ? Math.max.apply(null, validPrices) : 1;
    const span = Math.max(1, maxCost - minCost);

    const table = document.getElementById("matrixTable");
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    const corner = document.createElement("th");
    corner.className = "corner";
    corner.textContent = prod.dim_mode === "clear_opening" ? "H \\ W (mm)" : "Guide H \\ OW";
    headRow.appendChild(corner);

    widths.forEach((w, wi) => {
      const th = document.createElement("th");
      th.textContent = w;
      th.dataset.col = wi;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    currentGrid.forEach((row, hi) => {
      const tr = document.createElement("tr");
      tr.dataset.row = hi;
      const rHead = document.createElement("th");
      rHead.className = "row-head";
      rHead.textContent = heights[hi];
      tr.appendChild(rHead);

      row.forEach((res, wi) => {
        const td = document.createElement("td");
        td.dataset.row = hi;
        td.dataset.col = wi;
        if (!res.valid) {
          td.className = "na";
          td.textContent = "---";
        } else {
          if (SWS.state.activePriceView === "mfg") {
            td.textContent = `${Math.round(res.mfgTimeMin)}m / ${fmtGBP(res.mfgCost, false)}`;
          } else {
            td.textContent = fmtGBP(res.displayPrice, false);
          }
          const frac = (res.bomCost - minCost) / span;
          td.className = frac < 0.33 ? "tier-low" : (frac < 0.67 ? "tier-mid" : "tier-high");
          if (SWS.state.selectedCell && SWS.state.selectedCell.w === res.w && SWS.state.selectedCell.h === res.h) {
            td.classList.add("selected");
          }
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.innerHTML = "";
    table.classList.toggle("mfg-mode", SWS.state.activePriceView === "mfg");
    table.appendChild(thead);
    table.appendChild(tbody);
    applyTableScale();

    if (SWS.state.selectedCell) {
      const updated = Engine.calculateBOM(SWS.state.selectedCell.w, SWS.state.selectedCell.h, opts);
      if (updated.valid) SWS.Drawer.openDrawer(updated);
      else {
        document.getElementById("bomDrawer").classList.add("hidden");
        SWS.state.selectedCell = null;
      }
    }
  }

  function getRecipeStatusHtml(r) {
    const isTok = r.stock_code.startsWith("@");
    const condOk = SWS.Expr.validate(r.condition).ok;
    const qtyOk = SWS.Expr.validate(r.qty_formula).ok;
    const lenOk = SWS.Expr.validate(r.len_formula_mm).ok;
    if (!condOk || !qtyOk || !lenOk) {
      return { ok: false, html: `<span class="pill pill-err">Formula Error</span>` };
    }
    if (isTok) return { ok: true, html: `<span class="pill pill-l">Lookup Token</span>` };
    const codes = r.stock_code.split("|").map(s => s.trim()).filter(Boolean);
    const entries = codes.map(c => StockHub.getStockEntry(c)).filter(Boolean);
    if (entries.length === codes.length && entries.length > 0) {
      return { ok: true, html: `<span class="pill pill-ok">Matched (£${entries[0].costEach.toFixed(2)})</span>` };
    }
    if (r.cost_fallback > 0) {
      return { ok: true, html: `<span class="pill pill-f">Fallback (£${Number(r.cost_fallback).toFixed(2)})</span>` };
    }
    return { ok: false, html: `<span class="pill pill-err">Missing in Hub</span>` };
  }

  function buildValidatorHtml(recipes, prod) {
    const issues = Recipes.validateRecipes(recipes, prod.product_id);
    return issues.length
      ? `<div class="card" style="border-color:#fca5a5;background:#fef2f2;">
           <h3 style="color:#991b1b;">Recipe Validator Warnings (${issues.length})</h3>
           <table class="data-table">
             <thead><tr><th>Product</th><th>Item / Field</th><th>Issue</th></tr></thead>
             <tbody>${issues.map(i => `<tr><td><strong>${escapeHtml(i.scope)}</strong></td><td><code>${escapeHtml(i.item)}</code></td><td>${escapeHtml(i.message)}</td></tr>`).join("")}</tbody>
           </table>
         </div>`
      : `<div class="lookup-topbar" style="background:#ecfdf5;border-color:#a7f3d0;">
           <div class="info" style="color:#065f46;"><strong>&#10003; Recipe Validator Passed for ${escapeHtml(prod.product_name)}</strong>All formulas and stock codes matched cleanly against SWS Stock Hub.</div>
         </div>`;
  }

  function renderRecipesInspector() {
    const host = document.getElementById("recipesInspector");
    if (!host) return;
    const recipes = Engine.getRecipes();
    const prod = Engine.getProductById(SWS.state.activeProductId);
    if (!prod) return;
    if (SWS.Admin && SWS.Admin.populateStockDatalist) SWS.Admin.populateStockDatalist();

    const allRecipes = recipes.bomRecipes || [];
    const prodRecipes = allRecipes.filter(r => r.product_id === prod.product_id || r.product_id === "*");
    const prodEp = recipes.boxEndplates.filter(r => r.product_id === prod.product_id);
    const prodMotors = recipes.motors.filter(r => r.product_id === prod.product_id);
    const prodAxles = recipes.axlesSb.filter(r => r.product_id === prod.product_id);

    const zones = ["Axle & Box", "Curtain", "Guides", "Accessories"];
    const unitModes = ["auto", "per_each", "per_m", "direct_m", "whole_pack", "included", "pct_bom"];
    const wasteRules = ["none", "half_bar", "full_bar"];
    const ruleTags = ["F", "W", "H", "W/H"];

    host.innerHTML = `
      <div class="lookup-topbar">
        <div class="info">
          <strong>Product Recipe Editor &amp; Validator — ${escapeHtml(prod.product_name)}</strong>
          Edit any <code>BOM_Recipes</code> field inline below, add/delete lines, then export directly as an updated <strong>.xlsx</strong> or <strong>CSV</strong>.
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="recipesAddRowBtn">+ Add Recipe Row</button>
          <button type="button" class="btn btn-dark" id="recipesExportCsvBtn">&#8681; Export Product CSV</button>
          <button type="button" class="btn btn-green" id="recipesExportXlsxBtn">&#8681; Export Recipes (.xlsx)</button>
        </div>
      </div>
      <div id="recipesValHost">${buildValidatorHtml(recipes, prod)}</div>
      <div class="card">
        <h3>BOM_Recipes (${prodRecipes.length} rows) <span class="sub">Inline Editor &bull; Changes update Matrix &amp; Exports immediately</span></h3>
        <table class="data-table recipe-edit-table">
          <thead>
            <tr>
              <th>Zone</th>
              <th>Group</th>
              <th>Stock Code</th>
              <th>Condition</th>
              <th>Qty Formula</th>
              <th>Length (mm)</th>
              <th>Unit Mode</th>
              <th>Waste</th>
              <th class="num">Bar (mm)</th>
              <th class="num">Fallback &pound;</th>
              <th>Rule</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody id="recipesBomTbody">
            ${prodRecipes.map(r => {
              const gIdx = allRecipes.indexOf(r);
              const st = getRecipeStatusHtml(r);
              return `
                <tr class="${st.ok ? "" : "err-row"}" data-recipe-idx="${gIdx}">
                  <td style="min-width:105px;">
                    <select data-rec-field="zone">
                      ${zones.map(z => `<option value="${escapeHtml(z)}" ${r.zone === z ? "selected" : ""}>${escapeHtml(z)}</option>`).join("")}
                      ${!zones.includes(r.zone) ? `<option value="${escapeHtml(r.zone)}" selected>${escapeHtml(r.zone)}</option>` : ""}
                    </select>
                  </td>
                  <td style="min-width:85px;"><input type="text" data-rec-field="group_label" value="${escapeHtml(r.group_label)}" /></td>
                  <td style="min-width:118px;"><input type="text" class="rec-mono" data-rec-field="stock_code" list="stockHubCodeList" value="${escapeHtml(r.stock_code)}" /></td>
                  <td style="min-width:165px;"><input type="text" class="rec-mono" data-rec-field="condition" value="${escapeHtml(r.condition || "always")}" /></td>
                  <td style="min-width:125px;"><input type="text" class="rec-mono" data-rec-field="qty_formula" value="${escapeHtml(r.qty_formula)}" /></td>
                  <td style="min-width:95px;"><input type="text" class="rec-mono" data-rec-field="len_formula_mm" value="${escapeHtml(r.len_formula_mm)}" /></td>
                  <td style="min-width:92px;">
                    <select data-rec-field="unit_mode">
                      ${unitModes.map(u => `<option value="${escapeHtml(u)}" ${r.unit_mode === u ? "selected" : ""}>${escapeHtml(u)}</option>`).join("")}
                      ${!unitModes.includes(r.unit_mode) ? `<option value="${escapeHtml(r.unit_mode)}" selected>${escapeHtml(r.unit_mode)}</option>` : ""}
                    </select>
                  </td>
                  <td style="min-width:82px;">
                    <select data-rec-field="waste_rule">
                      ${wasteRules.map(w => `<option value="${escapeHtml(w)}" ${r.waste_rule === w ? "selected" : ""}>${escapeHtml(w)}</option>`).join("")}
                    </select>
                  </td>
                  <td style="width:68px;"><input type="number" class="rec-mono" data-rec-field="stock_bar_mm" min="0" step="10" value="${r.stock_bar_mm || 0}" style="text-align:right;" /></td>
                  <td style="width:70px;"><input type="number" class="rec-mono" data-rec-field="cost_fallback" min="0" step="0.001" value="${r.cost_fallback || 0}" style="text-align:right;" /></td>
                  <td style="width:62px;">
                    <select data-rec-field="rule_tag">
                      ${ruleTags.map(t => `<option value="${escapeHtml(t)}" ${r.rule_tag === t ? "selected" : ""}>${escapeHtml(t)}</option>`).join("")}
                    </select>
                  </td>
                  <td class="rec-status-cell" style="white-space:nowrap;">${st.html}</td>
                  <td><button type="button" class="btn-icon-del" data-rec-del="${gIdx}" title="Delete row">&times;</button></td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3>Box_Endplate_Lookup (${prodEp.length} rows)</h3>
        <table class="data-table">
          <thead><tr><th class="num">Min H</th><th class="num">Max H</th><th class="num">EP Size</th><th class="num">Box Size</th><th>EP Code</th><th>Box Top</th><th>Box Bot</th></tr></thead>
          <tbody>${prodEp.map(r => `<tr><td class="num">${r.min_h_mm}</td><td class="num">${r.max_h_mm}</td><td class="num">${r.ep_size_mm}</td><td class="num">${r.box_size_mm}</td><td><code>${escapeHtml(r.endplate_code)}</code></td><td><code>${escapeHtml(r.box_top_code)}</code></td><td><code>${escapeHtml(r.box_bot_code)}</code></td></tr>`).join("") || `<tr><td colspan="7">None configured</td></tr>`}</tbody>
        </table>
      </div>

      <div class="card">
        <h3>Motor_Lookup (${prodMotors.length} rows)</h3>
        <table class="data-table">
          <thead><tr><th>Group</th><th class="num">Torque (Nm)</th><th class="num">Weight (kg)</th><th class="num">Max W &times; H</th><th>Motor Code</th><th>Name</th><th class="num">+Mfg Min</th></tr></thead>
          <tbody>${prodMotors.map(r => `<tr><td>${escapeHtml(r.motor_group)}</td><td class="num">${r.min_torque_nm}&ndash;${r.max_torque_nm}</td><td class="num">${r.min_weight_kg}&ndash;${r.max_weight_kg}</td><td class="num">${r.max_width_mm} &times; ${r.max_height_mm}</td><td><code>${escapeHtml(r.motor_code)}</code></td><td>${escapeHtml(r.motor_name)}</td><td class="num">${r.extra_time_min}</td></tr>`).join("") || `<tr><td colspan="7">None configured</td></tr>`}</tbody>
        </table>
      </div>

      <div class="card">
        <h3>Axle_SafetyBrake_Lookup (${prodAxles.length} rows)</h3>
        <table class="data-table">
          <thead><tr><th class="num">Width (mm)</th><th class="num">Torque (Nm)</th><th>Axle Code</th><th class="num">Dia</th><th>Safety Brake</th><th>SB Shaft</th><th>Collar</th></tr></thead>
          <tbody>${prodAxles.map(r => `<tr><td class="num">${r.min_width_mm}&ndash;${r.max_width_mm}</td><td class="num">${r.min_torque_nm}&ndash;${r.max_torque_nm}</td><td><code>${escapeHtml(r.axle_code)}</code></td><td class="num">${r.axle_dia_mm}mm</td><td><code>${escapeHtml(r.sb_code || "-")}</code></td><td><code>${escapeHtml(r.sb_shaft_code || "-")}</code></td><td><code>${escapeHtml(r.collar_code || "-")}</code></td></tr>`).join("") || `<tr><td colspan="7">None configured</td></tr>`}</tbody>
        </table>
      </div>
    `;
  }

  function renderStockInspector() {
    const host = document.getElementById("stockInspector");
    if (!host) return;
    const prod = Engine.getProductById(SWS.state.activeProductId);
    const slats = SWS.state.slatList || [];
    const groups = SWS.state.slatGroups || [];

    const referencedCodes = new Set();
    const r = Engine.getRecipes();
    r.bomRecipes.filter(x => x.product_id === prod.product_id || x.product_id === "*").forEach(x => {
      if (!x.stock_code.startsWith("@")) {
        x.stock_code.split("|").map(c => c.trim()).filter(Boolean).forEach(c => referencedCodes.add(c));
      }
    });
    r.boxEndplates.filter(x => x.product_id === prod.product_id).forEach(x => {
      [x.endplate_code, x.box_top_code, x.box_bot_code].forEach(c => { if (c) referencedCodes.add(c); });
    });
    r.motors.filter(x => x.product_id === prod.product_id).forEach(x => { if (x.motor_code) referencedCodes.add(x.motor_code); });
    r.axlesSb.filter(x => x.product_id === prod.product_id).forEach(x => {
      [x.axle_code, x.sb_code, x.sb_shaft_code, x.collar_code].forEach(c => { if (c) referencedCodes.add(c); });
    });

    const refRows = Array.from(referencedCodes).sort().map(code => {
      const e = StockHub.getStockEntry(code);
      const hasImg = StockHub.hasPartImage(code);
      const hasPdf = !!StockHub.getPartPdfSrc(code);
      return `
        <tr class="${e ? "" : "err-row"}">
          <td><code><strong>${escapeHtml(code)}</strong></code></td>
          <td>${e ? escapeHtml(e.desc) : "<em>Not in SWS Stock Hub</em>"}</td>
          <td>${e ? escapeHtml(e.cfDesc || e.stockType || "-") : "-"}</td>
          <td class="num">${e ? fmtGBP(e.costEach, false) : "-"}</td>
          <td class="num">${e && e.unitWeight > 0 ? `${e.unitWeight.toFixed(3)} ${e.weightPerMetre ? "kg/m" : "kg/ea"}` : "-"}</td>
          <td>${hasImg ? `<span class="pill pill-ok">Yes</span>` : `<span class="pill pill-f">No</span>`}</td>
          <td>${hasPdf ? `<span class="pill pill-ok">Yes</span>` : `<span class="pill pill-f">No</span>`}</td>
        </tr>
      `;
    }).join("");

    host.innerHTML = `
      <div class="lookup-topbar">
        <div class="info">
          <strong>Live SWS Stock Hub Sync</strong>
          Source: <strong>${escapeHtml(SWS.state.stockSource)}</strong> &bull;
          Images loaded: <strong>${Object.keys(SWS.state.imageMap).length}</strong> &bull;
          PDFs loaded: <strong>${Object.keys(SWS.state.pdfMap).length}</strong>
        </div>
      </div>

      <div class="card">
        <h3>Stock Codes Referenced by ${escapeHtml(prod.product_name)}</h3>
        <table class="data-table">
          <thead><tr><th>Stock Code</th><th>Description</th><th>Stock Unit</th><th class="num">Stock Cost</th><th class="num">Weight</th><th>Image</th><th>PDF</th></tr></thead>
          <tbody>${refRows}</tbody>
        </table>
      </div>

      ${groups.length ? `
        <div class="card">
          <h3>Active ${escapeHtml(prod.slat_filter_keyword)} Slat Groups (${slats.length} colours)</h3>
          <table class="data-table">
            <thead><tr><th>Group</th><th class="num">Colours</th><th class="num">Range (&pound;/m)</th><th class="num">Avg (&pound;/m)</th><th>Included Colours</th></tr></thead>
            <tbody>${groups.map(g => `<tr><td><strong>${escapeHtml(g.name)}</strong></td><td class="num">${g.slats.length}</td><td class="num">&pound;${g.minPrice.toFixed(2)}&ndash;&pound;${g.maxPrice.toFixed(2)}</td><td class="num"><strong>&pound;${g.avgPrice.toFixed(2)}</strong></td><td style="font-size:11px;color:var(--text-muted);">${escapeHtml(g.slats.map(s => `${s.displayColour} (${s.code})`).join(", "))}</td></tr>`).join("")}</tbody>
          </table>
        </div>
      ` : ""}
    `;
  }

function refreshAll() {
    updateStatusBadge();
    populateProductSelect();
    renderDynamicOptions();
    populateSlatColourDropdown();
    renderRecipesInspector();
    renderStockInspector();
    if (SWS.SlatManager && SWS.SlatManager.render) SWS.SlatManager.render();
    renderMatrix();
  }

  // Inline editing & actions inside Product Recipes & Validator tab
  const recipesInspectorEl = document.getElementById("recipesInspector");

  function handleRecipeCellEdit(e, isCommit) {
    const inp = e.target.closest("[data-rec-field]");
    if (!inp) return;
    const tr = inp.closest("tr[data-recipe-idx]");
    if (!tr) return;
    const idx = parseInt(tr.dataset.recipeIdx, 10);
    const row = (Engine.getRecipes().bomRecipes || [])[idx];
    if (!row) return;

    const field = inp.dataset.recField;
    let val = inp.value;
    if (field === "stock_bar_mm" || field === "cost_fallback") {
      row[field] = SWS.num(val);
    } else if (field === "stock_code") {
      const upper = String(val || "").trim().toUpperCase();
      row[field] = upper;
      if (isCommit) inp.value = upper;
    } else {
      row[field] = String(val || "").trim();
    }

    if (field === "condition" || field === "qty_formula" || field === "len_formula_mm") {
      const chk = SWS.Expr.validate(row[field]);
      inp.classList.toggle("rec-bad", !chk.ok);
    }

    const st = getRecipeStatusHtml(row);
    tr.classList.toggle("err-row", !st.ok);
    const stCell = tr.querySelector(".rec-status-cell");
    if (stCell) stCell.innerHTML = st.html;

    const prod = Engine.getProductById(SWS.state.activeProductId);
    const valHost = document.getElementById("recipesValHost");
    if (prod && valHost) valHost.innerHTML = buildValidatorHtml(Engine.getRecipes(), prod);

    document.getElementById("fileStatusBadge")?.classList.add("dirty");
    renderMatrix();
    if (SWS.ImageLayout && SWS.ImageLayout.refreshIfOpen) SWS.ImageLayout.refreshIfOpen();
  }

  recipesInspectorEl?.addEventListener("input", e => {
    if (e.target.tagName === "INPUT") handleRecipeCellEdit(e, false);
  });
  recipesInspectorEl?.addEventListener("change", e => handleRecipeCellEdit(e, true));

  recipesInspectorEl?.addEventListener("click", e => {
    if (e.target.closest("#recipesAddRowBtn")) {
      SWS.Admin?.openAddRecipeModal({ productId: SWS.state.activeProductId, zone: "Accessories" }, () => {
        renderRecipesInspector();
        renderMatrix();
        SWS.ImageLayout?.refreshIfOpen?.();
      });
      return;
    }
    if (e.target.closest("#recipesExportCsvBtn")) {
      const prodId = SWS.state.activeProductId;
      const rows = (Engine.getRecipes().bomRecipes || []).filter(r => r.product_id === prodId);
      const header = ["product_id", "zone", "group_label", "stock_code", "desc_override", "condition", "qty_formula", "len_formula_mm", "unit_mode", "waste_rule", "stock_bar_mm", "cost_fallback", "rule_tag", "notes"];
      SWS.downloadCSV(`BOM_Recipes-${prodId}.csv`, [
        header,
        ...rows.map(r => [r.product_id, r.zone, r.group_label, r.stock_code, r.desc_override, r.condition, r.qty_formula, r.len_formula_mm, r.unit_mode, r.waste_rule, r.stock_bar_mm, r.cost_fallback, r.rule_tag, r.notes])
      ]);
      return;
    }
    if (e.target.closest("#recipesExportXlsxBtn")) {
      Recipes.exportRecipesXlsx();
      return;
    }
    const delBtn = e.target.closest("button[data-rec-del]");
    if (delBtn) {
      const idx = parseInt(delBtn.dataset.recDel, 10);
      const list = Engine.getRecipes().bomRecipes || [];
      const row = list[idx];
      if (!row) return;
      SWS.Admin?.openDeleteRecipeModal(row, () => {
        const curIdx = list.indexOf(row);
        if (curIdx >= 0) {
          list.splice(curIdx, 1);
          document.getElementById("fileStatusBadge")?.classList.add("dirty");
          renderRecipesInspector();
          renderMatrix();
          SWS.ImageLayout?.refreshIfOpen?.();
        }
      });
    }
  });

  // Toolbar & Matrix Event wiring
document.getElementById("productSelect").addEventListener("change", e => {
    SWS.state.activeProductId = e.target.value;
    SWS.state.selectedCell = null;
    document.getElementById("bomDrawer").classList.add("hidden");
    renderDynamicOptions();
    populateSlatColourDropdown();
    renderRecipesInspector();
    renderStockInspector();
    if (SWS.SlatManager && SWS.SlatManager.render) SWS.SlatManager.render();
    renderMatrix();
  });

  document.getElementById("dynamicOptionsHost").addEventListener("change", e => {
    const el = e.target.closest("[data-dyn-opt]");
    if (!el) return;
    const prodId = SWS.state.activeProductId;
    if (!SWS.state.optionValues[prodId]) SWS.state.optionValues[prodId] = {};
    SWS.state.optionValues[prodId][el.dataset.dynOpt] = el.type === "checkbox" ? el.checked : el.value;
    renderMatrix();
  });

  document.getElementById("slatColourSelect").addEventListener("change", e => {
    SWS.state.selectedSlatOption = e.target.value;
    renderMatrix();
  });

  document.querySelectorAll("#priceViewToggle .seg-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#priceViewToggle .seg-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      SWS.state.activePriceView = btn.dataset.view;
      renderMatrix();
    });
  });

  ["includeWaste", "marginPct", "discountPct", "mfgHourlyRate"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("change", renderMatrix);
    el.addEventListener("input", e => { if (e.target.type === "number") renderMatrix(); });
  });

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".view-panel").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
    });
  });

  const customToggle = document.getElementById("customSizeToggle");
  const customBox = document.getElementById("customSizeBox");
  const runCustom = () => {
    const opts = getGlobalOptions();
    const prod = Engine.getProductById(opts.productId);
    const cw = Math.round(parseFloat(document.getElementById("customW").value));
    const ch = Math.round(parseFloat(document.getElementById("customH").value));
    if (isNaN(cw) || isNaN(ch)) return alert("Enter valid numeric dimensions in mm.");
    if (cw < prod.min_w_mm || cw > prod.max_w_mm) return alert(`Width ${cw}mm is outside ${prod.min_w_mm}–${prod.max_w_mm}mm.`);
    if (ch < prod.min_h_mm || ch > prod.max_h_mm) return alert(`Height ${ch}mm is outside ${prod.min_h_mm}–${prod.max_h_mm}mm.`);
    const res = Engine.calculateBOM(cw, ch, opts);
    if (!res.valid) return alert(`Size unavailable (${res.reason}).`);
    document.querySelectorAll("table.matrix td.selected").forEach(el => el.classList.remove("selected"));
    SWS.Drawer.openDrawer(res);
  };
  customToggle.addEventListener("change", () => {
    customBox.classList.toggle("hidden", !customToggle.checked);
    if (customToggle.checked) runCustom();
  });
  document.getElementById("calcCustomBtn").addEventListener("click", runCustom);
  ["customW", "customH"].forEach(id => {
    document.getElementById(id).addEventListener("keydown", e => { if (e.key === "Enter") runCustom(); });
  });

  document.getElementById("fitPageBtn").addEventListener("click", () => {
    SWS.state.fitPageActive = !SWS.state.fitPageActive;
    if (!SWS.state.fitPageActive) SWS.state.tableZoom = 1;
    applyTableScale();
  });
  document.getElementById("zoomOutBtn").addEventListener("click", () => {
    SWS.state.fitPageActive = false;
    SWS.state.tableZoom = Math.max(0.2, Number(((SWS.state.tableZoom || 1) - 0.1).toFixed(2)));
    applyTableScale();
  });
  document.getElementById("zoomInBtn").addEventListener("click", () => {
    SWS.state.fitPageActive = false;
    SWS.state.tableZoom = Math.min(2.0, Number(((SWS.state.tableZoom || 1) + 0.1).toFixed(2)));
    applyTableScale();
  });
  document.getElementById("zoomResetBtn").addEventListener("click", () => {
    SWS.state.fitPageActive = false;
    SWS.state.tableZoom = 1;
    applyTableScale();
  });
  window.addEventListener("resize", () => { if (SWS.state.fitPageActive) applyTableScale(); });

  document.getElementById("exportGridBtn").addEventListener("click", () => {
    const prod = Engine.getProductById(SWS.state.activeProductId);
    const widths = SWS.state.currentGridWidths;
    const heights = SWS.state.currentGridHeights;
    const view = SWS.state.activePriceView;
    const rows = [["Height \\ Width (mm)", ...widths]];
    SWS.state.currentGrid.forEach((row, hi) => {
      rows.push([
        heights[hi],
        ...row.map(res => !res.valid ? "---" : (view === "mfg" ? `${res.mfgTimeMin.toFixed(2)}m / £${res.mfgCost.toFixed(2)}` : res.displayPrice.toFixed(2)))
      ]);
    });
    SWS.downloadCSV(`${prod.product_id}-${view}-grid.csv`, rows);
  });

  const recipeInput = document.getElementById("recipeInput");
  document.getElementById("importRecipeBtn").addEventListener("click", () => recipeInput.click());
  recipeInput.addEventListener("change", e => {
    if (e.target.files?.[0]) {
      Recipes.parseRecipeFile(e.target.files[0], () => refreshAll());
    }
    e.target.value = "";
  });

  document.getElementById("downloadRecipeTemplateBtn").addEventListener("click", () => {
    Recipes.exportRecipesXlsx();
  });

  const refreshStockBtn = document.getElementById("refreshStockBtn");
  refreshStockBtn.addEventListener("click", async () => {
    const prev = refreshStockBtn.innerHTML;
    refreshStockBtn.disabled = true;
    refreshStockBtn.textContent = "Refreshing...";
    try {
      const res = await StockHub.loadAll();
      if (!res.stockOk && !res.imgOk) {
        alert("Could not reach SWS Stock Hub.");
        return;
      }
      refreshAll();
    } finally {
      refreshStockBtn.disabled = false;
      refreshStockBtn.innerHTML = prev;
    }
  });

  document.getElementById("openStockHubBtn").addEventListener("click", () => {
    global.open(StockHub.HUB_BASE_URL, "_blank", "noopener");
  });

  const dropOverlay = document.getElementById("dropOverlay");
  window.addEventListener("dragover", e => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) {
      e.preventDefault();
      dropOverlay.classList.add("active");
    }
  });
  window.addEventListener("dragleave", e => { if (e.target === dropOverlay) dropOverlay.classList.remove("active"); });
  window.addEventListener("drop", e => {
    e.preventDefault();
    dropOverlay.classList.remove("active");
    const file = e.dataTransfer.files?.[0];
    if (!file || typeof XLSX === "undefined") return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const wb = XLSX.read(new Uint8Array(ev.target.result), { type: "array" });
        if (Recipes.isRecipeWorkbook(wb)) {
          Recipes.parseRecipeWorkbook(wb, file.name);
          refreshAll();
        } else if (StockHub.isStockWorkbook(wb)) {
          StockHub.parseStockWorkbook(wb, file.name);
          refreshAll();
        } else {
          alert("Workbook not recognised as Product-Recipes.xlsx or Stock .xlsx.");
        }
      } catch (err) {
        alert("Failed to load workbook: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  });

  const matrixTable = document.getElementById("matrixTable");
  const tooltip = document.getElementById("tooltip");
  let lastHoverCol = null;
  let lastHoverRow = null;

  matrixTable.addEventListener("mousemove", e => {
    const td = e.target.closest("td");
    if (!td) { tooltip.style.display = "none"; return; }
    const rIdx = parseInt(td.dataset.row, 10);
    const cIdx = parseInt(td.dataset.col, 10);
    if (isNaN(rIdx) || isNaN(cIdx)) return;

    if (lastHoverRow && lastHoverRow !== td.parentElement) lastHoverRow.classList.remove("row-hover");
    td.parentElement.classList.add("row-hover");
    lastHoverRow = td.parentElement;

    const th = matrixTable.querySelector(`thead th[data-col="${cIdx}"]`);
    if (lastHoverCol && lastHoverCol !== th) lastHoverCol.classList.remove("col-hover");
    if (th) { th.classList.add("col-hover"); lastHoverCol = th; }

    const res = SWS.state.currentGrid[rIdx]?.[cIdx];
    if (!res || !res.valid) {
      tooltip.innerHTML = `<div class="tt-title">${res ? `${res.w} &times; ${res.h} mm` : ""}</div>Out of capacity (${res ? res.reason : ""})`;
    } else {
      tooltip.innerHTML = `
        <div class="tt-title">${escapeHtml(res.product.product_name)} &bull; ${res.w} &times; ${res.h} mm</div>
        <div class="tt-price">BOM: ${fmtGBP(res.bomCost, false)} &bull; Net: ${fmtGBP(res.netCost, false)} &bull; Retail: ${fmtGBP(res.retailPrice, false)}</div>
        <div style="color:#c4b5fd;font-family:var(--mono);font-size:11.5px;margin-bottom:4px;">Mfg: ${res.mfgTimeMin.toFixed(1)} min &bull; ${fmtGBP(res.mfgCost, false)}</div>
        <div>Clear: <strong>${res.clearW} &times; ${res.clearH} mm</strong> &bull; Weight: <strong>${res.curtainWeightKg.toFixed(1)} kg</strong> (${res.torqueNm.toFixed(1)} Nm)</div>
        <div>Motor: <strong>${escapeHtml(res.motorName)}</strong> &bull; Axle: <strong>${escapeHtml(res.axleName)}</strong></div>
        <div>SB: <strong>${escapeHtml(res.sbName)}</strong> &bull; Box/EP: <strong>${res.epSize || "-"} mm</strong></div>
      `;
    }
    tooltip.style.display = "block";
    tooltip.style.left = Math.min(window.innerWidth - 370, e.clientX + 14) + "px";
    tooltip.style.top = Math.min(window.innerHeight - 200, e.clientY + 14) + "px";
  });

  matrixTable.addEventListener("mouseleave", () => {
    tooltip.style.display = "none";
    if (lastHoverRow) lastHoverRow.classList.remove("row-hover");
    if (lastHoverCol) lastHoverCol.classList.remove("col-hover");
  });

  matrixTable.addEventListener("click", e => {
    const td = e.target.closest("td");
    if (!td) return;
    const rIdx = parseInt(td.dataset.row, 10);
    const cIdx = parseInt(td.dataset.col, 10);
    const res = SWS.state.currentGrid[rIdx]?.[cIdx];
    if (!res || !res.valid) return;

    document.querySelectorAll("table.matrix td.selected").forEach(el => el.classList.remove("selected"));
    td.classList.add("selected");
    SWS.Drawer.openDrawer(res);
  });

  SWS.Core = {
    getGlobalOptions,
    applyTableScale,
    renderMatrix,
    renderRecipesInspector,
    refreshAll
  };

  async function initApp() {
    SWS.state.recipes = Recipes.createStarterRecipes();
    await Promise.all([
      StockHub.loadAll(),
      Recipes.tryAutoLoadRecipes()
    ]);
    refreshAll();
  }

  initApp();
})(window);