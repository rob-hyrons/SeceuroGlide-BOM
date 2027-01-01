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

    // If locked while viewing the Recipes tab, switch back to Matrix
    if (!unlocked) {
      const recipesTab = document.querySelector('.tab-btn[data-tab="recipesPanel"]');
      if (recipesTab && recipesTab.classList.contains("active")) {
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

  document.getElementById("adminModeBtn")?.addEventListener("click", () => {
    if (isAdmin()) {
      setAdmin(false);
    } else {
      openPinModal();
    }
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

  applyAdminUI();

  SWS.Admin = {
    isAdmin,
    setAdmin,
    openPinModal,
    applyAdminUI
  };
})(window);