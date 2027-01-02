(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const StockHub = SWS.StockHub;
  const escapeHtml = SWS.escapeHtml;

  // Editable shop standards for collar & guide hole layouts
  const AXLE_COLLAR_END_OFFSET_MM = 100;
  const GUIDE_BOTTOM_HOLE_MM = 250;
  const GUIDE_TOP_INSET_MM = 250;

  const STATIONS = [
    { key: "axle", title: "1. AXLE, BOX, MOTOR & SAFETY BRAKE", bannerClass: "st-axle", regex: /axle|box|motor|brake/ },
    { key: "curtain", title: "2. CURTAIN & BOTTOM SLAT", bannerClass: "st-curtain", regex: /curtain|slat|bottom/ },
    { key: "guide", title: "3. GUIDES & CHANNELS", bannerClass: "st-guide", regex: /guide|angle|channel/ },
    { key: "accessories", title: "4. ACCESSORIES, ELECTRICAL & FIXINGS", bannerClass: "st-accessories", regex: null }
  ];

  SWS.state.buildOrder = SWS.state.buildOrder || {
    ordNumber: "",
    custRef: "",
    items: [],
    nextId: 1
  };

  let activeStationFilter = "all";

  function getActiveDrawerSnapshot(qty) {
    const selectedCell = SWS.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return null;
    const res = selectedCell.result;
    const ds = SWS.state.drawerState;
    const activeLines = (res.lines || [])
      .filter(l => !ds.deselectedKeys.has(l.lineKey))
      .map(l => Object.assign({}, l));

    (ds.customLines || []).forEach(cl => {
      if (!cl.enabled) return;
      activeLines.push({
        isCustom: true,
        code: cl.code || "CUSTOM",
        zone: cl.zone || "Accessories",
        group: "Custom",
        desc: cl.desc || "Custom Item",
        qty: Number(cl.qty) || 1,
        lenMm: Number(cl.lenMm) || 0,
        rules: cl.rules || "",
        notes: cl.notes || "",
        attachment: cl.attachment || null
      });
    });

    const opts = res.optionValues || {};
    const buildTxt = opts.build === "curtain_only" ? "Curtain Only" : (opts.build === "axle_only" ? "Axle Only" : "Full Door");
    const boxTxt = opts.box ? `Box: ${opts.box}` : "";
    const ctrlTxt = opts.control ? `Ctrl: ${opts.control}` : "";

    return {
      id: 0,
      qty: Math.max(1, parseInt(qty, 10) || 1),
      buildTxt,
      optSummary: [buildTxt, boxTxt, opts.motor_group || "", ctrlTxt].filter(Boolean).join(" • "),
      res,
      activeLines
    };
  }

  function classifyLineStation(line) {
    const z = String(line.zone || "").toLowerCase();
    for (let i = 0; i < 3; i++) {
      if (STATIONS[i].regex.test(z)) return STATIONS[i].key;
    }
    return "accessories";
  }

  function updateQueueButtons() {
    const count = SWS.state.buildOrder.items.length;
    const btn = document.getElementById("openBuildSheetsBtn");
    if (btn) {
      btn.innerHTML = count > 0
        ? `&#127981; Build Sheets (${count})`
        : `&#127981; Build Sheets`;
    }
  }

  function getStationDoors() {
    const job = SWS.state.buildOrder;
    if (job.items.length > 0) {
      return job.items.map((item, idx) => Object.assign({}, item, { tag: `D${idx + 1}` }));
    }
    const snap = getActiveDrawerSnapshot(document.getElementById("buildDoorQty")?.value || 1);
    return snap ? [Object.assign({}, snap, { tag: "D1" })] : [];
  }

  function findCutLen(door, codeOrGroupRegex) {
    const hit = door.activeLines.find(l =>
      codeOrGroupRegex.test(String(l.code || "")) || codeOrGroupRegex.test(String(l.group || "")) || codeOrGroupRegex.test(String(l.desc || ""))
    );
    return hit && hit.lenMm ? `${Math.round(hit.lenMm)} mm` : "-";
  }

  function getAxleCollarLayout(door) {
    const r = door.res;
    const axleLen = Math.max(200, Math.round(r.axleLen || 1000));

    // Prefer locking strap / hinge attachment lines (1 per position), else fall back to axle collar count
    const strapLine = door.activeLines.find(l => /^(?:AX070L0|AX075C2|AX060L0|AX930C0)$/i.test(String(l.code || "").trim()))
      || door.activeLines.find(l => /autolock|secublock|strap|hinge/i.test(String(l.desc || "")) && !/ring|moulding/i.test(String(l.desc || "")));
    const collarOnlyLine = door.activeLines.find(l => /^(?:AX600C0|AX701C0)$/i.test(String(l.code || "").trim()))
      || door.activeLines.find(l => /collar/i.test(String(l.desc || "")) && !/ring|moulding/i.test(String(l.desc || "")));

    const count = strapLine
      ? Math.max(2, Math.round(strapLine.qty))
      : (collarOnlyLine ? Math.max(2, Math.round(collarOnlyLine.qty)) : Math.max(2, Math.ceil(r.curtainW / 700)));

    const endInset = Math.min(AXLE_COLLAR_END_OFFSET_MM, Math.round(axleLen * 0.12));
    const span = Math.max(0, axleLen - 2 * endInset);
    const step = count > 1 ? span / (count - 1) : 0;
    const positions = [];
    for (let i = 0; i < count; i++) {
      positions.push(count === 1 ? Math.round(axleLen / 2) : Math.round(endInset + i * step));
    }

    return {
      axleLen,
      count,
      stepMm: Math.round(step),
      positions,
      code: (strapLine && strapLine.code) || (collarOnlyLine && collarOnlyLine.code) || "Collar"
    };
  }

  function getGuideHoleLayout(door) {
    const r = door.res;
    const gh = Math.max(300, Math.round(r.gh || 1500));

    // Uses GU01001 cover cap formula (total across both guides / 2 = holes per guide)
    const capLine = door.activeLines.find(l => String(l.code || "").trim().toUpperCase() === "GU01001");
    const holesPerGuide = capLine && capLine.qty > 0
      ? Math.max(2, Math.round(capLine.qty / 2))
      : Math.max(2, Math.ceil(gh / 400));

    const startBottom = Math.min(GUIDE_BOTTOM_HOLE_MM, Math.round(gh * 0.2));
    const topPos = Math.max(startBottom + 50, gh - Math.min(GUIDE_TOP_INSET_MM, Math.round(gh * 0.2)));
    const span = Math.max(0, topPos - startBottom);
    const step = holesPerGuide > 1 ? span / (holesPerGuide - 1) : 0;

    const positions = [];
    for (let i = 0; i < holesPerGuide; i++) {
      positions.push(holesPerGuide === 1 ? Math.round(gh / 2) : Math.round(startBottom + i * step));
    }

    return {
      gh,
      holesPerGuide,
      stepMm: Math.round(step),
      positions
    };
  }

  function buildAxleCadSvg(doors) {
    const single = doors.length === 1 ? doors[0] : null;
    const d0 = doors[0];
    const layout = getAxleCollarLayout(d0);
    const r = d0.res;

    const axleLeftX = 58;
    const axleRightX = 582;
    const axleDrawW = axleRightX - axleLeftX;
    const boxY = 128;
    const boxH = 58;
    const axleY = 148;
    const axleH = 18;
    const N = layout.count;

    const uid = `ax${Math.random().toString(36).slice(2, 7)}`;
    const dimTopY = 20;
    const stepY = N <= 5 ? 17 : Math.max(11, Math.floor(88 / N));
    const baseDimY = 114;

    let collarsHtml = "";
    let dimsHtml = "";

    layout.positions.forEach((posMm, i) => {
      const frac = layout.axleLen > 0 ? (posMm / layout.axleLen) : (i / Math.max(1, N - 1));
      const cx = axleLeftX + frac * axleDrawW;
      const dy = baseDimY - i * stepY;
      const lbl = single ? `${posMm}` : `C${i + 1}`;
      const lblX = (axleLeftX + cx) / 2;

      collarsHtml += `
        <rect x="${(cx - 7).toFixed(1)}" y="${axleY - 5}" width="14" height="${axleH + 10}" fill="#94a3b8" stroke="#0f172a" stroke-width="1.1"/>
      `;

      dimsHtml += `
        <line x1="${cx.toFixed(1)}" y1="${dy - 4}" x2="${cx.toFixed(1)}" y2="${axleY - 6}" stroke="#334155" stroke-width="0.8"/>
        <line x1="${axleLeftX + 2}" y1="${dy}" x2="${(cx - 2).toFixed(1)}" y2="${dy}" stroke="#0f172a" stroke-width="1.05"
          marker-start="url(#${uid}S)" marker-end="url(#${uid}E)"/>
        <rect x="${(lblX - 18).toFixed(1)}" y="${dy - 7}" width="36" height="11" fill="#ffffff"/>
        <text x="${lblX.toFixed(1)}" y="${dy + 2}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">${escapeHtml(lbl)}</text>
      `;
    });

    const owLabel = single
      ? `OW: ${r.ow} mm  •  Axle Cut: ${layout.axleLen} mm  •  ${N} Attachments @ ${layout.stepMm} mm centres`
      : `Multiple Doors — Datum from Left End of Axle (See Door Cut Schedule)`;

    return `
      <svg viewBox="0 0 640 218" style="max-width:660px;font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="${uid}S" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 9 1 L 1 5 L 9 9 z" fill="#0f172a"/>
          </marker>
          <marker id="${uid}E" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 1 1 L 9 5 L 1 9 z" fill="#0f172a"/>
          </marker>
        </defs>

        <line x1="${axleLeftX}" y1="${dimTopY - 6}" x2="${axleLeftX}" y2="${axleY}" stroke="#1d4ed8" stroke-width="0.9"/>
        <line x1="${axleRightX}" y1="${dimTopY - 6}" x2="${axleRightX}" y2="${axleY}" stroke="#1d4ed8" stroke-width="0.9"/>
        <line x1="${axleLeftX + 2}" y1="${dimTopY}" x2="${axleRightX - 2}" y2="${dimTopY}" stroke="#1d4ed8" stroke-width="1.2"
          marker-start="url(#${uid}S)" marker-end="url(#${uid}E)"/>
        <rect x="255" y="${dimTopY - 8}" width="130" height="13" fill="#ffffff"/>
        <text x="320" y="${dimTopY + 2}" text-anchor="middle" font-size="10" font-weight="800" fill="#1e40af">
          ${single ? `Axle Cut: ${layout.axleLen} mm` : "Axle Cut (See Table)"}
        </text>

        ${dimsHtml}

        <rect x="${axleLeftX - 10}" y="${boxY}" width="${axleDrawW + 20}" height="${boxH}" fill="#fefce8" stroke="#334155" stroke-width="1.1"/>
        <rect x="${axleLeftX - 10}" y="${boxY}" width="8" height="${boxH}" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>
        <rect x="${axleRightX + 2}" y="${boxY}" width="8" height="${boxH}" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>
        <rect x="${axleLeftX}" y="${axleY}" width="${axleDrawW}" height="${axleH}" fill="#ffffff" stroke="#0f172a" stroke-width="1.2"/>
        <rect x="${axleLeftX + 2}" y="${axleY + 2}" width="132" height="${axleH - 4}" fill="#f1f5f9" stroke="#475569" stroke-width="0.9" stroke-dasharray="3,2"/>
        <text x="${axleLeftX + 68}" y="${axleY + 12}" text-anchor="middle" font-size="8.5" font-weight="600" fill="#475569">MOTOR</text>

        ${collarsHtml}

        <text x="320" y="206" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">${escapeHtml(owLabel)}</text>
      </svg>
    `;
  }

  function buildGuideCadSvg(doors) {
    const single = doors.length === 1 ? doors[0] : null;
    const d0 = doors[0];
    const layout = getGuideHoleLayout(d0);

    const uid = `gd${Math.random().toString(36).slice(2, 7)}`;
    const topY = 24;
    const botY = 282;
    const guideH = botY - topY;
    const leftGuideX = 202;
    const rightGuideX = 308;
    const guideW = 24;
    const overallX = 20;
    const K = layout.holesPerGuide;
    const stepX = K <= 5 ? 24 : Math.max(14, Math.floor(138 / K));
    const baseDimX = 176;

    let slatsHtml = "";
    for (let y = topY; y < botY - 8; y += 14) {
      slatsHtml += `<line x1="${leftGuideX + guideW}" y1="${y}" x2="${rightGuideX}" y2="${y}" stroke="#cbd5e1" stroke-width="0.8"/>`;
    }

    let holesHtml = "";
    let dimsHtml = "";

    layout.positions.forEach((posMm, j) => {
      const frac = layout.gh > 0 ? (posMm / layout.gh) : 0;
      const cy = botY - frac * guideH;
      const dx = baseDimX - j * stepX;
      const lbl = single ? `${posMm}` : `H${j + 1}`;
      const lblY = (botY + cy) / 2;

      holesHtml += `
        <circle cx="${leftGuideX + guideW / 2}" cy="${cy.toFixed(1)}" r="3.4" fill="#ffffff" stroke="#0f172a" stroke-width="1.2"/>
        <circle cx="${rightGuideX + guideW / 2}" cy="${cy.toFixed(1)}" r="3.4" fill="#ffffff" stroke="#0f172a" stroke-width="1.2"/>
      `;

      dimsHtml += `
        <line x1="${dx - 4}" y1="${cy.toFixed(1)}" x2="${leftGuideX}" y2="${cy.toFixed(1)}" stroke="#334155" stroke-width="0.8"/>
        <line x1="${dx}" y1="${(cy + 2).toFixed(1)}" x2="${dx}" y2="${botY - 2}" stroke="#0f172a" stroke-width="1.05"
          marker-start="url(#${uid}U)" marker-end="url(#${uid}D)"/>
        <rect x="${dx - 7}" y="${(lblY - 14).toFixed(1)}" width="14" height="28" fill="#ffffff"/>
        <text x="${dx + 3}" y="${lblY.toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a"
          transform="rotate(-90 ${dx + 3} ${lblY.toFixed(1)})">${escapeHtml(lbl)}</text>
      `;
    });

    const botCaption = single
      ? `Guide Cut: ${layout.gh} mm (×2) • ${K} holes/guide @ ${layout.stepMm} mm pitch`
      : `Datum from Bottom of Guide (See Table)`;

    return `
      <svg viewBox="0 0 360 312" style="max-width:360px;font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="${uid}U" viewBox="0 0 10 10" refX="5" refY="1" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 1 9 L 5 1 L 9 9 z" fill="#0f172a"/>
          </marker>
          <marker id="${uid}D" viewBox="0 0 10 10" refX="5" refY="9" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 1 1 L 5 9 L 9 1 z" fill="#0f172a"/>
          </marker>
        </defs>

        <line x1="${overallX - 6}" y1="${topY}" x2="${leftGuideX}" y2="${topY}" stroke="#0284c7" stroke-width="0.9"/>
        <line x1="${overallX - 6}" y1="${botY}" x2="${leftGuideX}" y2="${botY}" stroke="#0f172a" stroke-width="1"/>
        <line x1="${overallX}" y1="${topY + 2}" x2="${overallX}" y2="${botY - 2}" stroke="#0284c7" stroke-width="1.2"
          marker-start="url(#${uid}U)" marker-end="url(#${uid}D)"/>
        <rect x="${overallX - 7}" y="128" width="14" height="54" fill="#ffffff"/>
        <text x="${overallX + 3}" y="155" text-anchor="middle" font-size="10" font-weight="800" fill="#0369a1"
          transform="rotate(-90 ${overallX + 3} 155)">${single ? `${layout.gh} mm` : "GH"}</text>

        ${dimsHtml}

        <rect x="${leftGuideX + guideW}" y="${topY}" width="${rightGuideX - leftGuideX - guideW}" height="${guideH}" fill="#f8fafc" stroke="#94a3b8" stroke-width="0.9"/>
        ${slatsHtml}
        <rect x="${leftGuideX}" y="${topY}" width="${guideW}" height="${guideH}" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.2"/>
        <rect x="${rightGuideX}" y="${topY}" width="${guideW}" height="${guideH}" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.2"/>

        ${holesHtml}

        <text x="180" y="302" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0c4a6e">${escapeHtml(botCaption)}</text>
      </svg>
    `;
  }

  function buildStationSvg(stationKey, doors) {
    if (stationKey === "axle") return buildAxleCadSvg(doors);
    if (stationKey === "guide") return buildGuideCadSvg(doors);

    const single = doors.length === 1 ? doors[0] : null;
    const r = single ? single.res : null;

    if (stationKey === "curtain") {
      const cwTxt = r ? `${Math.round(r.curtainW)} mm` : "[A] See Table";
      const slatTxt = r ? `${r.slatQty} × ${r.product.slat_pitch_mm}mm` : "[B] See Table";
      const rubTxt = single ? findCutLen(single, /bs730|bs771|rubber|safety edge/i) : "[C] See Table";
      let slats = "";
      for (let i = 0; i < 6; i++) {
        slats += `<rect x="36" y="${26 + i * 11}" width="168" height="11" fill="#94a3b8" stroke="#1e293b" stroke-width="0.9"/>`;
      }
      return `
        <svg viewBox="0 0 240 140" style="max-width:260px;font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
          ${slats}
          <rect x="36" y="92" width="168" height="10" fill="#0f172a"/>
          <rect x="31" y="37" width="5" height="9" fill="#334155"/>
          <rect x="204" y="37" width="5" height="9" fill="#334155"/>
          <rect x="31" y="59" width="5" height="9" fill="#334155"/>
          <rect x="204" y="59" width="5" height="9" fill="#334155"/>
          <line x1="36" y1="15" x2="204" y2="15" stroke="#0f172a" stroke-width="1.4"/>
          <line x1="36" y1="11" x2="36" y2="21" stroke="#0f172a" stroke-width="1.4"/>
          <line x1="204" y1="11" x2="204" y2="21" stroke="#0f172a" stroke-width="1.4"/>
          <text x="120" y="11" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">Curtain/Slat Cut: ${escapeHtml(cwTxt)}</text>
          <text x="120" y="117" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334155">Slats: ${escapeHtml(slatTxt)}</text>
          <text x="120" y="131" text-anchor="middle" font-size="9" font-weight="600" fill="#475569">Rubber / Edge Cut: ${escapeHtml(rubTxt)}</text>
        </svg>
      `;
    }

    const totalDoors = doors.reduce((s, d) => s + d.qty, 0);
    return `
      <svg viewBox="0 0 240 140" style="max-width:260px;font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
        <rect x="24" y="18" width="84" height="50" rx="5" fill="#f8fafc" stroke="#334155" stroke-width="1.2"/>
        <text x="66" y="40" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">Control &amp;</text>
        <text x="66" y="53" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0f172a">Electrical</text>
        <rect x="126" y="18" width="90" height="50" rx="5" fill="#fefce8" stroke="#ca8a04" stroke-width="1.2"/>
        <text x="171" y="40" text-anchor="middle" font-size="9.5" font-weight="700" fill="#854d0e">Fixings &amp;</text>
        <text x="171" y="53" text-anchor="middle" font-size="9.5" font-weight="700" fill="#854d0e">Cover Caps</text>
        <rect x="24" y="78" width="192" height="36" rx="5" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.2"/>
        <text x="120" y="99" text-anchor="middle" font-size="10" font-weight="700" fill="#1e40af">Literature, Packing &amp; Dispatch (${totalDoors} door${totalDoors === 1 ? "" : "s"})</text>
      </svg>
    `;
  }

  function renderScheduleTable(stationKey, doors) {
    if (stationKey === "axle") {
      return `
        <table class="bs-table">
          <thead>
            <tr>
              <th>Door</th><th class="ctr">Qty</th><th>Product &amp; Size</th>
              <th class="num">EP / Box</th><th class="num">Axle Cut</th><th class="num">Box Cut</th>
              <th class="ctr">Attach</th><th>Datum from Axle End (mm)</th><th>Motor / SB</th>
            </tr>
          </thead>
          <tbody>
            ${doors.map(d => {
              const r = d.res;
              const boxCut = findCutLen(d, /box.*top|box.*bot|bx004|bx050|bx250|bx300/i);
              const col = getAxleCollarLayout(d);
              return `
                <tr>
                  <td><span class="bs-door-tag">${escapeHtml(d.tag)}</span></td>
                  <td class="ctr"><strong>&times;${d.qty}</strong></td>
                  <td><strong>${escapeHtml(r.product.product_id)}</strong> &bull; ${r.w}&times;${r.h}</td>
                  <td class="num">${r.epSize || "-"}mm (${escapeHtml((r.optionValues && r.optionValues.box) || "-")})</td>
                  <td class="num"><strong>${col.axleLen} mm</strong></td>
                  <td class="num"><strong>${escapeHtml(boxCut)}</strong></td>
                  <td class="ctr"><strong>${col.count}</strong></td>
                  <td style="font-family:var(--mono);font-size:10px;"><strong>${col.positions.join(", ")}</strong> <span style="color:var(--text-muted);">(${col.stepMm}mm step)</span></td>
                  <td>${escapeHtml(r.motorName)}${r.hasSafetyBrake ? ` + ${escapeHtml(r.sbName)}` : ""}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      `;
    }

    if (stationKey === "curtain") {
      return `
        <table class="bs-table">
          <thead>
            <tr>
              <th>Door</th><th class="ctr">Qty</th><th>Product &amp; Size (mm)</th>
              <th>Slat Colour</th><th class="num">Slats</th><th class="num">Slat Cut W</th><th class="num">Rubber / Edge</th>
            </tr>
          </thead>
          <tbody>
            ${doors.map(d => {
              const r = d.res;
              const rubCut = findCutLen(d, /bs730|bs771|rubber|safety edge/i);
              return `
                <tr>
                  <td><span class="bs-door-tag">${escapeHtml(d.tag)}</span></td>
                  <td class="ctr"><strong>&times;${d.qty}</strong></td>
                  <td><strong>${escapeHtml(r.product.product_id)}</strong> &bull; ${r.w}&times;${r.h}</td>
                  <td>${escapeHtml(r.slatSel.label)}</td>
                  <td class="num"><strong>${r.slatQty}</strong></td>
                  <td class="num"><strong>${Math.round(r.curtainW)} mm</strong></td>
                  <td class="num">${escapeHtml(rubCut)}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      `;
    }

    if (stationKey === "guide") {
      return `
        <table class="bs-table">
          <thead>
            <tr>
              <th>Door</th><th class="ctr">Qty</th><th>Product &amp; Size</th>
              <th class="num">Guide Cut (GH)</th><th class="ctr">Holes / Guide</th><th>Drill Positions from Bottom (mm)</th><th>Guide Code(s)</th>
            </tr>
          </thead>
          <tbody>
            ${doors.map(d => {
              const r = d.res;
              const hol = getGuideHoleLayout(d);
              const gLines = d.activeLines.filter(l => classifyLineStation(l) === "guide");
              const gCodes = Array.from(new Set(gLines.map(l => l.code))).join(", ") || "-";
              return `
                <tr>
                  <td><span class="bs-door-tag">${escapeHtml(d.tag)}</span></td>
                  <td class="ctr"><strong>&times;${d.qty}</strong></td>
                  <td><strong>${escapeHtml(r.product.product_id)}</strong> &bull; ${r.w}&times;${r.h}</td>
                  <td class="num"><strong>${hol.gh} mm</strong> (2/door)</td>
                  <td class="ctr"><strong>${hol.holesPerGuide}</strong></td>
                  <td style="font-family:var(--mono);font-size:10px;"><strong>${hol.positions.join(", ")}</strong> <span style="color:var(--text-muted);">(${hol.stepMm}mm pitch)</span></td>
                  <td><code>${escapeHtml(gCodes)}</code></td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      `;
    }

    return `
      <table class="bs-table">
        <thead>
          <tr>
            <th>Door</th><th class="ctr">Qty</th><th>Product &amp; Size (mm)</th>
            <th>Configuration</th><th class="num">Total Wt</th>
          </tr>
        </thead>
        <tbody>
          ${doors.map(d => `
            <tr>
              <td><span class="bs-door-tag">${escapeHtml(d.tag)}</span></td>
              <td class="ctr"><strong>&times;${d.qty}</strong></td>
              <td><strong>${escapeHtml(d.res.product.product_name)}</strong> &bull; ${d.res.w}&times;${d.res.h}</td>
              <td>${escapeHtml(d.optSummary)}</td>
              <td class="num">${(d.res.totalWeightKg * d.qty).toFixed(1)} kg</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  }

  function aggregateStationParts(stationKey, doors) {
    const map = new Map();
    const list = [];

    doors.forEach(d => {
      d.activeLines.forEach(l => {
        if (classifyLineStation(l) !== stationKey) return;
        const lenRounded = l.lenMm ? Math.round(l.lenMm) : 0;
        const attName = l.attachment ? l.attachment.name : "";
        const groupKey = `${l.code}|${lenRounded}|${l.desc}|${l.rules || ""}|${l.notes || ""}|${attName}`;
        const totalQty = l.qty * d.qty;
        const doorBadge = d.qty > 1 ? `${d.tag}(×${d.qty})` : d.tag;

        if (map.has(groupKey)) {
          const rec = map.get(groupKey);
          rec.qty += totalQty;
          if (!rec.doors.includes(doorBadge)) rec.doors.push(doorBadge);
        } else {
          const rec = {
            code: l.code,
            desc: l.desc,
            lenMm: lenRounded,
            qty: totalQty,
            rules: l.rules || "",
            notes: l.notes || "",
            attachment: l.attachment || null,
            doors: [doorBadge]
          };
          map.set(groupKey, rec);
          list.push(rec);
        }
      });
    });

    return list;
  }

  function buildStationPageHtml(station, doors, ordNo, custRef, showPhotos, pageNum, totalPages) {
    const parts = aggregateStationParts(station.key, doors);
    const totalDoorCount = doors.reduce((s, d) => s + d.qty, 0);
    const ordDisplay = ordNo ? escapeHtml(ordNo) : "________________";
    const refDisplay = custRef ? ` &bull; Ref: <strong>${escapeHtml(custRef)}</strong>` : "";
    const topGridClass = station.key === "axle" ? "bs-top-grid bs-top-stacked" : "bs-top-grid";

    const rowsHtml = parts.length
      ? parts.map(p => {
          const customThumb = p.attachment
            ? (p.attachment.isPdf ? (p.attachment.pageImages && p.attachment.pageImages[0]) : p.attachment.dataUrl)
            : "";
          const imgSrc = showPhotos ? (customThumb || StockHub.getPartImageSrc(p.code)) : "";
          const totalM = p.lenMm > 0 ? `${((p.qty * p.lenMm) / 1000).toFixed(2)} m` : "-";
          const extraMeta = [p.rules, p.notes].filter(Boolean);
          const extraHtml = extraMeta.length
            ? `<div style="font-size:9.5px;color:#1e40af;margin-top:1px;">${escapeHtml(extraMeta.join(" • "))}</div>`
            : "";
          const imgCell = imgSrc
            ? `<img class="bs-thumb" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(p.code)}" />`
            : (p.attachment?.isPdf ? `<span style="font-size:15px;">&#128196;</span>` : "-");

          return `
            <tr>
              <td>${p.doors.map(t => `<span class="bs-door-tag">${escapeHtml(t)}</span>`).join("")}</td>
              ${showPhotos ? `<td class="ctr">${imgCell}</td>` : ""}
              <td><code><strong>${escapeHtml(p.code)}</strong></code></td>
              <td>${escapeHtml(p.desc)}${extraHtml}</td>
              <td class="num"><strong>${p.qty}</strong></td>
              <td class="num"><strong>${p.lenMm > 0 ? p.lenMm : "-"}</strong></td>
              <td class="num">${totalM}</td>
              <td class="ctr"><span class="bs-pick-box"></span></td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="${showPhotos ? 8 : 7}" style="text-align:center;padding:12px;color:var(--text-muted);">No active components required at this build station for the selected door(s).</td></tr>`;

    const attachParts = parts.filter(p => p.attachment && p.attachment.dataUrl);
    const attachHtml = attachParts.length
      ? `<div class="bs-attachments-wrap">
           <div class="bs-sec-lbl">Attached Custom Drawings &amp; Specifications</div>
           ${attachParts.map(p => {
             const att = p.attachment;
             const imgs = att.isPdf ? (att.pageImages || []) : [att.dataUrl];
             const meta = [p.doors.join(", "), p.lenMm ? `Cut: ${p.lenMm}mm` : "", p.rules, p.notes].filter(Boolean).join(" • ");
             const body = imgs.length
               ? imgs.map((src, i) => `<img class="bs-attach-img" src="${escapeHtml(src)}" alt="${escapeHtml(att.name)} p${i + 1}" />`).join("")
               : `<div style="padding:10px;font-size:11.5px;color:var(--text-muted);">&#128196; PDF attached: <strong>${escapeHtml(att.name)}</strong></div>`;
             return `
               <div class="bs-attach-card">
                 <div class="bs-attach-head">
                   <span><code>${escapeHtml(p.code)}</code> &mdash; ${escapeHtml(p.desc)}</span>
                   <span style="font-size:10.5px;color:var(--text-muted);font-weight:500;">${escapeHtml(meta)}</span>
                 </div>
                 ${body}
               </div>
             `;
           }).join("")}
         </div>`
      : "";

    return `
      <div class="bs-station-page">
        <div class="bs-station-banner ${station.bannerClass}">
          <div>
            <div class="bs-station-title">${escapeHtml(station.title)}</div>
            <div class="bs-station-sub">
              Job Doors: <strong>${totalDoorCount}</strong> (${doors.length} line${doors.length === 1 ? "" : "s"})${refDisplay}
              &bull; Date: ${escapeHtml(new Date().toLocaleDateString("en-GB"))}
            </div>
          </div>
          <div class="bs-ord-box">
            <div>ORD: <strong>${ordDisplay}</strong></div>
            <div style="font-size:10px;opacity:0.8;">Sheet ${pageNum} of ${totalPages}</div>
          </div>
        </div>

        <div class="${topGridClass}">
          <div class="bs-diagram-box">${buildStationSvg(station.key, doors)}</div>
          <div>
            <div class="bs-sec-lbl">Door Cut Schedule</div>
            ${renderScheduleTable(station.key, doors)}
          </div>
        </div>

        <div class="bs-sec-lbl">Station Picking &amp; Cut List</div>
        <table class="bs-table">
          <thead>
            <tr>
              <th>Doors</th>
              ${showPhotos ? `<th class="ctr">Img</th>` : ""}
              <th>Stock Code</th>
              <th>Description</th>
              <th class="num">Pick Qty</th>
              <th class="num">Cut Len (mm)</th>
              <th class="num">Total Len</th>
              <th class="ctr">Done</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${attachHtml}
      </div>
    `;
  }

  function renderJobBar() {
    const bar = document.getElementById("bsJobBar");
    if (!bar) return;
    const job = SWS.state.buildOrder;
    if (!job.items.length) {
      const snap = getActiveDrawerSnapshot(1);
      bar.innerHTML = snap
        ? `<span style="font-size:11.5px;color:var(--text-muted);">Previewing currently open door: <strong>${escapeHtml(snap.res.product.product_name)} (${snap.res.w}&times;${snap.res.h} mm)</strong>. Click <strong>+ Add Current Drawer Door</strong> or use <strong>+ Add to Job</strong> in the drawer to build a multi-door order.</span>`
        : `<span style="font-size:11.5px;color:var(--text-muted);">No doors in job queue.</span>`;
      return;
    }

    bar.innerHTML = `<span style="font-size:11.5px;font-weight:700;color:var(--text-muted);">Queued Doors:</span>` +
      job.items.map((item, idx) => `
        <span class="bs-door-chip">
          <span>D${idx + 1}: ${escapeHtml(item.res.product.product_id)} ${item.res.w}&times;${item.res.h} (${escapeHtml(item.buildTxt)})</span>
          <input type="number" class="bs-chip-qty" data-job-qty="${item.id}" min="1" max="99" value="${item.qty}" title="Quantity" />
          <button type="button" data-job-del="${item.id}" title="Remove door">&times;</button>
        </span>
      `).join("");
  }

  function getActiveStationsToRender(doors, includeEmpty) {
    let list = activeStationFilter === "all"
      ? STATIONS
      : STATIONS.filter(s => s.key === activeStationFilter);

    if (!includeEmpty && activeStationFilter === "all") {
      list = list.filter(s => aggregateStationParts(s.key, doors).length > 0);
      if (!list.length) list = STATIONS;
    }
    return list;
  }

  function renderBuildSheets() {
    renderJobBar();
    const host = document.getElementById("bsPreviewHost");
    if (!host) return;
    const doors = getStationDoors();
    if (!doors.length) {
      host.innerHTML = `<div style="padding:20px;text-align:center;color:var(--text-muted);">Select a door size first.</div>`;
      return;
    }

    const ordNo = document.getElementById("bsOrdNumber")?.value.trim() || "";
    const custRef = document.getElementById("bsCustRef")?.value.trim() || "";
    const showPhotos = document.getElementById("bsShowPhotosToggle")?.checked ?? true;
    const includeEmpty = document.getElementById("bsIncludeEmptyToggle")?.checked ?? false;

    const stations = getActiveStationsToRender(doors, includeEmpty);
    host.innerHTML = stations.map((st, idx) =>
      buildStationPageHtml(st, doors, ordNo, custRef, showPhotos, idx + 1, stations.length)
    ).join("");

    document.getElementById("bsFooterNote").textContent =
      `Showing ${stations.length} station sheet${stations.length === 1 ? "" : "s"} — each prints on a separate A4 page.`;
  }

  function addCurrentDoorToJob() {
    const qty = document.getElementById("buildDoorQty")?.value || 1;
    const snap = getActiveDrawerSnapshot(qty);
    if (!snap) {
      alert("Select a door cell or calculate a custom size BOM first.");
      return;
    }
    snap.id = SWS.state.buildOrder.nextId++;
    SWS.state.buildOrder.items.push(snap);
    updateQueueButtons();
    if (document.getElementById("buildSheetsModal")?.classList.contains("active")) {
      renderBuildSheets();
    }
  }

  function openBuildSheetsModal() {
    const doors = getStationDoors();
    if (!doors.length) {
      alert("Select a matrix cell or calculate a custom size BOM first.");
      return;
    }
    const ordEl = document.getElementById("bsOrdNumber");
    const refEl = document.getElementById("bsCustRef");
    if (ordEl && SWS.state.buildOrder.ordNumber && !ordEl.value) ordEl.value = SWS.state.buildOrder.ordNumber;
    if (refEl && SWS.state.buildOrder.custRef && !refEl.value) refEl.value = SWS.state.buildOrder.custRef;

    renderBuildSheets();
    document.getElementById("buildSheetsModal").classList.add("active");
  }

  function closeBuildSheetsModal() {
    document.getElementById("buildSheetsModal").classList.remove("active");
  }

  function printBuildSheets() {
    const doors = getStationDoors();
    if (!doors.length) return;
    const ordNo = document.getElementById("bsOrdNumber")?.value.trim() || "";
    const custRef = document.getElementById("bsCustRef")?.value.trim() || "";
    const showPhotos = document.getElementById("bsShowPhotosToggle")?.checked ?? true;
    const includeEmpty = document.getElementById("bsIncludeEmptyToggle")?.checked ?? false;
    const stations = getActiveStationsToRender(doors, includeEmpty);

    const printSheet = document.getElementById("printSheet");
    if (!printSheet) return;

    printSheet.innerHTML = stations.map((st, idx) =>
      buildStationPageHtml(st, doors, ordNo, custRef, showPhotos, idx + 1, stations.length)
    ).join("");

    const prevTitle = document.title;
    document.title = ordNo ? `Build-Sheets-${ordNo}` : `Factory-Build-Sheets`;
    window.addEventListener("afterprint", () => {
      document.title = prevTitle;
      printSheet.innerHTML = "";
    }, { once: true });
    window.print();
  }

  // Event wiring
  document.getElementById("addToBuildJobBtn")?.addEventListener("click", addCurrentDoorToJob);
  document.getElementById("openBuildSheetsBtn")?.addEventListener("click", openBuildSheetsModal);
  document.getElementById("closeBuildSheetsModalBtn")?.addEventListener("click", closeBuildSheetsModal);
  document.getElementById("buildSheetsModal")?.addEventListener("click", e => {
    if (e.target.id === "buildSheetsModal") closeBuildSheetsModal();
  });

  document.getElementById("bsStationTabs")?.addEventListener("click", e => {
    const btn = e.target.closest("button[data-station]");
    if (!btn) return;
    document.querySelectorAll("#bsStationTabs .seg-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    activeStationFilter = btn.dataset.station;
    renderBuildSheets();
  });

  document.getElementById("bsOrdNumber")?.addEventListener("input", e => {
    SWS.state.buildOrder.ordNumber = e.target.value;
    renderBuildSheets();
  });
  document.getElementById("bsCustRef")?.addEventListener("input", e => {
    SWS.state.buildOrder.custRef = e.target.value;
    renderBuildSheets();
  });
  document.getElementById("bsShowPhotosToggle")?.addEventListener("change", renderBuildSheets);
  document.getElementById("bsIncludeEmptyToggle")?.addEventListener("change", renderBuildSheets);

  document.getElementById("bsJobBar")?.addEventListener("input", e => {
    const inp = e.target.closest("input[data-job-qty]");
    if (!inp) return;
    const id = parseInt(inp.dataset.jobQty, 10);
    const item = SWS.state.buildOrder.items.find(x => x.id === id);
    if (item) {
      item.qty = Math.max(1, parseInt(inp.value, 10) || 1);
      renderBuildSheets();
    }
  });
  document.getElementById("bsJobBar")?.addEventListener("click", e => {
    const del = e.target.closest("button[data-job-del]");
    if (!del) return;
    const id = parseInt(del.dataset.jobDel, 10);
    SWS.state.buildOrder.items = SWS.state.buildOrder.items.filter(x => x.id !== id);
    updateQueueButtons();
    renderBuildSheets();
  });

  document.getElementById("bsAddCurrentBtn")?.addEventListener("click", addCurrentDoorToJob);
  document.getElementById("bsClearJobBtn")?.addEventListener("click", () => {
    SWS.state.buildOrder.items = [];
    updateQueueButtons();
    renderBuildSheets();
  });
  document.getElementById("bsPrintBtn")?.addEventListener("click", printBuildSheets);

  SWS.BuildSheets = { openBuildSheetsModal, addCurrentDoorToJob, renderBuildSheets };
})(window);