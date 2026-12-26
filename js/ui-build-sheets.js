(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const StockHub = SWS.StockHub;
  const escapeHtml = SWS.escapeHtml;

  const STATIONS = [
    { key: "axle", title: "1. AXLE, BOX, MOTOR & SAFETY BRAKE", bannerClass: "st-axle", regex: /axle|box|motor|brake/ },
    { key: "curtain", title: "2. CURTAIN & BOTTOM SLAT", bannerClass: "st-curtain", regex: /curtain|slat|bottom/ },
    { key: "guide", title: "3. GUIDES & CHANNELS", bannerClass: "st-guide", regex: /guide|angle|channel/ },
    { key: "accessories", title: "4. ACCESSORIES, ELECTRICAL & FIXINGS", bannerClass: "st-accessories", regex: null }
  ];

  // Job state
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
        code: cl.code || "CUSTOM",
        zone: "Accessories",
        group: "Custom",
        desc: cl.desc || "Custom Item",
        qty: Number(cl.qty) || 1,
        lenMm: 0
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

  function buildStationSvg(stationKey, doors) {
    const single = doors.length === 1 ? doors[0] : null;
    const r = single ? single.res : null;

    if (stationKey === "axle") {
      const axleTxt = r ? `${Math.round(r.axleLen)} mm` : "[A] See Table";
      const boxTopLen = single ? findCutLen(single, /box.*top|bx.*t/i) : "[B] See Table";
      const epTxt = r ? `${r.epSize || "-"} mm` : "[C] See Table";
      return `
        <svg viewBox="0 0 240 140" width="225" height="130" style="font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
          <rect x="16" y="28" width="208" height="58" fill="#fef9c3" stroke="#334155" stroke-width="1.2"/>
          <rect x="16" y="28" width="8" height="58" fill="#cbd5e1" stroke="#334155" stroke-width="1"/>
          <rect x="216" y="28" width="8" height="58" fill="#cbd5e1" stroke="#334155" stroke-width="1"/>
          <rect x="26" y="47" width="188" height="18" fill="#fff" stroke="#0f172a" stroke-width="1.2"/>
          <rect x="28" y="49" width="76" height="14" fill="#94a3b8" stroke="#334155" stroke-width="0.9" stroke-dasharray="3,2"/>
          <line x1="26" y1="16" x2="214" y2="16" stroke="#b45309" stroke-width="1.4"/>
          <line x1="26" y1="12" x2="26" y2="22" stroke="#b45309" stroke-width="1.4"/>
          <line x1="214" y1="12" x2="214" y2="22" stroke="#b45309" stroke-width="1.4"/>
          <text x="120" y="12" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400e">Axle Cut: ${escapeHtml(axleTxt)}</text>
          <line x1="16" y1="103" x2="224" y2="103" stroke="#1e40af" stroke-width="1.4"/>
          <line x1="16" y1="98" x2="16" y2="108" stroke="#1e40af" stroke-width="1.4"/>
          <line x1="224" y1="98" x2="224" y2="108" stroke="#1e40af" stroke-width="1.4"/>
          <text x="120" y="116" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1e40af">Box Cut: ${escapeHtml(boxTopLen)}</text>
          <text x="120" y="132" text-anchor="middle" font-size="9" font-weight="600" fill="#475569">EP/Box Size: ${escapeHtml(epTxt)} • Motor + SB</text>
        </svg>
      `;
    }

    if (stationKey === "curtain") {
      const cwTxt = r ? `${Math.round(r.curtainW)} mm` : "[A] See Table";
      const slatTxt = r ? `${r.slatQty} × ${r.product.slat_pitch_mm}mm` : "[B] See Table";
      const rubTxt = single ? findCutLen(single, /bs730|bs771|rubber|safety edge/i) : "[C] See Table";
      let slats = "";
      for (let i = 0; i < 6; i++) {
        slats += `<rect x="36" y="${26 + i * 11}" width="168" height="11" fill="#94a3b8" stroke="#1e293b" stroke-width="0.9"/>`;
      }
      return `
        <svg viewBox="0 0 240 140" width="225" height="130" style="font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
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

    if (stationKey === "guide") {
      const ghTxt = r ? `${Math.round(r.gh)} mm (×2)` : "[A] See Table";
      const owTxt = r ? `OW: ${r.ow} mm` : "L & R Channels";
      return `
        <svg viewBox="0 0 240 140" width="225" height="130" style="font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
          <rect x="44" y="16" width="22" height="98" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.3"/>
          <rect x="174" y="16" width="22" height="98" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.3"/>
          <line x1="55" y1="22" x2="55" y2="108" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3,2"/>
          <line x1="185" y1="22" x2="185" y2="108" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3,2"/>
          <line x1="120" y1="16" x2="120" y2="114" stroke="#0369a1" stroke-width="1.4"/>
          <line x1="114" y1="16" x2="126" y2="16" stroke="#0369a1" stroke-width="1.4"/>
          <line x1="114" y1="114" x2="126" y2="114" stroke="#0369a1" stroke-width="1.4"/>
          <text x="120" y="62" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0c4a6e" style="background:#fff;">Guide Cut:</text>
          <text x="120" y="75" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0c4a6e">${escapeHtml(ghTxt)}</text>
          <text x="120" y="131" text-anchor="middle" font-size="9" font-weight="600" fill="#475569">${escapeHtml(owTxt)} • Brushes &amp; Inserts</text>
        </svg>
      `;
    }

    const totalDoors = doors.reduce((s, d) => s + d.qty, 0);
    return `
      <svg viewBox="0 0 240 140" width="225" height="130" style="font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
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
              <th>Door</th><th class="ctr">Qty</th><th>Product &amp; Size (mm)</th>
              <th class="num">EP / Box</th><th class="num">Axle Cut</th><th class="num">Box Cut</th><th>Motor / Safety Brake</th>
            </tr>
          </thead>
          <tbody>
            ${doors.map(d => {
              const r = d.res;
              const boxCut = findCutLen(d, /box.*top|box.*bot|bx004|bx050|bx250|bx300/i);
              return `
                <tr>
                  <td><span class="bs-door-tag">${escapeHtml(d.tag)}</span></td>
                  <td class="ctr"><strong>&times;${d.qty}</strong></td>
                  <td><strong>${escapeHtml(r.product.product_id)}</strong> &bull; ${r.w}&times;${r.h}</td>
                  <td class="num">${r.epSize || "-"}mm (${escapeHtml((r.optionValues && r.optionValues.box) || "-")})</td>
                  <td class="num"><strong>${Math.round(r.axleLen)} mm</strong></td>
                  <td class="num"><strong>${escapeHtml(boxCut)}</strong></td>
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
              <th>Door</th><th class="ctr">Qty</th><th>Product &amp; Size (mm)</th>
              <th class="num">Guide Cut (GH)</th><th>Guide Stock Code(s)</th><th>Box Opt</th>
            </tr>
          </thead>
          <tbody>
            ${doors.map(d => {
              const r = d.res;
              const gLines = d.activeLines.filter(l => classifyLineStation(l) === "guide");
              const gCodes = Array.from(new Set(gLines.map(l => l.code))).join(", ") || "-";
              return `
                <tr>
                  <td><span class="bs-door-tag">${escapeHtml(d.tag)}</span></td>
                  <td class="ctr"><strong>&times;${d.qty}</strong></td>
                  <td><strong>${escapeHtml(r.product.product_id)}</strong> &bull; ${r.w}&times;${r.h}</td>
                  <td class="num"><strong>${Math.round(r.gh)} mm</strong> (2/door)</td>
                  <td><code>${escapeHtml(gCodes)}</code></td>
                  <td>${escapeHtml((r.optionValues && r.optionValues.box) || "full")}</td>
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
    // Group rows that share exact Stock Code + Cut Length + Description so multi-door sheets stay compact,
    // while different cut lengths stay separate per Door tag.
    const map = new Map();
    const list = [];

    doors.forEach(d => {
      d.activeLines.forEach(l => {
        if (classifyLineStation(l) !== stationKey) return;
        const lenRounded = l.lenMm ? Math.round(l.lenMm) : 0;
        const groupKey = `${l.code}|${lenRounded}|${l.desc}`;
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

    const rowsHtml = parts.length
      ? parts.map(p => {
          const imgSrc = showPhotos ? StockHub.getPartImageSrc(p.code) : "";
          const totalM = p.lenMm > 0 ? `${((p.qty * p.lenMm) / 1000).toFixed(2)} m` : "-";
          return `
            <tr>
              <td>${p.doors.map(t => `<span class="bs-door-tag">${escapeHtml(t)}</span>`).join("")}</td>
              ${showPhotos ? `<td class="ctr">${imgSrc ? `<img class="bs-thumb" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(p.code)}" />` : "-"}</td>` : ""}
              <td><code><strong>${escapeHtml(p.code)}</strong></code></td>
              <td>${escapeHtml(p.desc)}</td>
              <td class="num"><strong>${p.qty}</strong></td>
              <td class="num"><strong>${p.lenMm > 0 ? p.lenMm : "-"}</strong></td>
              <td class="num">${totalM}</td>
              <td class="ctr"><span class="bs-pick-box"></span></td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="${showPhotos ? 8 : 7}" style="text-align:center;padding:12px;color:var(--text-muted);">No active components required at this build station for the selected door(s).</td></tr>`;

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

        <div class="bs-top-grid">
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