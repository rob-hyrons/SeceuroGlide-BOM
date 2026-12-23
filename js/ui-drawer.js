(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const StockHub = SWS.StockHub;
  const fmtGBP = SWS.fmtGBP;
  const escapeHtml = SWS.escapeHtml;

  function renderStockCodeBtnHtml(code) {
    const clean = String(code || "").trim();
    if (!clean || clean === "-") return "<code>-</code>";
    const hasImg = StockHub.hasPartImage(clean);
    if (hasImg) {
      return `<button type="button" class="stock-code-btn has-img" data-part-code="${escapeHtml(clean)}" title="Click to view part image, details &amp; PDF"><span class="cam-ico">&#128247;</span>${escapeHtml(clean)}</button>`;
    }
    return `<button type="button" class="stock-code-btn" data-part-code="${escapeHtml(clean)}" title="Click to view part details">${escapeHtml(clean)}</button>`;
  }

  function computeDrawerTotals() {
    const selectedCell = SWS.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return null;
    const res = selectedCell.result;
    const opts = SWS.Core.getGlobalOptions();
    const drawerState = SWS.state.drawerState;

    let matTotal = 0;
    let wasteTotal = 0;
    let weightTotal = 0;

    res.lines.forEach(l => {
      if (!drawerState.deselectedKeys.has(l.lineKey)) {
        matTotal += l.matCost;
        wasteTotal += l.waste;
        weightTotal += l.weightKg || 0;
      }
    });

    drawerState.customLines.forEach(cl => {
      if (cl.enabled) {
        matTotal += (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
      }
    });

    const bomCost = matTotal + wasteTotal;
    const mFrac = Math.min(0.95, Math.max(0, (opts.marginPct || 0) / 100));
    const dFrac = Math.min(0.95, Math.max(0, (opts.discountPct || 0) / 100));
    const netCost = bomCost / (1 - mFrac);
    const retailPrice = netCost / (1 - dFrac);

    return { matTotal, wasteTotal, weightTotal, bomCost, netCost, retailPrice, opts };
  }

  function refreshDrawerTotalsUI() {
    const t = computeDrawerTotals();
    if (!t) return;
    const res = SWS.state.selectedCell.result;
    const bomValEl = document.getElementById("sumBomVal");
    if (!bomValEl) return;

    bomValEl.textContent = fmtGBP(t.bomCost, false);
    document.getElementById("sumBomSub").textContent = `Mat: ${fmtGBP(t.matTotal, false)} • Waste: ${fmtGBP(t.wasteTotal, false)}`;
    document.getElementById("sumNetVal").textContent = fmtGBP(t.netCost, false);
    document.getElementById("sumNetSub").textContent = `Profit: ${fmtGBP(t.netCost - t.bomCost, false)}`;
    document.getElementById("sumRetVal").textContent = fmtGBP(t.retailPrice, false);
    document.getElementById("sumRetSub").textContent = `Less ${t.opts.discountPct}% = ${fmtGBP(t.netCost, false)}`;

    const matMfgEl = document.getElementById("sumMatPlusMfgVal");
    const matMfgSubEl = document.getElementById("sumMatPlusMfgSub");
    if (matMfgEl) {
      matMfgEl.textContent = fmtGBP(t.bomCost + res.mfgCost, false);
      matMfgSubEl.textContent = `BOM: ${fmtGBP(t.bomCost, false)} + Mfg: ${fmtGBP(res.mfgCost, false)}`;
    }

    const wtTxt = t.weightTotal > 0 ? ` | Weight: ${t.weightTotal.toFixed(1)}kg` : "";
    document.getElementById("drawerFooterNote").textContent =
      `BOM: ${fmtGBP(t.bomCost, false)} | Net: ${fmtGBP(t.netCost, false)} | Mfg: ${res.mfgTimeMin.toFixed(1)}m (${fmtGBP(res.mfgCost, false)})${wtTxt}`;
  }

  function renderCustomBomRowHtml(cl) {
    const lineTotal = (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
    return `
      <tr class="custom-bom-row ${cl.enabled ? "" : "deselected-row"}" data-custom-id="${cl.id}">
        <td class="cb-cell"><input type="checkbox" class="custom-line-cb" data-custom-id="${cl.id}" ${cl.enabled ? "checked" : ""} /></td>
        <td><input type="text" class="bom-edit-input bom-code-in" data-custom-id="${cl.id}" data-field="code" placeholder="Code" value="${escapeHtml(cl.code)}" /></td>
        <td><span class="pill pill-f">Accessories</span></td>
        <td><input type="text" class="bom-edit-input bom-desc-in" data-custom-id="${cl.id}" data-field="desc" placeholder="Description" value="${escapeHtml(cl.desc)}" /></td>
        <td class="num"><input type="number" class="bom-edit-input bom-num-in" data-custom-id="${cl.id}" data-field="qty" min="0" step="1" value="${cl.qty}" /></td>
        <td class="num">-</td>
        <td class="num"><input type="number" class="bom-edit-input bom-num-in" data-custom-id="${cl.id}" data-field="cost" min="0" step="0.01" title="Unit Cost (£)" value="${cl.cost}" /></td>
        <td class="num">-</td>
        <td class="num"><strong class="custom-line-total">${lineTotal.toFixed(2)}</strong></td>
        <td><span class="pill pill-l">Custom</span></td>
        <td class="action-cell"><button type="button" class="btn-icon-del" data-remove-custom="${cl.id}" title="Remove line">&times;</button></td>
      </tr>
    `;
  }

  function openDrawer(res) {
    const prod = res.product;
    const cellKey = `${prod.product_id}:${res.w}x${res.h}`;
    if (SWS.state.drawerState.cellKey !== cellKey) {
      SWS.state.drawerState = { cellKey, deselectedKeys: new Set(), customLines: [] };
    }

    SWS.state.selectedCell = { w: res.w, h: res.h, result: res };
    const opts = SWS.Core.getGlobalOptions();
    const drawer = document.getElementById("bomDrawer");
    const wasHidden = drawer.classList.contains("hidden");
    drawer.classList.remove("hidden");
    if (wasHidden && SWS.state.fitPageActive) setTimeout(SWS.Core.applyTableScale, 20);

    const dimLabel = prod.dim_mode === "clear_opening" ? "Clear Opening" : "Over Guide";
    document.getElementById("drawerTitle").textContent =
      `${prod.product_name} — ${dimLabel}: ${res.w} × ${res.h} mm`;
    document.getElementById("drawerSubtitle").textContent =
      `Clear: ${res.clearW} × ${res.clearH} mm • Overall H: ${res.overallH} mm • Slat: ${res.slatSel.label}`;

    const showMfgTab = SWS.state.activePriceView === "mfg";
    const mfgRowsHtml = res.mfgBreakdown.map(s => `
      <tr>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td><span class="formula-box">${escapeHtml(s.formula)}</span></td>
        <td class="num">${s.time.toFixed(2)} min</td>
        <td class="num"><strong>${fmtGBP(s.cost, false)}</strong></td>
      </tr>
    `).join("");

    const body = document.getElementById("drawerBody");
    body.innerHTML = `
      <div class="size-confirm-strip">
        <div class="size-confirm-item">
          <div class="lbl">Clear Opening</div>
          <div class="val">${res.clearW} &times; ${res.clearH} mm</div>
          <div class="hint">Overall H: ${res.overallH} mm</div>
        </div>
        <div class="size-confirm-item">
          <div class="lbl">Curtain (${prod.slat_pitch_mm}mm)</div>
          <div class="val">${res.slatQty} slats @ ${res.curtainW} mm</div>
          <div class="hint">${res.visibleSlats} visible &bull; ${res.curtainWeightKg.toFixed(1)} kg</div>
        </div>
        <div class="size-confirm-item">
          <div class="lbl">Motor &amp; Torque</div>
          <div class="val">${escapeHtml(res.motorName)}</div>
          <div class="hint">Est. Torque: ${res.torqueNm.toFixed(1)} Nm</div>
        </div>
        <div class="size-confirm-item">
          <div class="lbl">Axle / Box / SB</div>
          <div class="val">${escapeHtml(res.axleName)}</div>
          <div class="hint">Box/EP: ${res.epSize || "-"} mm &bull; SB: ${escapeHtml(res.sbName)}</div>
        </div>
      </div>

      <div class="drawer-tabs">
        <button type="button" class="drawer-tab-btn ${!showMfgTab ? "active" : ""}" data-drawer-pane="drawerBomPane">Materials BOM</button>
        <button type="button" class="drawer-tab-btn ${showMfgTab ? "active" : ""}" data-drawer-pane="drawerMfgPane">Mfg Time &amp; Cost</button>
      </div>

      <div id="drawerBomPane" class="drawer-pane ${!showMfgTab ? "active" : ""}">
        <div class="summary-grid">
          <div class="stat-card highlight">
            <div class="k">BOM Cost</div>
            <div class="v" id="sumBomVal">${fmtGBP(res.bomCost, false)}</div>
            <div class="sub" id="sumBomSub">Mat: ${fmtGBP(res.materialTotal, false)} &bull; Waste: ${fmtGBP(res.wasteTotal, false)}</div>
          </div>
          <div class="stat-card highlight-green">
            <div class="k">Net Cost (${opts.marginPct}% Margin)</div>
            <div class="v" id="sumNetVal">${fmtGBP(res.netCost, false)}</div>
            <div class="sub" id="sumNetSub">Profit: ${fmtGBP(res.netCost - res.bomCost, false)}</div>
          </div>
          <div class="stat-card highlight-amber">
            <div class="k">Retail Price (${opts.discountPct}% Disc.)</div>
            <div class="v" id="sumRetVal">${fmtGBP(res.retailPrice, false)}</div>
            <div class="sub" id="sumRetSub">Less ${opts.discountPct}% = ${fmtGBP(res.netCost, false)}</div>
          </div>
        </div>

        <table class="bom-table" id="bomLinesTable">
          <thead>
            <tr>
              <th class="cb-cell" title="Include/Exclude line">&#10003;</th>
              <th>Code (Photo)</th>
              <th>Zone</th>
              <th>Description</th>
              <th class="num">Qty</th>
              <th class="num">Len</th>
              <th class="num">Mat (&pound;)</th>
              <th class="num">Waste (&pound;)</th>
              <th class="num">Total (&pound;)</th>
              <th>Rule</th>
              <th>Waste Rule</th>
            </tr>
          </thead>
          <tbody id="bomLinesTbody">
            ${res.lines.map(l => {
              const isDeselected = SWS.state.drawerState.deselectedKeys.has(l.lineKey);
              const wPillClass = l.waste > 0 ? "pill-waste" : "pill-f";
              return `
                <tr class="${isDeselected ? "deselected-row" : ""}">
                  <td class="cb-cell"><input type="checkbox" class="bom-line-cb" data-line-key="${escapeHtml(l.lineKey)}" ${!isDeselected ? "checked" : ""} /></td>
                  <td>${renderStockCodeBtnHtml(l.code)}</td>
                  <td><span class="pill pill-f">${escapeHtml(l.zone)}</span></td>
                  <td>${escapeHtml(l.desc)}</td>
                  <td class="num">${l.qty}</td>
                  <td class="num">${l.lenMm ? Math.round(l.lenMm) : "-"}</td>
                  <td class="num">${l.matCost.toFixed(2)}</td>
                  <td class="num">${l.waste ? l.waste.toFixed(2) : "-"}</td>
                  <td class="num"><strong>${l.lineTotal.toFixed(2)}</strong></td>
                  <td><span class="pill ${l.ruleClass}">${escapeHtml(l.ruleTag)}</span></td>
                  <td><span class="pill ${wPillClass}">${escapeHtml(l.wasteRule)}</span></td>
                </tr>
              `;
            }).join("")}
            ${SWS.state.drawerState.customLines.map(cl => renderCustomBomRowHtml(cl)).join("")}
          </tbody>
        </table>

        <div class="bom-add-bar">
          <button type="button" class="btn btn-primary" id="addCustomBomLineBtn">+ Add Custom Line</button>
          <span style="font-size:11px;color:var(--text-muted);">Click any stock code to view its photo, details &amp; PDF drawing, or untick a row to exclude it.</span>
        </div>
      </div>

      <div id="drawerMfgPane" class="drawer-pane ${showMfgTab ? "active" : ""}">
        <div class="summary-grid">
          <div class="stat-card highlight-purple">
            <div class="k">Total Mfg Time</div>
            <div class="v">${res.mfgTimeMin.toFixed(2)} min</div>
            <div class="sub">${res.mfgHours.toFixed(2)} hours &bull; ${res.slatQty} slats</div>
          </div>
          <div class="stat-card highlight-amber">
            <div class="k">Manufacturing Cost</div>
            <div class="v">${fmtGBP(res.mfgCost, false)}</div>
            <div class="sub">Rate: ${fmtGBP(res.mfgRatePerHr, false)} / hr</div>
          </div>
          <div class="stat-card highlight-green">
            <div class="k">Materials + Mfg Cost</div>
            <div class="v" id="sumMatPlusMfgVal">${fmtGBP(res.bomCost + res.mfgCost, false)}</div>
            <div class="sub" id="sumMatPlusMfgSub">BOM: ${fmtGBP(res.bomCost, false)} + Mfg: ${fmtGBP(res.mfgCost, false)}</div>
          </div>
        </div>

        <table class="bom-table">
          <thead>
            <tr>
              <th>Process</th>
              <th>Formula</th>
              <th class="num">Time (min)</th>
              <th class="num">Cost (&pound;)</th>
            </tr>
          </thead>
          <tbody>${mfgRowsHtml}</tbody>
          <tfoot>
            <tr style="background:#f8fafc;font-weight:700;border-top:2px solid #94a3b8;">
              <td colspan="2">Total Manufacturing Time &amp; Cost</td>
              <td class="num">${res.mfgTimeMin.toFixed(2)} min</td>
              <td class="num">${fmtGBP(res.mfgCost, false)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;

    refreshDrawerTotalsUI();
  }

  const drawerBodyEl = document.getElementById("drawerBody");

  drawerBodyEl.addEventListener("change", e => {
    const stdCb = e.target.closest("input.bom-line-cb");
    if (stdCb) {
      const key = stdCb.dataset.lineKey;
      const tr = stdCb.closest("tr");
      if (stdCb.checked) {
        SWS.state.drawerState.deselectedKeys.delete(key);
        tr?.classList.remove("deselected-row");
      } else {
        SWS.state.drawerState.deselectedKeys.add(key);
        tr?.classList.add("deselected-row");
      }
      refreshDrawerTotalsUI();
      return;
    }

    const custCb = e.target.closest("input.custom-line-cb");
    if (custCb) {
      const id = parseInt(custCb.dataset.customId, 10);
      const cl = SWS.state.drawerState.customLines.find(c => c.id === id);
      const tr = custCb.closest("tr");
      if (cl) {
        cl.enabled = custCb.checked;
        tr?.classList.toggle("deselected-row", !cl.enabled);
        refreshDrawerTotalsUI();
      }
    }
  });

  drawerBodyEl.addEventListener("input", e => {
    const inp = e.target.closest("input.bom-edit-input");
    if (!inp) return;
    const id = parseInt(inp.dataset.customId, 10);
    const field = inp.dataset.field;
    const cl = SWS.state.drawerState.customLines.find(c => c.id === id);
    if (!cl) return;

    if (field === "code") cl.code = inp.value;
    else if (field === "desc") cl.desc = inp.value;
    else if (field === "qty") cl.qty = Math.max(0, parseFloat(inp.value) || 0);
    else if (field === "cost") cl.cost = Math.max(0, parseFloat(inp.value) || 0);

    const tr = inp.closest("tr");
    const totEl = tr?.querySelector(".custom-line-total");
    if (totEl) totEl.textContent = ((Number(cl.qty) || 0) * (Number(cl.cost) || 0)).toFixed(2);
    refreshDrawerTotalsUI();
  });

  drawerBodyEl.addEventListener("click", e => {
    const partBtn = e.target.closest("button[data-part-code]");
    if (partBtn) {
      const code = partBtn.dataset.partCode;
      const line = SWS.state.selectedCell?.result?.lines?.find(l => l.code === code) || null;
      StockHub.openPartModal(code, line);
      return;
    }

    const dTab = e.target.closest(".drawer-tab-btn");
    if (dTab) {
      drawerBodyEl.querySelectorAll(".drawer-tab-btn").forEach(b => b.classList.remove("active"));
      drawerBodyEl.querySelectorAll(".drawer-pane").forEach(p => p.classList.remove("active"));
      dTab.classList.add("active");
      document.getElementById(dTab.dataset.drawerPane)?.classList.add("active");
      return;
    }

    if (e.target.closest("#addCustomBomLineBtn")) {
      const cl = { id: SWS.state.nextCustomId++, enabled: true, code: "", desc: "", qty: 1, cost: 0 };
      SWS.state.drawerState.customLines.push(cl);
      const tbody = document.getElementById("bomLinesTbody");
      if (tbody) {
        tbody.insertAdjacentHTML("beforeend", renderCustomBomRowHtml(cl));
        tbody.querySelector(`tr[data-custom-id="${cl.id}"] input[data-field="code"]`)?.focus();
      }
      refreshDrawerTotalsUI();
      return;
    }

    const delBtn = e.target.closest("button[data-remove-custom]");
    if (delBtn) {
      const id = parseInt(delBtn.dataset.removeCustom, 10);
      SWS.state.drawerState.customLines = SWS.state.drawerState.customLines.filter(c => c.id !== id);
      delBtn.closest("tr")?.remove();
      refreshDrawerTotalsUI();
    }
  });

  document.getElementById("closeDrawerBtn").addEventListener("click", () => {
    document.getElementById("bomDrawer").classList.add("hidden");
    SWS.state.selectedCell = null;
    SWS.state.drawerState = { cellKey: null, deselectedKeys: new Set(), customLines: [] };
    document.querySelectorAll("table.matrix td.selected").forEach(el => el.classList.remove("selected"));
    if (SWS.state.fitPageActive) setTimeout(SWS.Core.applyTableScale, 20);
  });

  document.getElementById("openBomImageLayoutBtn").addEventListener("click", () => {
    SWS.ImageLayout.openBomImageLayoutModal();
  });

  document.getElementById("exportSingleBomBtn").addEventListener("click", () => {
    const selectedCell = SWS.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return;
    const res = selectedCell.result;
    const t = computeDrawerTotals();
    const opts = t.opts;
    const drawerState = SWS.state.drawerState;

    const activeStdRows = res.lines
      .filter(l => !drawerState.deselectedKeys.has(l.lineKey))
      .map(l => [l.code, l.zone, l.desc, l.qty, l.lenMm || "", l.matCost.toFixed(2), l.waste.toFixed(2), l.lineTotal.toFixed(2), l.ruleTag, l.wasteRule]);

    const activeCustomRows = drawerState.customLines
      .filter(cl => cl.enabled)
      .map(cl => {
        const lineTot = (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
        return [cl.code, "Accessories", cl.desc, cl.qty, "", lineTot.toFixed(2), "0.00", lineTot.toFixed(2), "Custom", "No waste"];
      });

    const mfgCsvRows = res.mfgBreakdown.map(s => [s.name, s.formula, `${s.time.toFixed(2)} min`, s.cost.toFixed(2)]);

    const rows = [
      ["Product", res.product.product_name, "Input Size", `${res.w}x${res.h}mm`, "Clear Opening", `${res.clearW}x${res.clearH}mm`, "Overall H", `${res.overallH}mm`, "Motor", res.motorName, "Axle", res.axleName, "Safety Brake", res.sbName],
      ["BOM Cost", t.bomCost.toFixed(2), `Net Cost (${opts.marginPct}% Margin)`, t.netCost.toFixed(2), `Retail Price (${opts.discountPct}% Disc)`, t.retailPrice.toFixed(2), "Mfg Time (min)", res.mfgTimeMin.toFixed(2), "Mfg Cost (£)", res.mfgCost.toFixed(2)],
      [],
      ["Stock Code", "Zone", "Description", "Qty", "Length (mm)", "Material (£)", "Waste (£)", "Total (£)", "Rule", "Waste Rule"],
      ...activeStdRows,
      ...activeCustomRows,
      [],
      ["", "", "", "", "TOTALS", t.matTotal.toFixed(2), t.wasteTotal.toFixed(2), t.bomCost.toFixed(2), "", ""],
      [],
      ["MANUFACTURING TIME BREAKDOWN", `Rate: £${res.mfgRatePerHr.toFixed(2)}/hr`],
      ["Process", "Formula", "Time (min)", "Cost (£)"],
      ...mfgCsvRows,
      ["TOTAL MFG", "", `${res.mfgTimeMin.toFixed(2)} min`, res.mfgCost.toFixed(2)]
    ];
    SWS.downloadCSV(`BOM-${res.product.product_id}-${res.w}x${res.h}.csv`, rows);
  });

  document.getElementById("printBomPdfBtn").addEventListener("click", () => {
    const selectedCell = SWS.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) {
      alert("Select a cell or calculate a custom size BOM first.");
      return;
    }
    const res = selectedCell.result;
    const t = computeDrawerTotals();
    const opts = t.opts;
    const drawerState = SWS.state.drawerState;
    const printSheet = document.getElementById("printSheet");

    const activeStdRows = res.lines
      .filter(l => !drawerState.deselectedKeys.has(l.lineKey))
      .map(l => `
        <tr>
          <td><code>${escapeHtml(l.code || "-")}</code></td>
          <td>${escapeHtml(l.zone)}</td>
          <td>${escapeHtml(l.desc)}</td>
          <td class="num">${l.qty}</td>
          <td class="num">${l.lenMm ? Math.round(l.lenMm) : "-"}</td>
          <td class="num">${l.matCost.toFixed(2)}</td>
          <td class="num">${l.waste ? l.waste.toFixed(2) : "-"}</td>
          <td class="num"><strong>${l.lineTotal.toFixed(2)}</strong></td>
          <td>${escapeHtml(l.ruleTag)}</td>
        </tr>
      `).join("");

    const activeCustomRows = drawerState.customLines
      .filter(cl => cl.enabled)
      .map(cl => {
        const lineTot = (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
        return `
          <tr>
            <td><code>${escapeHtml(cl.code || "-")}</code></td>
            <td>Accessories</td>
            <td>${escapeHtml(cl.desc || "Custom Item")}</td>
            <td class="num">${cl.qty}</td>
            <td class="num">-</td>
            <td class="num">${lineTot.toFixed(2)}</td>
            <td class="num">-</td>
            <td class="num"><strong>${lineTot.toFixed(2)}</strong></td>
            <td>Custom</td>
          </tr>
        `;
      }).join("");

    const mfgRows = res.mfgBreakdown.map(s => `
      <tr>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td><code>${escapeHtml(s.formula)}</code></td>
        <td class="num">${s.time.toFixed(2)} min</td>
        <td class="num">${fmtGBP(s.cost, false)}</td>
      </tr>
    `).join("");

    printSheet.innerHTML = `
      <div class="print-header">
        <div>
          <h1>${escapeHtml(res.product.product_name)} — Bill of Materials</h1>
          <div class="print-sub">
            Size: <strong>${res.w} &times; ${res.h} mm</strong> (Clear: ${res.clearW} &times; ${res.clearH} mm) &bull;
            Overall H: <strong>${res.overallH} mm</strong> &bull;
            Slat: <strong>${escapeHtml(res.slatSel.label)}</strong>
          </div>
        </div>
        <div class="print-meta-right">
          <div>Printed: ${escapeHtml(new Date().toLocaleDateString("en-GB"))}</div>
        </div>
      </div>

      <div class="print-spec-grid">
        <div class="print-spec-box"><div class="k">Clear Opening</div><div class="v">${res.clearW} &times; ${res.clearH} mm</div></div>
        <div class="print-spec-box"><div class="k">Curtain (${res.product.slat_pitch_mm}mm)</div><div class="v">${res.slatQty} slats @ ${res.curtainW} mm</div></div>
        <div class="print-spec-box"><div class="k">Motor</div><div class="v">${escapeHtml(res.motorName)}</div></div>
        <div class="print-spec-box"><div class="k">Axle / SB</div><div class="v">${escapeHtml(res.axleName)} / ${escapeHtml(res.sbName)}</div></div>
      </div>

      <div class="print-summary-grid">
        <div class="print-sum-card blue"><div class="k">BOM Cost</div><div class="v">${fmtGBP(t.bomCost, false)}</div><div class="sub">Mat: ${fmtGBP(t.matTotal, false)} &bull; Waste: ${fmtGBP(t.wasteTotal, false)}</div></div>
        <div class="print-sum-card green"><div class="k">Net Cost (${opts.marginPct}% Margin)</div><div class="v">${fmtGBP(t.netCost, false)}</div><div class="sub">Profit: ${fmtGBP(t.netCost - t.bomCost, false)}</div></div>
        <div class="print-sum-card amber"><div class="k">Retail Price (${opts.discountPct}% Disc.)</div><div class="v">${fmtGBP(t.retailPrice, false)}</div><div class="sub">Less ${opts.discountPct}% = ${fmtGBP(t.netCost, false)}</div></div>
        <div class="print-sum-card purple"><div class="k">Mfg Time &amp; Cost</div><div class="v">${res.mfgTimeMin.toFixed(1)} min / ${fmtGBP(res.mfgCost, false)}</div><div class="sub">${res.mfgHours.toFixed(2)} hrs @ ${fmtGBP(res.mfgRatePerHr, false)}/hr</div></div>
      </div>

      <div class="print-section-title">Bill of Materials</div>
      <table class="print-table">
        <thead>
          <tr><th>Code</th><th>Zone</th><th>Description</th><th class="num">Qty</th><th class="num">Len (mm)</th><th class="num">Mat (&pound;)</th><th class="num">Waste (&pound;)</th><th class="num">Total (&pound;)</th><th>Rule</th></tr>
        </thead>
        <tbody>${activeStdRows}${activeCustomRows}</tbody>
        <tfoot>
          <tr><td colspan="5" class="num">TOTALS</td><td class="num">${t.matTotal.toFixed(2)}</td><td class="num">${t.wasteTotal.toFixed(2)}</td><td class="num">${t.bomCost.toFixed(2)}</td><td></td></tr>
        </tfoot>
      </table>

      <div class="print-section-title">Manufacturing Time &amp; Cost Breakdown</div>
      <table class="print-table">
        <thead><tr><th>Process</th><th>Formula</th><th class="num">Time (min)</th><th class="num">Cost (&pound;)</th></tr></thead>
        <tbody>${mfgRows}</tbody>
        <tfoot><tr><td colspan="2" class="num">TOTAL MANUFACTURING</td><td class="num">${res.mfgTimeMin.toFixed(2)} min (${res.mfgHours.toFixed(2)} hrs)</td><td class="num">${fmtGBP(res.mfgCost, false)}</td></tr></tfoot>
      </table>
    `;

    const prevTitle = document.title;
    document.title = `BOM-${res.product.product_id}-${res.w}x${res.h}`;
    window.addEventListener("afterprint", () => {
      document.title = prevTitle;
      printSheet.innerHTML = "";
    }, { once: true });
    window.print();
  });

  SWS.Drawer = {
    openDrawer,
    computeDrawerTotals
  };
})(window);