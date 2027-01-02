(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const ADMIN_PIN = "1975";
  const STORAGE_KEY = "swsbom_admin_unlocked";

  let memoryUnlocked = false;
  try {
    memoryUnlocked = sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    memoryUnlocked = false;
  }

  let pendingDeleteCallback = null;
  let pendingAddCallback = null;

  function isAdmin() {
    return memoryUnlocked;
  }

  function setAdmin(state) {
    memoryUnlocked = !!state;
    try {
      if (memoryUnlocked) sessionStorage.setItem(STORAGE_KEY, "1");
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage restrictions
    }
    applyAdminUI();
  }

  function applyAdminUI() {
    const unlocked = isAdmin();
    document.querySelectorAll("[data-admin-only]").forEach(el => {
      el.classList.toggle("hidden", !unlocked);
    });

    const btn = document.getElementById("adminModeBtn");
    if (btn) {
      btn.classList.toggle("btn-admin-unlocked", unlocked);
      btn.innerHTML = unlocked ? "&#128275; Admin: ON" : "&#128274; Admin";
      btn.title = unlocked
        ? "Admin Mode Active — Click to Lock"
        : "Unlock Admin Mode (PIN required)";
    }

if (!unlocked) {
      const recipesTab = document.querySelector('.tab-btn[data-tab="recipesPanel"]');
      const slatTab = document.querySelector('.tab-btn[data-tab="slatManagerPanel"]');
      if ((recipesTab && recipesTab.classList.contains("active")) || (slatTab && slatTab.classList.contains("active"))) {
        document.querySelector('.tab-btn[data-tab="matrixPanel"]')?.click();
      }
    }

    if (SWS.ImageLayout && SWS.ImageLayout.refreshIfOpen) {
      SWS.ImageLayout.refreshIfOpen();
    }
  }

  function openPinModal() {
    const modal = document.getElementById("adminPinModal");
    const inp = document.getElementById("adminPinInput");
    const err = document.getElementById("adminPinError");
    if (!modal || !inp) return;
    inp.value = "";
    err?.classList.add("hidden");
    modal.classList.add("active");
    setTimeout(() => inp.focus(), 30);
  }

  function closePinModal() {
    document.getElementById("adminPinModal")?.classList.remove("active");
  }

  function populateStockDatalist() {
    const dl = document.getElementById("stockHubCodeList");
    if (!dl) return;
    const list = SWS.state.stockList || [];
    dl.innerHTML = list.map(e =>
      `<option value="${SWS.escapeHtml(e.code)}">${SWS.escapeHtml(e.desc)}</option>`
    ).join("");
  }

  function openDeleteRecipeModal(row, onConfirm) {
    if (!row) return;
    const modal = document.getElementById("confirmDeleteModal");
    const msg = document.getElementById("confirmDeleteMsg");
    if (!modal || !msg) return;

    const entry = SWS.StockHub.getStockEntry(row.stock_code);
    const desc = row.desc_override || (entry && entry.desc) || "";
    msg.innerHTML = `Are you sure you want to delete <strong><code>${SWS.escapeHtml(row.stock_code)}</code></strong>${desc ? ` (${SWS.escapeHtml(desc)})` : ""} from <strong>${SWS.escapeHtml(row.product_id)}</strong> (${SWS.escapeHtml(row.zone)})?`;
    pendingDeleteCallback = onConfirm || null;
    modal.classList.add("active");
  }

  function closeDeleteModal() {
    document.getElementById("confirmDeleteModal")?.classList.remove("active");
    pendingDeleteCallback = null;
  }

  function updateAddStockPreview() {
    const code = String(document.getElementById("addRecCode")?.value || "").trim().toUpperCase();
    const prev = document.getElementById("addRecStockPreview");
    if (!prev) return;
    if (!code) {
      prev.className = "rec-stock-preview";
      prev.textContent = "Type a stock code above to preview SWS Stock Hub details.";
      return;
    }
    if (code.startsWith("@")) {
      prev.className = "rec-stock-preview found";
      prev.textContent = `Lookup token (${code}) — resolved dynamically at calculation time.`;
      return;
    }
    const e = SWS.StockHub.getStockEntry(code);
    if (e) {
      prev.className = "rec-stock-preview found";
      prev.textContent = `Matched: ${e.desc} • ${e.cfDesc || e.stockType || "EACH"} • £${e.costEach.toFixed(2)}${e.lengthM > 0 ? ` • ${e.lengthM}m` : ""}`;
    } else {
      prev.className = "rec-stock-preview";
      prev.textContent = "Not found in SWS Stock Hub — set a Cost Fallback (£) below if this is a theoretical/non-stock item.";
    }
  }

  function defaultGroupForZone(zone) {
    if (zone === "Axle & Box") return "Axle";
    if (zone === "Curtain") return "Curtain";
    if (zone === "Guides") return "Guide";
    return "Accessories";
  }

  function openAddRecipeModal(opts, onAdded) {
    const modal = document.getElementById("addRecipeItemModal");
    if (!modal) return;
    populateStockDatalist();

    const prodSel = document.getElementById("addRecProduct");
    const products = (SWS.Engine.getRecipes().products || []);
    const activeId = (opts && opts.productId) || SWS.state.activeProductId;
    prodSel.innerHTML = products.map(p =>
      `<option value="${SWS.escapeHtml(p.product_id)}" ${p.product_id === activeId ? "selected" : ""}>${SWS.escapeHtml(p.product_name)} (${SWS.escapeHtml(p.product_id)})</option>`
    ).join("") + `<option value="*">* (Shared across all products)</option>`;

    const zone = (opts && opts.zone) || "Accessories";
    document.getElementById("addRecZone").value = zone;
    document.getElementById("addRecGroup").value = defaultGroupForZone(zone);
    document.getElementById("addRecCode").value = "";
    document.getElementById("addRecDesc").value = "";

    const defaultCond = zone === "Curtain"
      ? 'build != "axle_only"'
      : (zone === "Axle & Box" ? 'build != "curtain_only"' : 'build == "none"');
    const condPreset = document.getElementById("addRecCondPreset");
    condPreset.value = defaultCond;
    document.getElementById("addRecCond").value = defaultCond;

    document.getElementById("addRecQtyPreset").value = "";
    document.getElementById("addRecQty").value = "1";
    document.getElementById("addRecLenPreset").value = "";
    document.getElementById("addRecLen").value = "0";
    document.getElementById("addRecUnitMode").value = "auto";
    document.getElementById("addRecWaste").value = "none";
    document.getElementById("addRecBarMm").value = "0";
    document.getElementById("addRecFallback").value = "0";
    document.getElementById("addRecRuleTag").value = "F";
    document.getElementById("addRecNotes").value = "";
    document.getElementById("addRecError").classList.add("hidden");
    updateAddStockPreview();

    pendingAddCallback = onAdded || null;
    modal.classList.add("active");
    setTimeout(() => document.getElementById("addRecCode").focus(), 30);
  }

  function closeAddRecipeModal() {
    document.getElementById("addRecipeItemModal")?.classList.remove("active");
    pendingAddCallback = null;
  }

  // Admin PIN modal wiring
  document.getElementById("adminModeBtn")?.addEventListener("click", () => {
    if (isAdmin()) setAdmin(false);
    else openPinModal();
  });
  document.getElementById("closeAdminPinModalBtn")?.addEventListener("click", closePinModal);
  document.getElementById("cancelAdminPinBtn")?.addEventListener("click", closePinModal);
  document.getElementById("adminPinModal")?.addEventListener("click", e => {
    if (e.target.id === "adminPinModal") closePinModal();
  });
  document.getElementById("adminPinForm")?.addEventListener("submit", e => {
    e.preventDefault();
    const inp = document.getElementById("adminPinInput");
    const err = document.getElementById("adminPinError");
    if (!inp) return;
    if (String(inp.value).trim() === ADMIN_PIN) {
      closePinModal();
      setAdmin(true);
    } else {
      err?.classList.remove("hidden");
      inp.select();
    }
  });

  // Confirm Delete modal wiring
  document.getElementById("closeConfirmDeleteBtn")?.addEventListener("click", closeDeleteModal);
  document.getElementById("confirmDeleteNoBtn")?.addEventListener("click", closeDeleteModal);
  document.getElementById("confirmDeleteModal")?.addEventListener("click", e => {
    if (e.target.id === "confirmDeleteModal") closeDeleteModal();
  });
  document.getElementById("confirmDeleteYesBtn")?.addEventListener("click", () => {
    const cb = pendingDeleteCallback;
    closeDeleteModal();
    if (cb) cb();
  });

  // Add Recipe Item modal wiring
  document.getElementById("closeAddRecipeModalBtn")?.addEventListener("click", closeAddRecipeModal);
  document.getElementById("cancelAddRecipeBtn")?.addEventListener("click", closeAddRecipeModal);
  document.getElementById("addRecipeItemModal")?.addEventListener("click", e => {
    if (e.target.id === "addRecipeItemModal") closeAddRecipeModal();
  });
  document.getElementById("addRecCode")?.addEventListener("input", updateAddStockPreview);
  document.getElementById("addRecZone")?.addEventListener("change", e => {
    document.getElementById("addRecGroup").value = defaultGroupForZone(e.target.value);
  });
  document.getElementById("addRecCondPreset")?.addEventListener("change", e => {
    if (e.target.value !== "custom") {
      document.getElementById("addRecCond").value = e.target.value;
    }
  });
  document.getElementById("addRecQtyPreset")?.addEventListener("change", e => {
    if (e.target.value) document.getElementById("addRecQty").value = e.target.value;
  });
  document.getElementById("addRecLenPreset")?.addEventListener("change", e => {
    if (e.target.value !== "") document.getElementById("addRecLen").value = e.target.value;
  });

  document.getElementById("addRecipeForm")?.addEventListener("submit", e => {
    e.preventDefault();
    const errEl = document.getElementById("addRecError");
    const showErr = msg => {
      errEl.textContent = msg;
      errEl.classList.remove("hidden");
    };

    const code = String(document.getElementById("addRecCode").value || "").trim().toUpperCase();
    const condition = String(document.getElementById("addRecCond").value || "always").trim() || "always";
    const qty_formula = String(document.getElementById("addRecQty").value || "1").trim() || "1";
    const len_formula_mm = String(document.getElementById("addRecLen").value || "0").trim() || "0";

    if (!code) return showErr("Stock Code is required.");

    for (const [lbl, expr] of [["Condition", condition], ["Qty Formula", qty_formula], ["Length Formula", len_formula_mm]]) {
      const chk = SWS.Expr.validate(expr);
      if (!chk.ok) return showErr(`${lbl} syntax error: ${chk.error}`);
    }

    const newRow = {
      product_id: document.getElementById("addRecProduct").value || SWS.state.activeProductId,
      zone: document.getElementById("addRecZone").value || "Accessories",
      group_label: String(document.getElementById("addRecGroup").value || "Accessories").trim(),
      stock_code: code,
      desc_override: String(document.getElementById("addRecDesc").value || "").trim(),
      condition,
      qty_formula,
      len_formula_mm,
      unit_mode: document.getElementById("addRecUnitMode").value || "auto",
      waste_rule: document.getElementById("addRecWaste").value || "none",
      stock_bar_mm: SWS.num(document.getElementById("addRecBarMm").value),
      cost_fallback: SWS.num(document.getElementById("addRecFallback").value),
      rule_tag: document.getElementById("addRecRuleTag").value || "F",
      notes: String(document.getElementById("addRecNotes").value || "").trim()
    };

    const list = SWS.Engine.getRecipes().bomRecipes;
    let insertIdx = list.length;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].product_id === newRow.product_id) {
        insertIdx = i + 1;
        break;
      }
    }
    list.splice(insertIdx, 0, newRow);
    document.getElementById("fileStatusBadge")?.classList.add("dirty");

    const cb = pendingAddCallback;
    closeAddRecipeModal();
    if (cb) cb(newRow);
  });

  applyAdminUI();

  SWS.Admin = {
    isAdmin,
    setAdmin,
    openPinModal,
    applyAdminUI,
    populateStockDatalist,
    openDeleteRecipeModal,
    openAddRecipeModal
  };
})(window);