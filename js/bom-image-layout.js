(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const StockHub = SWS.StockHub;
  const escapeHtml = SWS.escapeHtml;

  let editZonesEnabled = false;
  let dragLineKey = "";
  let lastMoveNotice = null;

  function isAdminUnlocked() {
    return !!(SWS.Admin && SWS.Admin.isAdmin());
  }

  function buildElevationLayoutSvg(res) {
    const prod = res.product || {};
    const pitch = prod.slat_pitch_mm || 55;
    const isLargeSlat = pitch >= 70;
    const boxOpt = (res.optionValues && res.optionValues.box) || "full";
    const hasBox = boxOpt !== "none";

    const boxY = 14;
    const boxH = 82;
    const doorX = 20;
    const doorW = 248;
    const guideW = 24;
    const guideTopY = boxY + boxH;
    const guideH = 290;
    const bottomY = guideTopY + guideH;
    const curtainX = doorX + guideW;
    const curtainW = doorW - guideW * 2;
    const bottomBarH = 11;
    const slatsAreaH = guideH - bottomBarH - 2;

    const numSlats = isLargeSlat ? 11 : 15;
    const slatStep = slatsAreaH / numSlats;
    let slatsHtml = "";
    for (let i = 0; i < numSlats; i++) {
      const sy = guideTopY + i * slatStep;
      slatsHtml += `<rect x="${curtainX}" y="${sy.toFixed(1)}" width="${curtainW}" height="${slatStep.toFixed(1)}" fill="#84888e" stroke="#27272a" stroke-width="0.9"/>`;
    }

    const boxFill = hasBox ? "#fef9c3" : "#fffdf0";
    const boxDash = hasBox ? "" : 'stroke-dasharray="4,3"';
    const sbRect = res.hasSafetyBrake
      ? `<rect x="${doorX + doorW - 34}" y="${boxY + 26}" width="22" height="28" fill="#fde047" stroke="#854d0e" stroke-width="1"/>`
      : `<rect x="${doorX + doorW - 13}" y="${boxY + 34}" width="4" height="12" fill="none" stroke="#334155" stroke-width="1" stroke-dasharray="2,2"/>`;

    return `
      <svg viewBox="0 0 315 415" width="100%" style="max-width:315px;height:auto;font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="calloutYellow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="#ca8a04"/>
          </marker>
          <marker id="calloutGrey" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="#475569"/>
          </marker>
          <marker id="calloutBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="#0284c7"/>
          </marker>
        </defs>

        <rect x="${doorX}" y="${boxY}" width="${doorW}" height="${boxH}" fill="${boxFill}" stroke="#334155" stroke-width="1" ${boxDash}/>
        <rect x="${doorX}" y="${boxY}" width="4" height="${boxH}" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>
        <rect x="${doorX + doorW - 4}" y="${boxY}" width="4" height="${boxH}" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>
        <rect x="${doorX + 9}" y="${boxY + 28}" width="${doorW - 22}" height="24" fill="#f8fafc" stroke="#334155" stroke-width="1.1"/>
        <rect x="${doorX + 9}" y="${boxY + 30}" width="112" height="20" fill="#cbd5e1" stroke="#334155" stroke-width="1" stroke-dasharray="3,2"/>
        ${sbRect}

        ${slatsHtml}
        <rect x="${curtainX + 2}" y="${bottomY - bottomBarH}" width="${curtainW - 4}" height="${bottomBarH}" fill="#09090b"/>

        <rect x="${doorX}" y="${guideTopY}" width="${guideW}" height="${guideH}" fill="#e0f2fe" stroke="#334155" stroke-width="1"/>
        <rect x="${doorX + doorW - guideW}" y="${guideTopY}" width="${guideW}" height="${guideH}" fill="#e0f2fe" stroke="#334155" stroke-width="1"/>

        <circle cx="${doorX + doorW - 18}" cy="${boxY + 40}" r="4.5" fill="#eab308" stroke="#ffffff" stroke-width="1.5"/>
        <line x1="${doorX + doorW - 14}" y1="${boxY + 40}" x2="306" y2="${boxY + 40}" stroke="#ca8a04" stroke-width="2" marker-end="url(#calloutYellow)"/>

        <circle cx="${curtainX + curtainW - 35}" cy="${guideTopY + 125}" r="4.5" fill="#475569" stroke="#ffffff" stroke-width="1.5"/>
        <line x1="${curtainX + curtainW - 31}" y1="${guideTopY + 125}" x2="306" y2="${guideTopY + 125}" stroke="#475569" stroke-width="2" marker-end="url(#calloutGrey)"/>

        <circle cx="${doorX + doorW - 10}" cy="${guideTopY + 235}" r="4.5" fill="#0284c7" stroke="#ffffff" stroke-width="1.5"/>
        <line x1="${doorX + doorW - 6}" y1="${guideTopY + 235}" x2="306" y2="${guideTopY + 235}" stroke="#0284c7" stroke-width="2" marker-end="url(#calloutBlue)"/>

        <text x="${doorX + doorW / 2}" y="404" text-anchor="middle" font-size="10" font-weight="600" fill="#475569">
          ${escapeHtml(prod.product_name || "")}: ${res.w} &times; ${res.h} mm &bull; EP/Box: ${res.epSize || "-"} mm
        </text>
      </svg>
    `;
  }

  function classifyBomItems(res) {
    const drawerState = SWS.state.drawerState;
    const zones = { axle: [], curtain: [], guide: [], accessories: [] };

    (res.lines || []).forEach(l => {
      if (drawerState.deselectedKeys.has(l.lineKey)) return;
      const z = String(l.zone || "").toLowerCase();
      if (/axle|box|motor|brake/.test(z)) zones.axle.push(l);
      else if (/curtain|slat|bottom/.test(z)) zones.curtain.push(l);
      else if (/guide|angle|channel/.test(z)) zones.guide.push(l);
      else zones.accessories.push(l);
    });

    (drawerState.customLines || []).forEach(cl => {
      if (!cl.enabled) return;
      const item = {
        isCustom: true,
        customId: cl.id,
        code: cl.code || "CUSTOM",
        desc: cl.desc || "Custom Item",
        qty: cl.qty,
        lenMm: Number(cl.lenMm) || 0,
        weightKg: 0,
        zone: cl.zone || "Accessories",
        group: "Custom",
        attachment: cl.attachment || null
      };
      const z = String(item.zone).toLowerCase();
      if (/axle|box|motor|brake/.test(z)) zones.axle.push(item);
      else if (/curtain|slat|bottom/.test(z)) zones.curtain.push(item);
      else if (/guide|angle|channel/.test(z)) zones.guide.push(item);
      else zones.accessories.push(item);
    });

    return zones;
  }

  function renderZoneCardHtml(title, cssClass, targetZone, items, imagesOnly, editActive) {
    const filtered = imagesOnly
      ? items.filter(it => (it.isCustom && it.attachment && (it.attachment.dataUrl || it.attachment.pageImages?.length)) || StockHub.hasPartImage(it.code))
      : items;

    const zoneWeightKg = filtered.reduce((sum, it) => sum + (Number(it.weightKg) || 0), 0);
    const weightBadge = zoneWeightKg > 0 ? `${zoneWeightKg.toFixed(2)} kg &bull; ` : "";

    const tilesHtml = filtered.length
      ? filtered.map(it => {
          const code = String(it.code || "").trim();
          const customThumb = it.isCustom && it.attachment
            ? (it.attachment.isPdf ? (it.attachment.pageImages && it.attachment.pageImages[0]) : it.attachment.dataUrl)
            : "";
          const imgSrc = customThumb || StockHub.getPartImageSrc(code);
          const lenText = it.lenMm ? ` • ${Math.round(it.lenMm)}mm` : "";
          const wtVal = Number(it.weightKg) || 0;
          const wtText = wtVal > 0 ? ` • ${wtVal.toFixed(2)}kg` : "";
          const mediaHtml = imgSrc
            ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(code)}" draggable="false" />`
            : (it.isCustom && it.attachment?.isPdf
                ? `<span style="font-size:24px;">&#128196;</span>`
                : `<span class="zone-part-noimg">No Image</span>`);

          const canEdit = editActive && !!it.recipeRow;
          const delBtn = canEdit
            ? `<button type="button" class="tile-del-btn" data-del-line-key="${escapeHtml(it.lineKey)}" title="Delete item from recipe">&times;</button>`
            : "";

          return `
            <div role="button" tabindex="0"
              class="zone-part-tile ${canEdit ? "is-draggable" : ""}"
              ${canEdit ? 'draggable="true"' : ""}
              data-part-code="${escapeHtml(code)}"
              data-line-key="${escapeHtml(it.lineKey || "")}"
              data-custom-id="${it.isCustom ? it.customId : ""}"
              title="${canEdit ? "Drag to move zone, click × to delete, or click tile for details" : `${escapeHtml(code)} — ${escapeHtml(it.desc)}`}">
              ${delBtn}
              <div class="zone-part-img-box">${mediaHtml}</div>
              <div class="zone-part-code">${escapeHtml(code)}</div>
              <div class="zone-part-meta">Qty ${it.qty}${lenText}${wtText}<br>${escapeHtml(it.desc)}</div>
            </div>
          `;
        }).join("")
      : `<div style="padding:12px;font-size:11.5px;color:var(--text-muted);">${imagesOnly ? "No items with uploaded images in this section yet." : (editActive ? "Drop parts here or click + Add to put items in " + escapeHtml(targetZone) + "." : "No active items in this section.")}</div>`;

    const addBtnHtml = editActive
      ? `<button type="button" class="btn btn-primary zone-add-btn" data-add-zone="${escapeHtml(targetZone)}" title="Add a new item into ${escapeHtml(targetZone)}">+ Add</button>`
      : "";

    return `
      <div class="zone-card ${cssClass}" data-target-zone="${escapeHtml(targetZone)}">
        <div class="zone-card-head">
          <span>${escapeHtml(title)}</span>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:11px;font-family:var(--mono);">${weightBadge}${filtered.length} item${filtered.length === 1 ? "" : "s"}</span>
            ${addBtnHtml}
          </div>
        </div>
        <div class="zone-items-grid">
          ${tilesHtml}
        </div>
      </div>
    `;
  }

  function renderAdminBarHtml(editActive) {
    if (!isAdminUnlocked()) return "";
    let noticeHtml = "";
    if (lastMoveNotice) {
      const fixBtn = lastMoveNotice.suggestedCondition
        ? `<button type="button" class="btn btn-primary" id="bomLayoutFixCondBtn" style="padding:3px 9px;font-size:11px;">Update condition &rarr; ${escapeHtml(lastMoveNotice.suggestedCondition)}</button>`
        : "";
      noticeHtml = `
        <div class="bom-move-notice">
          <span>
            Moved <strong><code>${escapeHtml(lastMoveNotice.code)}</code></strong> &rarr; <strong>${escapeHtml(lastMoveNotice.targetZone)}</strong>
            (current condition: <code>${escapeHtml(lastMoveNotice.row.condition || "always")}</code>).
          </span>
          <div style="display:flex;gap:6px;align-items:center;">
            ${fixBtn}
            <button type="button" class="btn" id="bomLayoutDismissNoticeBtn" style="padding:2px 7px;font-size:11px;">&times;</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="bom-admin-bar">
        <div class="bom-admin-bar-left">
          <label class="checkbox-label" style="font-weight:700;color:#854d0e;">
            <input type="checkbox" id="bomLayoutEditZonesToggle" ${editActive ? "checked" : ""} />
            &#9998; Edit Layout (Drag, Add &amp; Delete)
          </label>
          <span style="font-size:11.5px;color:#713f12;">
            ${editActive ? "Drag tiles between zones, click + Add in a zone, or click × to delete." : "Turn on to move, add, or delete recipe components."}
          </span>
        </div>
        <div class="bom-admin-bar-right">
          <button type="button" class="btn btn-primary" id="bomLayoutExportCsvBtn">&#8681; Export Product BOM_Recipes (CSV)</button>
          <button type="button" class="btn btn-green" id="bomLayoutExportXlsxBtn">&#8681; Export Updated (.xlsx)</button>
        </div>
      </div>
      ${noticeHtml}
    `;
  }

  function buildBomLayoutContentHtml(res, imagesOnly, includeAdminBar) {
    const zones = classifyBomItems(res);
    const editActive = includeAdminBar && isAdminUnlocked() && editZonesEnabled;
    const adminBar = includeAdminBar ? renderAdminBarHtml(editActive) : "";

    return `
      <div class="bom-layout-wrap">
        ${adminBar}
        <div class="bom-layout-top">
          <div class="bom-layout-diagram-col">
            ${buildElevationLayoutSvg(res)}
          </div>
          <div class="bom-layout-zones-col">
            ${renderZoneCardHtml("Axle, Box, Motor & Safety Brake", "zone-axle", "Axle & Box", zones.axle, imagesOnly, editActive)}
            ${renderZoneCardHtml("Curtain & Bottom Slat", "zone-curtain", "Curtain", zones.curtain, imagesOnly, editActive)}
            ${renderZoneCardHtml("Guides", "zone-guide", "Guides", zones.guide, imagesOnly, editActive)}
          </div>
        </div>
        ${renderZoneCardHtml("Accessories & Fixings", "zone-accessories", "Accessories", zones.accessories, imagesOnly, editActive)}
      </div>
    `;
  }

  function exportProductRecipesCsv() {
    const prodId = SWS.state.activeProductId;
    const recipes = SWS.Engine.getRecipes();
    const rows = (recipes.bomRecipes || []).filter(r => r.product_id === prodId);
    const header = [
      "product_id", "zone", "group_label", "stock_code", "desc_override",
      "condition", "qty_formula", "len_formula_mm", "unit_mode", "waste_rule",
      "stock_bar_mm", "cost_fallback", "rule_tag", "notes"
    ];
    const data = rows.map(r => [
      r.product_id, r.zone, r.group_label, r.stock_code, r.desc_override,
      r.condition, r.qty_formula, r.len_formula_mm, r.unit_mode, r.waste_rule,
      r.stock_bar_mm, r.cost_fallback, r.rule_tag, r.notes
    ]);
    SWS.downloadCSV(`BOM_Recipes-${prodId}.csv`, [header, ...data]);
  }

  function suggestConditionForMove(row, targetZone) {
    const c = String(row.condition || "");
    if (targetZone === "Axle & Box" && /build\s*!=\s*"axle_only"/.test(c)) {
      return c.replace(/build\s*!=\s*"axle_only"/, 'build != "curtain_only"');
    }
    if (targetZone === "Curtain" && /build\s*!=\s*"curtain_only"/.test(c)) {
      return c.replace(/build\s*!=\s*"curtain_only"/, 'build != "axle_only"');
    }
    return "";
  }

  function syncAfterRecipeChange() {
    SWS.Core.renderMatrix();
    if (SWS.Core.renderRecipesInspector) SWS.Core.renderRecipesInspector();
    renderBomImageLayoutBody();
  }

  function renderBomImageLayoutBody() {
    const selectedCell = SWS.state.selectedCell;
    if (!selectedCell || !selectedCell.result) return;
    const res = selectedCell.result;
    const imagesOnlyEl = document.getElementById("bomLayoutImagesOnlyToggle");
    const imagesOnly = !!(imagesOnlyEl && imagesOnlyEl.checked);
    const totalWt = Number(res.totalWeightKg) || 0;
    const wtTxt = totalWt > 0 ? ` • Total Weight: ${totalWt.toFixed(2)} kg` : "";

    document.getElementById("bomLayoutModalTitle").textContent =
      `${res.product.product_name} — BOM Image Layout (${res.w} × ${res.h} mm • Clear: ${res.clearW} × ${res.clearH} mm${wtTxt})`;
    document.getElementById("bomLayoutModalBody").innerHTML = buildBomLayoutContentHtml(res, imagesOnly, true);
  }

  function openBomImageLayoutModal() {
    const selectedCell = SWS.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) {
      alert("Select a cell or calculate a custom size BOM first.");
      return;
    }
    lastMoveNotice = null;
    renderBomImageLayoutBody();
    document.getElementById("bomLayoutModal").classList.add("active");
  }

  function refreshIfOpen() {
    const modal = document.getElementById("bomLayoutModal");
    if (modal && modal.classList.contains("active")) {
      if (!isAdminUnlocked()) editZonesEnabled = false;
      renderBomImageLayoutBody();
    }
  }

  const layoutModal = document.getElementById("bomLayoutModal");
  const layoutBody = document.getElementById("bomLayoutModalBody");

  const closeLayoutModal = () => {
    if (layoutModal) layoutModal.classList.remove("active");
    if (layoutBody) layoutBody.innerHTML = "";
    lastMoveNotice = null;
  };

  document.getElementById("closeBomLayoutModalBtn")?.addEventListener("click", closeLayoutModal);

  layoutModal?.addEventListener("click", e => {
    if (e.target.id === "bomLayoutModal") {
      closeLayoutModal();
      return;
    }
    if (e.target.id === "bomLayoutExportCsvBtn") {
      exportProductRecipesCsv();
      return;
    }
    if (e.target.id === "bomLayoutExportXlsxBtn") {
      SWS.Recipes.exportRecipesXlsx();
      return;
    }
    if (e.target.id === "bomLayoutFixCondBtn" && lastMoveNotice?.row && lastMoveNotice.suggestedCondition) {
      lastMoveNotice.row.condition = lastMoveNotice.suggestedCondition;
      lastMoveNotice = null;
      syncAfterRecipeChange();
      return;
    }
    if (e.target.id === "bomLayoutDismissNoticeBtn") {
      lastMoveNotice = null;
      renderBomImageLayoutBody();
      return;
    }

    const delBtn = e.target.closest("[data-del-line-key]");
    if (delBtn && isAdminUnlocked() && editZonesEnabled) {
      const key = delBtn.dataset.delLineKey;
      const line = SWS.state.selectedCell?.result?.lines?.find(l => l.lineKey === key);
      if (!line || !line.recipeRow) return;
      SWS.Admin.openDeleteRecipeModal(line.recipeRow, () => {
        const list = SWS.Engine.getRecipes().bomRecipes;
        const idx = list.indexOf(line.recipeRow);
        if (idx >= 0) {
          list.splice(idx, 1);
          document.getElementById("fileStatusBadge")?.classList.add("dirty");
          lastMoveNotice = null;
          syncAfterRecipeChange();
        }
      });
      return;
    }

    const addBtn = e.target.closest("[data-add-zone]");
    if (addBtn && isAdminUnlocked() && editZonesEnabled) {
      SWS.Admin.openAddRecipeModal({
        productId: SWS.state.activeProductId,
        zone: addBtn.dataset.addZone
      }, () => {
        syncAfterRecipeChange();
      });
      return;
    }

    const tile = e.target.closest("[data-part-code]");
    if (tile) {
      const custId = parseInt(tile.dataset.customId, 10);
      if (!isNaN(custId)) {
        const cl = SWS.state.drawerState.customLines.find(c => c.id === custId);
        if (cl && cl.attachment && SWS.Drawer?.openCustomAttachmentPreview) {
          SWS.Drawer.openCustomAttachmentPreview(cl);
          return;
        }
      }
      const code = tile.dataset.partCode;
      const line = SWS.state.selectedCell?.result?.lines?.find(l => l.code === code) || null;
      StockHub.openPartModal(code, line);
    }
  });

  layoutBody?.addEventListener("change", e => {
    if (e.target.id === "bomLayoutEditZonesToggle") {
      editZonesEnabled = !!e.target.checked;
      renderBomImageLayoutBody();
    }
  });

  layoutBody?.addEventListener("dragstart", e => {
    if (!isAdminUnlocked() || !editZonesEnabled || e.target.closest(".tile-del-btn")) {
      if (e.target.closest(".tile-del-btn")) e.preventDefault();
      return;
    }
    const tile = e.target.closest(".zone-part-tile[data-line-key]");
    if (!tile || !tile.dataset.lineKey) return;
    dragLineKey = tile.dataset.lineKey;
    tile.classList.add("is-dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", dragLineKey);
    }
  });

  layoutBody?.addEventListener("dragend", () => {
    dragLineKey = "";
    layoutBody.querySelectorAll(".is-dragging").forEach(el => el.classList.remove("is-dragging"));
    layoutBody.querySelectorAll(".drop-hover").forEach(el => el.classList.remove("drop-hover"));
  });

  layoutBody?.addEventListener("dragover", e => {
    if (!isAdminUnlocked() || !editZonesEnabled || !dragLineKey) return;
    const card = e.target.closest(".zone-card[data-target-zone]");
    if (!card) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    layoutBody.querySelectorAll(".zone-card.drop-hover").forEach(el => {
      if (el !== card) el.classList.remove("drop-hover");
    });
    card.classList.add("drop-hover");
  });

  layoutBody?.addEventListener("dragleave", e => {
    const card = e.target.closest(".zone-card[data-target-zone]");
    if (card && !card.contains(e.relatedTarget)) {
      card.classList.remove("drop-hover");
    }
  });

  layoutBody?.addEventListener("drop", e => {
    if (!isAdminUnlocked() || !editZonesEnabled) return;
    const card = e.target.closest(".zone-card[data-target-zone]");
    if (!card) return;
    e.preventDefault();
    card.classList.remove("drop-hover");

    const key = dragLineKey || (e.dataTransfer ? e.dataTransfer.getData("text/plain") : "");
    const targetZone = card.dataset.targetZone;
    const line = SWS.state.selectedCell?.result?.lines?.find(l => l.lineKey === key);
    if (!line || !line.recipeRow || !targetZone) return;

    const row = line.recipeRow;
    if (row.zone === targetZone) return;

    if (row.product_id === "*") {
      if (!confirm(`"${row.stock_code}" is a shared (*) rule. Moving it to "${targetZone}" will affect all products. Continue?`)) {
        return;
      }
    }

    row.zone = targetZone;
    document.getElementById("fileStatusBadge")?.classList.add("dirty");
    lastMoveNotice = {
      code: line.code,
      targetZone,
      row,
      suggestedCondition: suggestConditionForMove(row, targetZone)
    };

    syncAfterRecipeChange();
  });

  const imagesOnlyToggle = document.getElementById("bomLayoutImagesOnlyToggle");
  imagesOnlyToggle?.addEventListener("change", renderBomImageLayoutBody);

  document.getElementById("printBomLayoutBtn")?.addEventListener("click", () => {
    const selectedCell = SWS.state.selectedCell;
    if (!selectedCell || !selectedCell.result) return;
    const res = selectedCell.result;
    const imagesOnly = !!(imagesOnlyToggle && imagesOnlyToggle.checked);
    const printSheet = document.getElementById("printSheet");
    if (!printSheet) return;

    closeLayoutModal();
    const totalWt = Number(res.totalWeightKg) || 0;
    const wtSub = totalWt > 0 ? ` &bull; Total Weight: <strong>${totalWt.toFixed(2)} kg</strong>` : "";

    printSheet.innerHTML = `
      <div class="print-header">
        <div>
          <h1>${escapeHtml(res.product.product_name)} — BOM Visual Image Layout</h1>
          <div class="print-sub">
            Size: <strong>${res.w} &times; ${res.h} mm</strong> (Clear: ${res.clearW} &times; ${res.clearH} mm) &bull;
            Overall H: <strong>${res.overallH} mm</strong>${wtSub}
          </div>
        </div>
        <div class="print-meta-right">
          <div>Printed: ${escapeHtml(new Date().toLocaleDateString("en-GB"))}</div>
        </div>
      </div>
      ${buildBomLayoutContentHtml(res, imagesOnly, false)}
    `;

    const prevTitle = document.title;
    document.title = `BOM-Image-Layout-${res.product.product_id}-${res.w}x${res.h}`;
    window.addEventListener("afterprint", () => {
      document.title = prevTitle;
      printSheet.innerHTML = "";
    }, { once: true });
    window.print();
  });

  SWS.ImageLayout = {
    openBomImageLayoutModal,
    refreshIfOpen
  };
})(window);