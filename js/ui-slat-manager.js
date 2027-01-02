(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const StockHub = SWS.StockHub;
  const Engine = SWS.Engine;
  const escapeHtml = SWS.escapeHtml;

  const ALIGN_OPTIONS = [
    { val: "auto", label: "Auto Match" },
    { val: "mill", label: "Mill + Powder Coat" },
    { val: "white", label: "White (9016)" },
    { val: "black", label: "Black (9005)" },
    { val: "anthracite", label: "Anthracite (7016)" },
    { val: "graphite", label: "Graphite (7024)" },
    { val: "dark_brown", label: "Dark Brown (8014-8019)" },
    { val: "cream", label: "Cream (9001)" },
    { val: "green", label: "Green (6005-6009)" },
    { val: "chartwell", label: "Chartwell Green" },
    { val: "silver_grey", label: "Silver / Light Grey" },
    { val: "burgundy", label: "Burgundy" },
    { val: "blue", label: "Blue" }
  ];

  let selectedKw = "";
  let filterText = "";
  let statusFilter = "all";

  function getUniqueKeywords() {
    const prods = Engine.getRecipes().products || [];
    const seen = [];
    prods.forEach(p => {
      const k = String(p.slat_filter_keyword || "").trim().toUpperCase();
      if (k && !seen.includes(k)) seen.push(k);
    });
    return seen;
  }

  function ensureTiersPersisted(kw) {
    const recipes = Engine.getRecipes();
    recipes.slatGroups = recipes.slatGroups || [];
    const existing = recipes.slatGroups.filter(r => r.keyword === kw && r.row_type === "TIER");
    if (!existing.length) {
      const defs = StockHub.getSlatConfigRows(kw).tiers;
      defs.forEach(d => recipes.slatGroups.push(Object.assign({}, d)));
    }
    return recipes.slatGroups.filter(r => r.keyword === kw && r.row_type === "TIER");
  }

  function setMaxAgeSetting(kw, monthsVal) {
    const recipes = Engine.getRecipes();
    recipes.slatGroups = recipes.slatGroups || [];
    const m = Math.max(0, Math.round(Number(monthsVal) || 0));
    let row = recipes.slatGroups.find(r => r.keyword === kw && r.row_type === "SETTING" && r.id_or_code === "MAX_AGE_MONTHS");
    if (!row) {
      row = {
        keyword: kw,
        row_type: "SETTING",
        id_or_code: "MAX_AGE_MONTHS",
        label: "Max Last Issued Age (Months)",
        min_price: 0,
        max_price: m,
        excluded: false,
        group_id: "",
        guide_align: "auto",
        hood_align: "auto",
        bottom_slat_align: "auto",
        notes: "0 = no date limit"
      };
      recipes.slatGroups.push(row);
    } else {
      row.max_price = m;
    }
  }

  function ensureSlatOverrideRow(kw, code) {
    const recipes = Engine.getRecipes();
    recipes.slatGroups = recipes.slatGroups || [];
    const upperCode = String(code || "").trim().toUpperCase();
    let row = recipes.slatGroups.find(r => r.keyword === kw && r.row_type === "SLAT" && r.id_or_code === upperCode);
    if (!row) {
      row = {
        keyword: kw,
        row_type: "SLAT",
        id_or_code: upperCode,
        label: "",
        min_price: 0,
        max_price: 0,
        excluded: false,
        group_id: "",
        guide_align: "auto",
        hood_align: "auto",
        bottom_slat_align: "auto",
        notes: ""
      };
      recipes.slatGroups.push(row);
    }
    return row;
  }

  function findActiveGuideProfileForKeyword(kw) {
    const recipes = Engine.getRecipes();
    const prod = (recipes.products || []).find(p => String(p.slat_filter_keyword || "").trim().toUpperCase() === kw)
      || Engine.getProductById(SWS.state.activeProductId);
    if (!prod) return null;
    const gRow = (recipes.bomRecipes || []).find(r => r.product_id === prod.product_id && r.stock_code.startsWith("@GUIDE:"));
    if (!gRow) return null;
    const parts = gRow.stock_code.split(":");
    return { profKw: parts[1] || "", millDef: parts[2] || "" };
  }

  function renderAlignSelect(field, val) {
    const cur = String(val || "auto");
    const known = ALIGN_OPTIONS.some(o => o.val === cur);
    return `
      <select data-slat-field="${escapeHtml(field)}">
        ${ALIGN_OPTIONS.map(o => `<option value="${escapeHtml(o.val)}" ${cur === o.val ? "selected" : ""}>${escapeHtml(o.label)}</option>`).join("")}
        ${!known ? `<option value="${escapeHtml(cur)}" selected>Code: ${escapeHtml(cur)}</option>` : ""}
      </select>
    `;
  }

  function syncUiAfterChange() {
    document.getElementById("fileStatusBadge")?.classList.add("dirty");
    if (SWS.Core && SWS.Core.refreshAll) {
      const activeTab = document.querySelector(".tab-btn.active")?.dataset.tab;
      SWS.Core.refreshAll();
      if (activeTab === "slatManagerPanel") {
        document.querySelector('.tab-btn[data-tab="slatManagerPanel"]')?.click();
      }
    }
  }

  function render() {
    const host = document.getElementById("slatManagerInspector");
    if (!host) return;

    const kws = getUniqueKeywords();
    const activeProd = Engine.getProductById(SWS.state.activeProductId);
    const prodKw = activeProd ? String(activeProd.slat_filter_keyword || "").trim().toUpperCase() : "";
    if (!selectedKw || !kws.includes(selectedKw)) {
      selectedKw = prodKw || kws[0] || "";
    }

    if (!selectedKw) {
      host.innerHTML = `<div class="card">No <code>slat_filter_keyword</code> configured on any product.</div>`;
      return;
    }

    const { tiers } = StockHub.getSlatConfigRows(selectedKw);
    const maxAgeMonths = StockHub.getSlatMaxAgeMonths ? StockHub.getSlatMaxAgeMonths(selectedKw) : 24;
    const allRawSlats = StockHub.getAllRawSlatsForKeyword(selectedKw);
    const activeGrouped = StockHub.getSlatsForKeyword(selectedKw);
    const groupMap = new Map(activeGrouped.groups.map(g => [g.id, g]));
    const guideProf = findActiveGuideProfileForKeyword(selectedKw);

    const staleCount = allRawSlats.filter(s => s.isStaleDate).length;

    const visibleSlats = allRawSlats.filter(s => {
      if (statusFilter === "active" && (s.excluded || s.isStaleDate)) return false;
      if (statusFilter === "excluded" && !s.excluded) return false;
      if (statusFilter === "stale" && !s.isStaleDate) return false;
      if (filterText) {
        const q = filterText.toLowerCase();
        if (!s.code.toLowerCase().includes(q) && !s.desc.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const tierRowsHtml = tiers.map((t, idx) => {
      const grp = groupMap.get(t.id_or_code);
      const isSpecial = t.notes === "rollformer" || t.notes === "renolit";
      const count = grp ? grp.slats.length : 0;
      const rangeTxt = grp
        ? (Math.abs(grp.maxPrice - grp.minPrice) < 0.01 ? `£${grp.avgPrice.toFixed(2)}/m` : `Avg £${grp.avgPrice.toFixed(2)} (£${grp.minPrice.toFixed(2)}–£${grp.maxPrice.toFixed(2)})`)
        : "0 items";
      return `
        <tr data-tier-id="${escapeHtml(t.id_or_code)}">
          <td><code><strong>${escapeHtml(t.id_or_code)}</strong></code></td>
          <td><input type="text" data-tier-field="label" value="${escapeHtml(t.label)}" /></td>
          <td>
            <select data-tier-field="notes">
              <option value="rollformer" ${t.notes === "rollformer" ? "selected" : ""}>Rollformer (0 waste)</option>
              <option value="renolit" ${t.notes === "renolit" ? "selected" : ""}>Renolit / Woodgrain</option>
              <option value="tier" ${!isSpecial ? "selected" : ""}>Price Range Tier</option>
            </select>
          </td>
          <td class="num"><input type="number" data-tier-field="min_price" step="0.05" min="0" value="${t.min_price}" ${isSpecial ? "disabled" : ""} style="width:74px;text-align:right;" /></td>
          <td class="num"><input type="number" data-tier-field="max_price" step="0.05" min="0" value="${t.max_price}" ${isSpecial ? "disabled" : ""} style="width:74px;text-align:right;" /></td>
          <td class="num"><strong>${count}</strong></td>
          <td style="font-family:var(--mono);font-size:11px;">${escapeHtml(rangeTxt)}</td>
          <td>${tiers.length > 1 ? `<button type="button" class="btn-icon-del" data-del-tier="${idx}" title="Remove group">&times;</button>` : ""}</td>
        </tr>
      `;
    }).join("");

    const slatRowsHtml = visibleSlats.map(s => {
      const autoGroup = StockHub.assignSlatToTier(s, tiers);
      const effectiveGroupId = s.groupOverride || (autoGroup ? autoGroup.id_or_code : "");
      const typeBadge = s.slatCategory === "rollformer"
        ? `<span class="slat-mgr-badge rf">Rollformer (No Waste)</span>`
        : (s.slatCategory === "renolit"
            ? `<span class="slat-mgr-badge ren">${s.isCutToSize ? "Renolit Cut-to-Size (No Waste)" : `Renolit (${s.stockLenM}m)`}</span>`
            : `<span class="slat-mgr-badge bar">Stock Bar (${s.stockLenM}m)</span>`);

      const dateHtml = s.lastIssued
        ? (s.isStaleDate
            ? `<span class="slat-mgr-badge pc" title="Older than ${maxAgeMonths} months — hidden from colour dropdown">${escapeHtml(s.lastIssued)} (Stale)</span>`
            : `<span style="font-family:var(--mono);font-size:11px;">${escapeHtml(s.lastIssued)}</span>`)
        : `<span style="color:var(--text-muted);font-size:11px;">-</span>`;

      let guidePreviewHtml = "";
      if (guideProf && !s.excluded && !s.isStaleDate) {
        const gRes = StockHub.findProfileCandidates(guideProf.profKw, guideProf.millDef, "guide", `slat:${s.code}`, s.code, selectedKw);
        guidePreviewHtml = gRes.needsPC
          ? `<span class="slat-mgr-badge pc" style="margin-top:2px;">&rarr; ${escapeHtml(gRes.codes[0] || "Mill")} + PC</span>`
          : `<span class="slat-mgr-badge rf" style="margin-top:2px;">&rarr; ${escapeHtml(gRes.codes.join("/"))} (Pre-coated)</span>`;
      }

      const isHiddenFromDropdown = s.excluded || s.isStaleDate;
      return `
        <tr class="${isHiddenFromDropdown ? "slat-mgr-excluded" : ""}" data-slat-code="${escapeHtml(s.code)}">
          <td style="text-align:center;"><input type="checkbox" data-slat-active="1" ${!s.excluded ? "checked" : ""} /></td>
          <td><code><strong>${escapeHtml(s.code)}</strong></code></td>
          <td>${escapeHtml(s.desc)}</td>
          <td class="num" style="font-family:var(--mono);"><strong>&pound;${s.pricePerM.toFixed(2)}</strong></td>
          <td>${dateHtml}</td>
          <td>${typeBadge}</td>
          <td style="min-width:190px;">
            <div style="display:flex;gap:3px;align-items:center;">
              <select data-slat-field="group_id">
                <option value="" ${!s.groupOverride ? "selected" : ""}>Auto (${escapeHtml(autoGroup ? autoGroup.label : "-")})</option>
                ${tiers.map(t => `<option value="${escapeHtml(t.id_or_code)}" ${s.groupOverride === t.id_or_code ? "selected" : ""}>${escapeHtml(t.label)}</option>`).join("")}
              </select>
              <button type="button" class="btn" data-slat-move="-1" data-cur-grp="${escapeHtml(effectiveGroupId)}" style="padding:2px 6px;font-size:11px;" title="Move up one group">&uarr;</button>
              <button type="button" class="btn" data-slat-move="1" data-cur-grp="${escapeHtml(effectiveGroupId)}" style="padding:2px 6px;font-size:11px;" title="Move down one group">&darr;</button>
            </div>
          </td>
          <td style="min-width:155px;">
            ${renderAlignSelect("guide_align", s.guideAlign)}
            <div>${guidePreviewHtml}</div>
          </td>
          <td style="min-width:145px;">${renderAlignSelect("hood_align", s.hoodAlign)}</td>
          <td style="min-width:145px;">${renderAlignSelect("bottom_slat_align", s.bottomSlatAlign)}</td>
        </tr>
      `;
    }).join("");

    host.innerHTML = `
      <div class="lookup-topbar">
        <div class="info">
          <strong>Slat Groups &amp; Colour Alignment Manager</strong>
          Filter colours by <strong>Last Issued</strong> age, exclude non-slat items, manage <strong>Rollformer</strong> / <strong>Renolit</strong> / <strong>Price Tiers</strong>, and align Guide / Hood / Bottom Slat finishes. Stored in the <strong>Slat_Groups</strong> tab on export.
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <label style="font-size:12px;font-weight:700;">Keyword:</label>
          <select id="slatMgrKwSelect">
            ${kws.map(k => `<option value="${escapeHtml(k)}" ${k === selectedKw ? "selected" : ""}>${escapeHtml(k)}</option>`).join("")}
          </select>
          <label for="slatMgrMaxAgeInput" style="font-size:12px;font-weight:700;" title="Hide colours not issued within X months (0 = show all)">Last Issued &le; (months):</label>
          <input type="number" id="slatMgrMaxAgeInput" min="0" max="240" step="1" value="${maxAgeMonths}" style="width:62px;font-family:var(--mono);font-weight:700;" />
          <button type="button" class="btn btn-green" id="slatMgrExportXlsxBtn">&#8681; Export Recipes (.xlsx)</button>
        </div>
      </div>

      <div class="card">
        <h3>
          <span>1. Slat Colour Groups &amp; Price Tiers (${escapeHtml(selectedKw)})</span>
          <span style="display:flex;gap:8px;">
            <button type="button" class="btn btn-primary" id="slatMgrAddTierBtn">+ Add Price Tier</button>
            <button type="button" class="btn" id="slatMgrResetTiersBtn">Reset Defaults</button>
          </span>
        </h3>
        <table class="data-table recipe-edit-table">
          <thead>
            <tr>
              <th>Group ID</th><th>Group Name</th><th>Category</th>
              <th class="num">Min &pound;/m</th><th class="num">Max &pound;/m</th>
              <th class="num">Colours</th><th>Live Avg / Range</th><th></th>
            </tr>
          </thead>
          <tbody id="slatMgrTiersBody">${tierRowsHtml}</tbody>
        </table>
      </div>

      <div class="card">
        <h3>
          <span>2. Individual Slat Colours &amp; Alignments (${visibleSlats.length} shown of ${allRawSlats.length}${staleCount ? ` &bull; ${staleCount} hidden by >${maxAgeMonths}m filter` : ""})</span>
          <span style="display:flex;gap:8px;align-items:center;">
            <input type="text" id="slatMgrSearchInput" placeholder="Search code or colour..." value="${escapeHtml(filterText)}" style="width:180px;" />
            <select id="slatMgrStatusFilter">
              <option value="all" ${statusFilter === "all" ? "selected" : ""}>All (${allRawSlats.length})</option>
              <option value="active" ${statusFilter === "active" ? "selected" : ""}>Active in Dropdown</option>
              <option value="stale" ${statusFilter === "stale" ? "selected" : ""}>Stale (&gt; ${maxAgeMonths}m) (${staleCount})</option>
              <option value="excluded" ${statusFilter === "excluded" ? "selected" : ""}>Manually Excluded</option>
            </select>
          </span>
        </h3>
        <table class="data-table recipe-edit-table">
          <thead>
            <tr>
              <th style="text-align:center;">Active</th>
              <th>Code</th>
              <th>Description</th>
              <th class="num">&pound;/m</th>
              <th>Last Issued</th>
              <th>Type / Waste</th>
              <th>Group Assignment</th>
              <th>Guide Align</th>
              <th>Hood / Box Align</th>
              <th>Bottom Slat Align</th>
            </tr>
          </thead>
          <tbody id="slatMgrSlatsBody">${slatRowsHtml || `<tr><td colspan="10" style="text-align:center;padding:12px;">No matching items found.</td></tr>`}</tbody>
        </table>
      </div>
    `;
  }

  const hostEl = document.getElementById("slatManagerInspector");

  hostEl?.addEventListener("change", e => {
    if (e.target.id === "slatMgrKwSelect") {
      selectedKw = e.target.value;
      render();
      return;
    }
    if (e.target.id === "slatMgrStatusFilter") {
      statusFilter = e.target.value;
      render();
      return;
    }
    if (e.target.id === "slatMgrMaxAgeInput") {
      setMaxAgeSetting(selectedKw, e.target.value);
      syncUiAfterChange();
      render();
      return;
    }

    const tierTr = e.target.closest("tr[data-tier-id]");
    if (tierTr && e.target.dataset.tierField) {
      const tiers = ensureTiersPersisted(selectedKw);
      const row = tiers.find(t => t.id_or_code === tierTr.dataset.tierId);
      if (!row) return;
      const f = e.target.dataset.tierField;
      row[f] = (f === "min_price" || f === "max_price") ? SWS.num(e.target.value) : String(e.target.value || "").trim();
      syncUiAfterChange();
      render();
      return;
    }

    const slatTr = e.target.closest("tr[data-slat-code]");
    if (slatTr) {
      const ov = ensureSlatOverrideRow(selectedKw, slatTr.dataset.slatCode);
      if (e.target.dataset.slatActive) {
        ov.excluded = !e.target.checked;
      } else if (e.target.dataset.slatField) {
        ov[e.target.dataset.slatField] = e.target.value;
      }
      syncUiAfterChange();
      render();
    }
  });

  hostEl?.addEventListener("input", e => {
    if (e.target.id === "slatMgrSearchInput") {
      filterText = e.target.value;
      render();
      const inp = document.getElementById("slatMgrSearchInput");
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
  });

  hostEl?.addEventListener("click", e => {
    if (e.target.closest("#slatMgrExportXlsxBtn")) {
      SWS.Recipes.exportRecipesXlsx();
      return;
    }
    if (e.target.closest("#slatMgrAddTierBtn")) {
      const tiers = ensureTiersPersisted(selectedKw);
      const recipes = Engine.getRecipes();
      const n = tiers.filter(t => t.notes === "tier").length + 1;
      const lastMax = tiers.filter(t => t.notes === "tier").slice(-1)[0]?.max_price || 3;
      recipes.slatGroups.push({
        keyword: selectedKw,
        row_type: "TIER",
        id_or_code: `G_T${n}_${Date.now().toString(36).slice(-3).toUpperCase()}`,
        label: `Tier ${n}`,
        min_price: lastMax === 999 ? 3.5 : lastMax,
        max_price: 999,
        excluded: false,
        group_id: "",
        guide_align: "auto",
        hood_align: "auto",
        bottom_slat_align: "auto",
        notes: "tier"
      });
      syncUiAfterChange();
      render();
      return;
    }
    if (e.target.closest("#slatMgrResetTiersBtn")) {
      const recipes = Engine.getRecipes();
      recipes.slatGroups = (recipes.slatGroups || []).filter(r => !(r.keyword === selectedKw && r.row_type === "TIER"));
      syncUiAfterChange();
      render();
      return;
    }
    const delTierBtn = e.target.closest("button[data-del-tier]");
    if (delTierBtn) {
      const tiers = ensureTiersPersisted(selectedKw);
      const idx = parseInt(delTierBtn.dataset.delTier, 10);
      const target = tiers[idx];
      if (!target) return;
      const list = Engine.getRecipes().slatGroups;
      const gIdx = list.indexOf(target);
      if (gIdx >= 0) list.splice(gIdx, 1);
      syncUiAfterChange();
      render();
      return;
    }
    const moveBtn = e.target.closest("button[data-slat-move]");
    if (moveBtn) {
      const slatTr = moveBtn.closest("tr[data-slat-code]");
      if (!slatTr) return;
      const dir = parseInt(moveBtn.dataset.slatMove, 10);
      const curGrp = moveBtn.dataset.curGrp;
      const tiers = ensureTiersPersisted(selectedKw);
      const curIdx = tiers.findIndex(t => t.id_or_code === curGrp);
      const nextIdx = Math.max(0, Math.min(tiers.length - 1, curIdx + dir));
      if (curIdx >= 0 && nextIdx !== curIdx) {
        const ov = ensureSlatOverrideRow(selectedKw, slatTr.dataset.slatCode);
        ov.group_id = tiers[nextIdx].id_or_code;
        syncUiAfterChange();
        render();
      }
    }
  });

  SWS.SlatManager = { render };
})(window);