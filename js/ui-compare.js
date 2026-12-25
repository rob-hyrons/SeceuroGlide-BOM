(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const Engine = SWS.Engine;
  const fmtGBP = SWS.fmtGBP;
  const escapeHtml = SWS.escapeHtml;

  let hiddenKeys = new Set();
  let lastSize = null; // { w, h, source }

  function parseChoices(def) {
    return String(def.choices || "")
      .split("|")
      .filter(Boolean)
      .map(chunk => {
        const idx = chunk.indexOf(":");
        return idx >= 0
          ? { val: chunk.slice(0, idx).trim(), label: chunk.slice(idx + 1).trim() }
          : { val: chunk.trim(), label: chunk.trim() };
      });
  }

  function getActiveSize() {
    if (SWS.state.selectedCell && Number.isFinite(SWS.state.selectedCell.w) && Number.isFinite(SWS.state.selectedCell.h)) {
      return {
        w: SWS.state.selectedCell.w,
        h: SWS.state.selectedCell.h,
        source: "Selected Matrix Cell"
      };
    }
    const customToggle = document.getElementById("customSizeToggle");
    const cw = Math.round(parseFloat(document.getElementById("customW")?.value));
    const ch = Math.round(parseFloat(document.getElementById("customH")?.value));
    if (customToggle && customToggle.checked && !isNaN(cw) && !isNaN(ch)) {
      return { w: cw, h: ch, source: "Custom Size" };
    }
    return null;
  }

  function buildComparisonRows(w, h, scope) {
    const recipes = Engine.getRecipes();
    const products = recipes.products || [];
    const activeProd = Engine.getProductById(SWS.state.activeProductId);
    const activeOpts = (SWS.Core && SWS.Core.getGlobalOptions)
      ? SWS.Core.getGlobalOptions()
      : {
          optionValues: SWS.state.optionValues[SWS.state.activeProductId] || {},
          includeWaste: document.getElementById("includeWaste")?.checked ?? true,
          marginPct: parseFloat(document.getElementById("marginPct")?.value) || 0,
          discountPct: parseFloat(document.getElementById("discountPct")?.value) || 0,
          mfgHourlyRate: parseFloat(document.getElementById("mfgHourlyRate")?.value) || 14
        };

    const activeToolbarVals = activeOpts.optionValues || {};
    const savedSlatOpt = SWS.state.selectedSlatOption;
    const activeKeyword = activeProd ? (activeProd.slat_filter_keyword || "") : "";

    const results = [];
    const skipped = [];

    try {
      for (const prod of products) {
        if (w < prod.min_w_mm || w > prod.max_w_mm || h < prod.min_h_mm || h > prod.max_h_mm) {
          skipped.push(`${prod.product_name} (${prod.min_w_mm}–${prod.max_w_mm} × ${prod.min_h_mm}–${prod.max_h_mm})`);
          continue;
        }

        // Only reuse active slat colour if this product uses the same slat profile keyword
        const prodKeyword = prod.slat_filter_keyword || "";
        SWS.state.selectedSlatOption = (prodKeyword && prodKeyword === activeKeyword) ? savedSlatOpt : "default";

        const optDefs = Engine.getProductOptions(prod.product_id);
        const baseVals = {};
        let motorChoices = [{ val: "", label: "" }];
        let controlChoices = [{ val: "", label: "" }];

        for (const def of optDefs) {
          const choices = parseChoices(def);
          const prodSaved = (SWS.state.optionValues[prod.product_id] || {})[def.option_key];
          const toolbarVal = activeToolbarVals[def.option_key];
          const candidate = toolbarVal !== undefined ? toolbarVal : prodSaved;

          const pickDefaultOrMatch = () => {
            if (def.control_type === "checkbox") {
              return candidate !== undefined ? !!candidate : String(def.default_value).toLowerCase() === "true";
            }
            if (candidate !== undefined && choices.some(c => c.val === candidate)) return candidate;
            return def.default_value || (choices[0] ? choices[0].val : "");
          };

          if (def.option_key === "motor_group") {
            if (scope === "toolbar" || !choices.length) {
              const v = pickDefaultOrMatch();
              const hit = choices.find(c => c.val === v);
              motorChoices = [{ val: v, label: hit ? hit.label : v }];
            } else {
              motorChoices = choices;
            }
          } else if (def.option_key === "control") {
            if (scope === "all" && choices.length) {
              controlChoices = choices;
            } else if (choices.length) {
              const v = pickDefaultOrMatch();
              const hit = choices.find(c => c.val === v);
              controlChoices = [{ val: v, label: hit ? hit.label : v }];
            }
          } else {
            baseVals[def.option_key] = pickDefaultOrMatch();
          }
        }

        for (const m of motorChoices) {
          for (const c of controlChoices) {
            const optionValues = Object.assign({}, baseVals);
            if (m.val !== "") optionValues.motor_group = m.val;
            if (c.val !== "") optionValues.control = c.val;

            const bom = Engine.calculateBOM(w, h, {
              productId: prod.product_id,
              optionValues,
              includeWaste: activeOpts.includeWaste,
              marginPct: activeOpts.marginPct,
              discountPct: activeOpts.discountPct,
              mfgHourlyRate: activeOpts.mfgHourlyRate
            });

            if (!bom.valid) continue;

            const key = `${prod.product_id}|${m.val || "def"}|${c.val || "def"}`;
            results.push({
              key,
              prodName: prod.product_name,
              motorLabel: m.label || "",
              controlLabel: c.label || "",
              bom
            });
          }
        }
      }
    } finally {
      SWS.state.selectedSlatOption = savedSlatOpt;
    }

    return { results, skipped, activeOpts, activeProd };
  }

  function getMetric(item, sortBy) {
    if (sortBy === "net") return item.bom.netCost;
    if (sortBy === "retail") return item.bom.retailPrice;
    if (sortBy === "mfg") return item.bom.mfgTimeMin;
    return item.bom.bomCost;
  }

  function formatMetric(val, sortBy) {
    if (sortBy === "mfg") return `${Math.round(val)} min`;
    return fmtGBP(val, false);
  }

  function formatDiff(diff, sortBy) {
    if (sortBy === "mfg") return `+${Math.round(diff)} min`;
    return `+${fmtGBP(diff, false)}`;
  }

  function renderComparison() {
    if (!lastSize) return;

    const sortBy = document.getElementById("cmpSortBy").value || "bom";
    const scope = document.getElementById("cmpScope").value || "all";
    const { results, skipped, activeOpts } = buildComparisonRows(lastSize.w, lastSize.h, scope);

    results.sort((a, b) => getMetric(a, sortBy) - getMetric(b, sortBy));

    const visibleRows = results.filter(r => !hiddenKeys.has(r.key));
    const sortLabels = { bom: "BOM Cost", net: "Net Cost", retail: "Retail Price", mfg: "Mfg Time" };

    document.getElementById("compareModalTitle").textContent =
      `Price Comparison — ${lastSize.w} × ${lastSize.h} mm (${lastSize.source})`;

    const activeBuild = activeOpts.optionValues?.build || "none";
    const activeBox = activeOpts.optionValues?.box || "full";
    document.getElementById("compareModalSubtitle").textContent =
      `Build: ${activeBuild} • Box: ${activeBox} • Margin: ${activeOpts.marginPct}% • Disc: ${activeOpts.discountPct}% • Waste: ${activeOpts.includeWaste ? "On" : "Off"}`;

    document.getElementById("cmpCountText").textContent =
      `Showing ${visibleRows.length} of ${results.length} available options (ascending by ${sortLabels[sortBy]})`;

    const footerNote = document.getElementById("cmpFooterNote");
    footerNote.textContent = skipped.length
      ? `Untick any row to hide it & recalculate step increases. (Out of size range: ${skipped.join("; ")})`
      : "Untick any row to hide it from the comparison & recalculate step increases.";

    const table = document.getElementById("compareTable");
    if (!results.length) {
      table.innerHTML = `<tbody><tr><td style="padding:18px;text-align:center;color:var(--text-muted);">No products support ${lastSize.w} × ${lastSize.h} mm.</td></tr></tbody>`;
      return;
    }

    const baseVal = visibleRows.length ? getMetric(visibleRows[0], sortBy) : 0;

    let thead = `
      <thead>
        <tr>
          <th class="cmp-check-col">&#10003;</th>
          <th>Product &amp; Options</th>
          <th>Resolved Spec</th>
          <th class="cmp-num">BOM Cost</th>
          <th class="cmp-num">Net Cost</th>
          <th class="cmp-num">Retail Price</th>
          <th class="cmp-num">Mfg Time</th>
          <th class="cmp-num">Increase (${sortBy === "mfg" ? "min" : "&pound;"})</th>
          <th class="cmp-num">Increase (%)</th>
        </tr>
      </thead>
    `;

    let visIdx = 0;
    let prevVal = baseVal;

    const tbodyRows = results.map(item => {
      const checked = !hiddenKeys.has(item.key);
      const b = item.bom;
      const curVal = getMetric(item, sortBy);

      let incMain = `<span style="color:#94a3b8;">Hidden</span>`;
      let incPct = `<span style="color:#94a3b8;">—</span>`;

      if (checked) {
        if (visIdx === 0) {
          incMain = `<span class="cmp-step-pill base">Lowest</span>`;
          incPct = `<span class="cmp-step-pill base">Base (0.0%)</span>`;
        } else {
          const stepDiff = curVal - prevVal;
          const totalDiff = curVal - baseVal;
          const stepPct = prevVal > 0 ? (stepDiff / prevVal) * 100 : 0;
          const totalPct = baseVal > 0 ? (totalDiff / baseVal) * 100 : 0;

          incMain = `
            <span class="cmp-step-pill up">${formatDiff(stepDiff, sortBy)}</span>
            <div class="cmp-vs-lowest">vs lowest: ${formatDiff(totalDiff, sortBy)}</div>
          `;
          incPct = `
            <span class="cmp-step-pill up">+${stepPct.toFixed(1)}%</span>
            <div class="cmp-vs-lowest">vs lowest: +${totalPct.toFixed(1)}%</div>
          `;
        }
        prevVal = curVal;
        visIdx++;
      }

      const specLine2 = [
        b.epSize ? `${b.epSize}mm EP` : null,
        `${b.slatQty} slats`,
        `${b.curtainWeightKg.toFixed(1)} kg (${b.torqueNm.toFixed(1)} Nm)`,
        b.axleName && b.axleName !== "-" ? b.axleName : null,
        b.hasSafetyBrake ? b.sbName : null
      ].filter(Boolean).join(" • ");

      return `
        <tr class="${checked && visIdx === 1 ? "cmp-best-row" : ""}" style="${checked ? "" : "opacity:0.45;background:#f8fafc;"}">
          <td class="cmp-check-col">
            <input type="checkbox" data-cmp-key="${escapeHtml(item.key)}" ${checked ? "checked" : ""} />
          </td>
          <td>
            <div class="cmp-badges">
              <span class="cmp-badge cmp-badge-prod">${escapeHtml(item.prodName)}</span>
              ${item.motorLabel ? `<span class="cmp-badge cmp-badge-motor">${escapeHtml(item.motorLabel)}</span>` : ""}
              ${item.controlLabel ? `<span class="cmp-badge cmp-badge-ctrl">${escapeHtml(item.controlLabel)}</span>` : ""}
            </div>
          </td>
          <td>
            <div class="cmp-spec-main">${escapeHtml(b.motorName)}</div>
            <div class="cmp-spec-sub">${escapeHtml(specLine2)}</div>
          </td>
          <td class="cmp-num" style="${sortBy === "bom" ? "font-weight:700;" : ""}">${fmtGBP(b.bomCost, false)}</td>
          <td class="cmp-num" style="${sortBy === "net" ? "font-weight:700;" : ""}">${fmtGBP(b.netCost, false)}</td>
          <td class="cmp-num" style="${sortBy === "retail" ? "font-weight:700;" : ""}">${fmtGBP(b.retailPrice, false)}</td>
          <td class="cmp-num" style="${sortBy === "mfg" ? "font-weight:700;" : ""}">${Math.round(b.mfgTimeMin)}m / ${fmtGBP(b.mfgCost, false)}</td>
          <td class="cmp-num">${incMain}</td>
          <td class="cmp-num">${incPct}</td>
        </tr>
      `;
    }).join("");

    table.innerHTML = `${thead}<tbody>${tbodyRows}</tbody>`;
  }

  function printComparison() {
    if (!lastSize) return;
    const sortBy = document.getElementById("cmpSortBy").value || "bom";
    const scope = document.getElementById("cmpScope").value || "all";
    const { results, activeOpts } = buildComparisonRows(lastSize.w, lastSize.h, scope);
    results.sort((a, b) => getMetric(a, sortBy) - getMetric(b, sortBy));
    const visible = results.filter(r => !hiddenKeys.has(r.key));
    if (!visible.length) return alert("At least one row must be ticked to print.");

    const baseVal = getMetric(visible[0], sortBy);
    let prevVal = baseVal;

    const rowsHtml = visible.map((item, idx) => {
      const b = item.bom;
      const curVal = getMetric(item, sortBy);
      const stepDiff = idx === 0 ? 0 : curVal - prevVal;
      const totalDiff = idx === 0 ? 0 : curVal - baseVal;
      const stepPct = idx === 0 || prevVal <= 0 ? 0 : (stepDiff / prevVal) * 100;
      const totalPct = idx === 0 || baseVal <= 0 ? 0 : (totalDiff / baseVal) * 100;
      prevVal = curVal;

      const label = [item.prodName, item.motorLabel, item.controlLabel].filter(Boolean).join(" • ");
      return `
        <tr>
          <td><strong>${escapeHtml(label)}</strong></td>
          <td>${escapeHtml(b.motorName)} (${b.slatQty} slats, ${b.curtainWeightKg.toFixed(1)}kg)</td>
          <td class="num">${fmtGBP(b.bomCost, false)}</td>
          <td class="num">${fmtGBP(b.netCost, false)}</td>
          <td class="num">${fmtGBP(b.retailPrice, false)}</td>
          <td class="num">${Math.round(b.mfgTimeMin)} min</td>
          <td class="num">${idx === 0 ? "Lowest" : `${formatDiff(stepDiff, sortBy)} (vs low: ${formatDiff(totalDiff, sortBy)})`}</td>
          <td class="num">${idx === 0 ? "Base (0.0%)" : `+${stepPct.toFixed(1)}% (vs low: +${totalPct.toFixed(1)}%)`}</td>
        </tr>
      `;
    }).join("");

    const printSheet = document.getElementById("printSheet");
    printSheet.innerHTML = `
      <div class="print-header">
        <div>
          <h1>SWS Price Comparison — ${lastSize.w} &times; ${lastSize.h} mm</h1>
          <div class="print-sub">${escapeHtml(lastSize.source)} &bull; Margin ${activeOpts.marginPct}% &bull; Cust. Disc ${activeOpts.discountPct}% &bull; Waste ${activeOpts.includeWaste ? "On" : "Off"}</div>
        </div>
        <div class="print-meta-right">Printed ${new Date().toLocaleDateString("en-GB")}</div>
      </div>
      <table class="print-table">
        <thead>
          <tr>
            <th>Product &amp; Options</th>
            <th>Resolved Spec</th>
            <th class="num">BOM Cost</th>
            <th class="num">Net Cost</th>
            <th class="num">Retail Price</th>
            <th class="num">Mfg Time</th>
            <th class="num">Step Increase</th>
            <th class="num">Step %</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
    window.print();
  }

  function openCompareModal() {
    const size = getActiveSize();
    if (!size) {
      alert("Please click a cell in the Matrix (or tick Custom Size) first to compare prices.");
      return;
    }
    if (!lastSize || lastSize.w !== size.w || lastSize.h !== size.h) {
      hiddenKeys.clear();
    }
    lastSize = size;
    renderComparison();
    document.getElementById("compareModal").classList.add("active");
  }

  function closeCompareModal() {
    document.getElementById("compareModal").classList.remove("active");
  }

  // Wire UI events
  const openBtn = document.getElementById("comparePricesBtn");
  const closeBtn = document.getElementById("closeCompareModalBtn");
  const modalEl = document.getElementById("compareModal");

  if (openBtn) openBtn.addEventListener("click", openCompareModal);
  if (closeBtn) closeBtn.addEventListener("click", closeCompareModal);
  if (modalEl) {
    modalEl.addEventListener("click", e => {
      if (e.target === modalEl) closeCompareModal();
    });
  }

  document.getElementById("cmpSortBy")?.addEventListener("change", renderComparison);
  document.getElementById("cmpScope")?.addEventListener("change", renderComparison);
  document.getElementById("cmpShowAllBtn")?.addEventListener("click", () => {
    hiddenKeys.clear();
    renderComparison();
  });
  document.getElementById("cmpPrintBtn")?.addEventListener("click", printComparison);

  document.getElementById("compareTable")?.addEventListener("change", e => {
    const cb = e.target.closest("input[data-cmp-key]");
    if (!cb) return;
    if (cb.checked) hiddenKeys.delete(cb.dataset.cmpKey);
    else hiddenKeys.add(cb.dataset.cmpKey);
    renderComparison();
  });

  SWS.Compare = { openCompareModal, closeCompareModal, renderComparison };
})(window);