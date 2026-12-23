(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const StockHub = SWS.StockHub;
  const escapeHtml = SWS.escapeHtml;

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

        <!-- TOP: Box / Endplate, Axle, Motor & Optional Safety Brake -->
        <rect x="${doorX}" y="${boxY}" width="${doorW}" height="${boxH}" fill="${boxFill}" stroke="#334155" stroke-width="1" ${boxDash}/>
        <rect x="${doorX}" y="${boxY}" width="4" height="${boxH}" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>
        <rect x="${doorX + doorW - 4}" y="${boxY}" width="4" height="${boxH}" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>
        <rect x="${doorX + 9}" y="${boxY + 28}" width="${doorW - 22}" height="24" fill="#f8fafc" stroke="#334155" stroke-width="1.1"/>
        <rect x="${doorX + 9}" y="${boxY + 30}" width="112" height="20" fill="#cbd5e1" stroke="#334155" stroke-width="1" stroke-dasharray="3,2"/>
        ${sbRect}

        <!-- MIDDLE: Slatted Curtain & Bottom Rail -->
        ${slatsHtml}
        <rect x="${curtainX + 2}" y="${bottomY - bottomBarH}" width="${curtainW - 4}" height="${bottomBarH}" fill="#09090b"/>

        <!-- LEFT & RIGHT: Guides -->
        <rect x="${doorX}" y="${guideTopY}" width="${guideW}" height="${guideH}" fill="#e0f2fe" stroke="#334155" stroke-width="1"/>
        <rect x="${doorX + doorW - guideW}" y="${guideTopY}" width="${guideW}" height="${guideH}" fill="#e0f2fe" stroke="#334155" stroke-width="1"/>

        <!-- CALLOUTS -->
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
    const zones = {
      axle: [],
      curtain: [],
      guide: [],
      accessories: []
    };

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
      zones.accessories.push({
        code: cl.code || "CUSTOM",
        desc: cl.desc || "Custom Item",
        qty: cl.qty,
        lenMm: 0,
        weightKg: 0,
        zone: "Accessories",
        group: "Custom"
      });
    });

    return zones;
  }

  function renderZoneCardHtml(title, cssClass, items, imagesOnly) {
    const filtered = imagesOnly
      ? items.filter(it => StockHub.hasPartImage(it.code))
      : items;

    const zoneWeightKg = filtered.reduce((sum, it) => sum + (Number(it.weightKg) || 0), 0);
    const weightBadge = zoneWeightKg > 0 ? `${zoneWeightKg.toFixed(2)} kg &bull; ` : "";

    const tilesHtml = filtered.length
      ? filtered.map(it => {
          const code = String(it.code || "").trim();
          const imgSrc = StockHub.getPartImageSrc(code);
          const lenText = it.lenMm ? ` • ${Math.round(it.lenMm)}mm` : "";
          const wtVal = Number(it.weightKg) || 0;
          const wtText = wtVal > 0 ? ` • ${wtVal.toFixed(2)}kg` : "";
          const mediaHtml = imgSrc
            ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(code)}" />`
            : `<span class="zone-part-noimg">No Image</span>`;

          return `
            <button type="button" class="zone-part-tile" data-part-code="${escapeHtml(code)}" title="${escapeHtml(code)} — ${escapeHtml(it.desc)}">
              <div class="zone-part-img-box">${mediaHtml}</div>
              <div class="zone-part-code">${escapeHtml(code)}</div>
              <div class="zone-part-meta">Qty ${it.qty}${lenText}${wtText}<br>${escapeHtml(it.desc)}</div>
            </button>
          `;
        }).join("")
      : `<div style="padding:12px;font-size:11.5px;color:var(--text-muted);">${imagesOnly ? "No items with uploaded images in this section yet." : "No active items in this section."}</div>`;

    return `
      <div class="zone-card ${cssClass}">
        <div class="zone-card-head">
          <span>${escapeHtml(title)}</span>
          <span style="font-size:11px;font-family:var(--mono);">${weightBadge}${filtered.length} item${filtered.length === 1 ? "" : "s"}</span>
        </div>
        <div class="zone-items-grid">
          ${tilesHtml}
        </div>
      </div>
    `;
  }

  function buildBomLayoutContentHtml(res, imagesOnly) {
    const zones = classifyBomItems(res);
    return `
      <div class="bom-layout-wrap">
        <div class="bom-layout-top">
          <div class="bom-layout-diagram-col">
            ${buildElevationLayoutSvg(res)}
          </div>
          <div class="bom-layout-zones-col">
            ${renderZoneCardHtml("Axle, Box, Motor & Safety Brake", "zone-axle", zones.axle, imagesOnly)}
            ${renderZoneCardHtml("Curtain & Bottom Slat", "zone-curtain", zones.curtain, imagesOnly)}
            ${renderZoneCardHtml("Guides", "zone-guide", zones.guide, imagesOnly)}
          </div>
        </div>
        ${renderZoneCardHtml("Accessories & Fixings", "zone-accessories", zones.accessories, imagesOnly)}
      </div>
    `;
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
    document.getElementById("bomLayoutModalBody").innerHTML = buildBomLayoutContentHtml(res, imagesOnly);
  }

  function openBomImageLayoutModal() {
    const selectedCell = SWS.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) {
      alert("Select a cell or calculate a custom size BOM first.");
      return;
    }
    renderBomImageLayoutBody();
    document.getElementById("bomLayoutModal").classList.add("active");
  }

  const layoutModal = document.getElementById("bomLayoutModal");
  const closeLayoutModal = () => {
    if (layoutModal) layoutModal.classList.remove("active");
    const body = document.getElementById("bomLayoutModalBody");
    if (body) body.innerHTML = "";
  };

  document.getElementById("closeBomLayoutModalBtn")?.addEventListener("click", closeLayoutModal);
  layoutModal?.addEventListener("click", e => {
    if (e.target.id === "bomLayoutModal") closeLayoutModal();
    const tile = e.target.closest("button[data-part-code]");
    if (tile) {
      const code = tile.dataset.partCode;
      const line = SWS.state.selectedCell?.result?.lines?.find(l => l.code === code) || null;
      StockHub.openPartModal(code, line);
    }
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
      ${buildBomLayoutContentHtml(res, imagesOnly)}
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
    openBomImageLayoutModal
  };
})(window);