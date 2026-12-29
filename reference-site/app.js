(function () {
  "use strict";

  const DATA = window.KESTREL_DATA;
  if (!DATA) return;

  const state = {
    lang: "zh",
    category: "all",
    search: "",
    sort: "default",
    tray: [], // [{ sku, qty }]
    activeModalSku: null,
    lastReceipt: null
  };

  // Safe localStorage helpers (works even in strict file:// contexts)
  function loadPref(key, fallback) {
    try {
      const val = window.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function savePref(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_) {
      // ignore storage restriction
    }
  }

  function t(key) {
    return (DATA.i18n[state.lang] && DATA.i18n[state.lang][key]) || key;
  }

  function pick(obj, baseField) {
    return obj[baseField + "_" + state.lang] || obj[baseField + "_zh"] || obj[baseField] || "";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // =========================================================================
  // Render Functions
  // =========================================================================

  function applyStaticI18n() {
    document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (DATA.i18n[state.lang][key]) {
        el.textContent = t(key);
      }
    });

    const brandNameEl = document.getElementById("brand-name-display");
    if (brandNameEl) {
      brandNameEl.textContent = state.lang === "zh" ? "隼翼精密" : "Kestrel";
    }
    const langBtn = document.getElementById("lang-toggle");
    if (langBtn) {
      langBtn.textContent = state.lang === "zh" ? "EN" : "中文";
    }

    const searchInput = document.getElementById("product-search");
    if (searchInput) searchInput.placeholder = t("search_placeholder");

    const nameIn = document.getElementById("rfq-name");
    const compIn = document.getElementById("rfq-company");
    const emailIn = document.getElementById("rfq-email");
    const notesIn = document.getElementById("rfq-notes");
    if (nameIn) nameIn.placeholder = t("rfq_name_ph");
    if (compIn) compIn.placeholder = t("rfq_company_ph");
    if (emailIn) emailIn.placeholder = t("rfq_email_ph");
    if (notesIn) notesIn.placeholder = t("rfq_notes_ph");

    const fName = document.getElementById("footer-company-name");
    const fTag = document.getElementById("footer-tagline");
    const fAddr = document.getElementById("footer-address");
    const fNotice = document.getElementById("footer-notice");
    if (fName) fName.textContent = pick(DATA.brand, "name");
    if (fTag) fTag.textContent = pick(DATA.brand, "tagline");
    if (fAddr) fAddr.textContent = pick(DATA.brand, "address");
    if (fNotice) fNotice.textContent = pick(DATA.brand, "fictional_notice");
  }

  function renderHeroKpis() {
    const container = document.getElementById("hero-kpis");
    if (!container) return;
    container.innerHTML = DATA.hero_kpis
      .map(
        (kpi) => `
        <div class="kpi-card">
          <span class="kpi-value mono">${escapeHtml(kpi.value)}</span>
          <span class="kpi-label">${escapeHtml(pick(kpi, "label"))}</span>
        </div>`
      )
      .join("");
  }

  function renderCapabilitiesAndFleet() {
    const capGrid = document.getElementById("capabilities-grid");
    if (capGrid) {
      capGrid.innerHTML = DATA.capabilities
        .map(
          (cap) => `
          <article class="cap-card">
            <div>
              <div class="cap-top">
                <span class="cap-code mono">${escapeHtml(cap.code)}</span>
                <span class="cap-count mono">${escapeHtml(pick(cap, "equipment_count"))}</span>
              </div>
              <h3>${escapeHtml(pick(cap, "title"))}</h3>
              <p>${escapeHtml(pick(cap, "summary"))}</p>
            </div>
            <div class="cap-specs mono">
              <div class="cap-spec-row"><span>${escapeHtml(t("cap_tol_label"))}</span><strong>${escapeHtml(cap.tolerance)}</strong></div>
              <div class="cap-spec-row"><span>${escapeHtml(t("cap_env_label"))}</span><strong>${escapeHtml(cap.envelope)}</strong></div>
              <div class="cap-spec-row"><span>${escapeHtml(t("cap_finish_label"))}</span><strong>${escapeHtml(cap.surface_finish)}</strong></div>
            </div>
          </article>`
        )
        .join("");
    }

    const fleetBody = document.getElementById("fleet-tbody");
    if (fleetBody) {
      fleetBody.innerHTML = DATA.equipment_fleet
        .map(
          (eq) => `
          <tr>
            <td class="mono"><strong>${escapeHtml(eq.model)}</strong></td>
            <td>${escapeHtml(pick(eq, "type"))}</td>
            <td class="mono">${eq.qty}</td>
            <td class="mono">${escapeHtml(pick(eq, "accuracy"))}</td>
            <td class="mono">${escapeHtml(eq.travel)}</td>
          </tr>`
        )
        .join("");
    }
  }

  function getFilteredProducts() {
    const q = state.search.trim().toLowerCase();
    let list = DATA.products.filter((p) => {
      if (state.category !== "all" && p.category !== state.category) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        p.sku,
        p.name_zh,
        p.name_en,
        p.material_zh,
        p.material_en,
        p.industry_zh,
        p.industry_en,
        p.category_zh,
        p.category_en
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    if (state.sort === "tolerance") {
      list = list.slice().sort((a, b) => a.tolerance_um - b.tolerance_um);
    } else if (state.sort === "leadtime") {
      list = list.slice().sort((a, b) => a.lead_time_days - b.lead_time_days);
    }
    return list;
  }

  function isInTray(sku) {
    return state.tray.some((item) => item.sku === sku);
  }

  function renderProducts() {
    const grid = document.getElementById("products-grid");
    const emptyEl = document.getElementById("products-empty");
    const countEl = document.getElementById("catalog-count");
    if (!grid || !emptyEl || !countEl) return;

    const list = getFilteredProducts();
    countEl.textContent = t("prod_count_tpl")
      .replace("{n}", String(list.length))
      .replace("{total}", String(DATA.products.length));

    if (list.length === 0) {
      grid.innerHTML = "";
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    grid.innerHTML = list
      .map((p) => {
        const added = isInTray(p.sku);
        return `
        <article class="product-card" data-sku="${escapeHtml(p.sku)}">
          <div class="product-media">
            <img src="${escapeHtml(p.svg)}" alt="${escapeHtml(pick(p, "name"))}" width="360" height="220" loading="lazy">
          </div>
          <div class="product-body">
            <div class="product-meta-row">
              <span class="sku-tag mono">${escapeHtml(p.sku)}</span>
              <span class="industry-tag">${escapeHtml(pick(p, "industry"))}</span>
            </div>
            <h3 class="product-title">${escapeHtml(pick(p, "name"))}</h3>
            <p class="product-desc">${escapeHtml(pick(p, "summary"))}</p>
            <div class="product-spec-list mono">
              <div class="product-spec-item">
                <span>${escapeHtml(t("modal_tol"))}</span>
                <strong>${escapeHtml(p.tolerance)}</strong>
              </div>
              <div class="product-spec-item">
                <span>${escapeHtml(t("modal_rough"))}</span>
                <strong>${escapeHtml(p.roughness)}</strong>
              </div>
              <div class="product-spec-item">
                <span>${escapeHtml(t("modal_material"))}</span>
                <strong>${escapeHtml(pick(p, "material"))}</strong>
              </div>
              <div class="product-spec-item">
                <span>${escapeHtml(t("modal_lead"))}</span>
                <strong>${escapeHtml(pick(p, "lead_time"))}</strong>
              </div>
            </div>
            <div class="product-actions">
              <button type="button" class="btn-outline btn-sm js-open-spec" data-sku="${escapeHtml(p.sku)}">${escapeHtml(t("prod_btn_spec"))}</button>
              <button type="button" class="btn-sm ${added ? "btn-outline btn-added" : "btn-primary"} js-add-tray" data-sku="${escapeHtml(p.sku)}">${escapeHtml(added ? t("prod_btn_added") : t("prod_btn_add"))}</button>
            </div>
          </div>
        </article>`;
      })
      .join("");
  }

  function renderQualityAndCerts() {
    const stepsEl = document.getElementById("quality-steps-grid");
    if (stepsEl) {
      stepsEl.innerHTML = DATA.quality_steps
        .map(
          (s) => `
          <article class="quality-step-card">
            <div class="step-head">
              <span class="step-num mono">${escapeHtml(s.step)}</span>
              <span class="step-code mono">${escapeHtml(s.code)}</span>
            </div>
            <h3>${escapeHtml(pick(s, "title"))}</h3>
            <p>${escapeHtml(pick(s, "desc"))}</p>
            <span class="step-metric mono">${escapeHtml(pick(s, "metric"))}</span>
          </article>`
        )
        .join("");
    }

    const certsEl = document.getElementById("certs-grid");
    if (certsEl) {
      certsEl.innerHTML = DATA.certifications
        .map(
          (c) => `
          <article class="cert-card">
            <div class="cert-standard mono">${escapeHtml(c.standard)}</div>
            <p class="cert-scope">${escapeHtml(pick(c, "scope"))}</p>
            <div class="cert-id mono">${escapeHtml(t("cert_id_label"))}${escapeHtml(c.cert_id)}</div>
          </article>`
        )
        .join("");
    }
  }

  function renderCases() {
    const casesEl = document.getElementById("cases-grid");
    if (!casesEl) return;
    casesEl.innerHTML = DATA.case_studies
      .map(
        (c) => `
        <article class="case-card">
          <div class="case-tag mono">${escapeHtml(pick(c, "tag"))}</div>
          <div class="case-client">${escapeHtml(pick(c, "client"))}</div>
          <h3>${escapeHtml(pick(c, "title"))}</h3>
          <div class="case-block">
            <strong>${escapeHtml(t("case_challenge"))}</strong>
            ${escapeHtml(pick(c, "challenge"))}
          </div>
          <div class="case-block">
            <strong>${escapeHtml(t("case_solution"))}</strong>
            ${escapeHtml(pick(c, "solution"))}
          </div>
          <div class="case-metrics">
            ${c.metrics
              .map(
                (m) => `
                <div class="case-metric">
                  <strong class="mono">${escapeHtml(m.value)}</strong>
                  <span>${escapeHtml(pick(m, "label"))}</span>
                </div>`
              )
              .join("")}
          </div>
        </article>`
      )
      .join("");
  }

  function renderFaq() {
    const faqEl = document.getElementById("faq-list");
    if (!faqEl) return;
    faqEl.innerHTML = DATA.faqs
      .map(
        (item, idx) => `
        <div class="faq-item">
          <button type="button" class="faq-trigger" aria-expanded="${idx === 0 ? "true" : "false"}" aria-controls="faq-panel-${idx}" id="faq-btn-${idx}">
            <span>${escapeHtml(pick(item, "q"))}</span>
            <span class="faq-icon" aria-hidden="true">+</span>
          </button>
          <div class="faq-panel" id="faq-panel-${idx}" role="region" aria-labelledby="faq-btn-${idx}" ${idx === 0 ? "" : "hidden"}>
            <p>${escapeHtml(pick(item, "a"))}</p>
          </div>
        </div>`
      )
      .join("");
  }

  // =========================================================================
  // Lead-Time & Process Estimator
  // =========================================================================

  function updateEstimator() {
    const mat = document.getElementById("est-material").value;
    const tol = document.getElementById("est-tolerance").value;
    const qty = document.getElementById("est-qty").value;

    const matDays = { al7075: 0, peek: 0, ss316l: 1, ti64: 2 };
    const tolDays = { std: 3, prec: 5, ultra: 7 };
    const qtyDays = { proto: 0, pilot: 5, volume: 11 };

    const totalDays = matDays[mat] + tolDays[tol] + qtyDays[qty];
    const maxDays = totalDays + (qty === "volume" ? 4 : 2);

    const routeMap = {
      zh: {
        std: "3/4 轴高速 CNC 精铣 + 常规去毛刺",
        prec: "五轴联动一次装夹 CNC + 机内测头校准",
        ultra: "9 轴走心 / 慢走丝 + 恒温超精密磨削"
      },
      en: {
        std: "3/4-Axis High-Speed CNC + Precision Deburring",
        prec: "5-Axis Single-Setup CNC + In-Machine Probing",
        ultra: "9-Axis Swiss / Wire EDM + Match Grinding"
      }
    };

    const qcMap = {
      zh: {
        std: "材质证明 + AQL 1.0 抽检报告",
        prec: "首件 FAI 全尺寸 + CMM 关键尺寸报告",
        ultra: "20°C 恒温 CMM 100% 全检 + AS9102 / CPK 报告"
      },
      en: {
        std: "EN 10204 3.1 Cert + AQL 1.0 Inspection",
        prec: "Full FAI + CMM CTQ Dimensional Report",
        ultra: "100% 20°C CMM + AS9102 / CPK Trace Package"
      }
    };

    const costBase = { al7075: 1.0, peek: 1.15, ss316l: 1.35, ti64: 1.75 };
    const tolMult = { std: 1.0, prec: 1.35, ultra: 1.85 };
    const qtyDisc = { proto: 1.25, pilot: 1.0, volume: 0.72 };
    const indexVal = (costBase[mat] * tolMult[tol] * qtyDisc[qty]).toFixed(2);

    document.getElementById("est-res-route").textContent = routeMap[state.lang][tol];
    document.getElementById("est-res-lead").textContent =
      state.lang === "zh"
        ? `${totalDays} – ${maxDays} 个工作日`
        : `${totalDays} – ${maxDays} Business Days`;
    document.getElementById("est-res-qc").textContent = qcMap[state.lang][tol];
    document.getElementById("est-res-cost").textContent = `${indexVal}× BASE`;
  }

  // =========================================================================
  // Product Spec Modal
  // =========================================================================

  function openSpecModal(sku) {
    const product = DATA.products.find((p) => p.sku === sku);
    if (!product) return;
    state.activeModalSku = sku;

    document.getElementById("spec-modal-sku").textContent = `${product.sku} · ${pick(product, "category")}`;
    document.getElementById("spec-modal-title").textContent = pick(product, "name");

    const highlights = state.lang === "zh" ? product.highlights_zh : product.highlights_en;
    const body = document.getElementById("spec-modal-body");
    body.innerHTML = `
      <div class="spec-modal-grid">
        <div class="spec-drawing-box">
          <img src="${escapeHtml(product.svg)}" alt="${escapeHtml(pick(product, "name"))}" width="360" height="220">
          <p style="margin:12px 0 0;font-size:0.875rem;color:var(--text-secondary);">${escapeHtml(pick(product, "summary"))}</p>
        </div>
        <div>
          <div class="spec-kv-list mono">
            <div class="spec-kv"><span>${escapeHtml(t("modal_material"))}</span><strong>${escapeHtml(pick(product, "material"))}</strong></div>
            <div class="spec-kv"><span>${escapeHtml(t("modal_dims"))}</span><strong>${escapeHtml(product.dimensions)}</strong></div>
            <div class="spec-kv"><span>${escapeHtml(t("modal_tol"))}</span><strong>${escapeHtml(product.tolerance)}</strong></div>
            <div class="spec-kv"><span>${escapeHtml(t("modal_rough"))}</span><strong>${escapeHtml(product.roughness)}</strong></div>
            <div class="spec-kv"><span>${escapeHtml(t("modal_finish"))}</span><strong>${escapeHtml(pick(product, "finish"))}</strong></div>
            <div class="spec-kv"><span>${escapeHtml(t("modal_moq"))}</span><strong>${escapeHtml(pick(product, "moq"))}</strong></div>
            <div class="spec-kv"><span>${escapeHtml(t("modal_lead"))}</span><strong>${escapeHtml(pick(product, "lead_time"))}</strong></div>
            <div class="spec-kv"><span>${escapeHtml(t("modal_price"))}</span><strong>${escapeHtml(product.unit_price_ref)}</strong></div>
          </div>
          <strong style="font-size:0.9rem;">${escapeHtml(t("modal_highlights"))}</strong>
          <ul class="spec-highlights">
            ${highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join("")}
          </ul>
        </div>
      </div>`;

    const addBtn = document.getElementById("spec-modal-add-btn");
    addBtn.textContent = isInTray(sku) ? t("prod_btn_added") : t("prod_btn_add");

    const modal = document.getElementById("spec-modal");
    modal.hidden = false;
    document.getElementById("spec-modal-close").focus();
  }

  function closeSpecModal() {
    document.getElementById("spec-modal").hidden = true;
    state.activeModalSku = null;
  }

  // =========================================================================
  // RFQ Basket Drawer
  // =========================================================================

  function addToTray(sku) {
    const existing = state.tray.find((item) => item.sku === sku);
    if (existing) {
      existing.qty += 10;
    } else {
      state.tray.push({ sku: sku, qty: 10 });
    }
    updateTrayUI();
    renderProducts();
  }

  function changeTrayQty(sku, delta) {
    const item = state.tray.find((i) => i.sku === sku);
    if (!item) return;
    item.qty = Math.max(1, item.qty + delta);
    updateTrayUI();
  }

  function removeFromTray(sku) {
    state.tray = state.tray.filter((i) => i.sku !== sku);
    updateTrayUI();
    renderProducts();
  }

  function updateTrayUI() {
    const badge = document.getElementById("tray-count");
    if (badge) {
      badge.textContent = String(state.tray.length);
      badge.classList.toggle("has-items", state.tray.length > 0);
    }

    const banner = document.getElementById("rfq-basket-banner");
    if (banner) {
      if (state.tray.length === 0) {
        banner.textContent = t("rfq_basket_hint_empty");
      } else {
        banner.textContent = t("rfq_basket_hint_filled").replace("{n}", String(state.tray.length));
      }
    }

    const body = document.getElementById("tray-list-body");
    const summaryEl = document.getElementById("tray-summary-text");
    const fillBtn = document.getElementById("tray-fill-btn");
    if (!body || !summaryEl) return;

    if (state.tray.length === 0) {
      body.innerHTML = `<p style="color:var(--text-secondary);font-size:0.9rem;">${escapeHtml(t("tray_empty"))}</p>`;
      summaryEl.textContent = "";
      if (fillBtn) fillBtn.disabled = true;
      return;
    }

    if (fillBtn) fillBtn.disabled = false;
    const totalQty = state.tray.reduce((sum, i) => sum + i.qty, 0);
    summaryEl.textContent = t("tray_total_tpl")
      .replace("{n}", String(state.tray.length))
      .replace("{qty}", String(totalQty));

    body.innerHTML = state.tray
      .map((item) => {
        const p = DATA.products.find((prod) => prod.sku === item.sku);
        if (!p) return "";
        return `
        <div class="tray-item">
          <div class="tray-item-top">
            <div>
              <span class="sku-tag mono">${escapeHtml(p.sku)}</span>
              <div style="font-weight:700;font-size:0.92rem;margin-top:4px;">${escapeHtml(pick(p, "name"))}</div>
            </div>
            <button type="button" class="btn-ghost btn-sm js-tray-remove" data-sku="${escapeHtml(p.sku)}" aria-label="Remove ${escapeHtml(p.sku)}">&times;</button>
          </div>
          <div class="tray-item-controls">
            <span class="mono" style="font-size:0.78rem;color:var(--text-secondary);">${escapeHtml(p.tolerance)} · ${escapeHtml(p.unit_price_ref)}</span>
            <div class="qty-stepper">
              <button type="button" class="js-tray-dec" data-sku="${escapeHtml(p.sku)}" aria-label="Decrease quantity">-</button>
              <span class="mono">${item.qty}</span>
              <button type="button" class="js-tray-inc" data-sku="${escapeHtml(p.sku)}" aria-label="Increase quantity">+</button>
            </div>
          </div>
        </div>`;
      })
      .join("");
  }

  function populateRfqFromTray() {
    const lines = state.tray.map((item) => {
      const p = DATA.products.find((prod) => prod.sku === item.sku);
      return p ? `- ${p.sku} (${pick(p, "name")}) | Qty: ${item.qty} pcs | Tol: ${p.tolerance}` : "";
    });
    const notesEl = document.getElementById("rfq-notes");
    if (notesEl && lines.length > 0) {
      const header = state.lang === "zh" ? "参考询价清单明细：\n" : "Selected Reference SKUs:\n";
      notesEl.value = header + lines.join("\n");
    }
    document.getElementById("tray-drawer").hidden = true;
    document.getElementById("rfq").scrollIntoView({ behavior: "smooth" });
    if (notesEl) notesEl.focus();
  }

  // =========================================================================
  // RFQ Form Validation & Offline Receipt
  // =========================================================================

  function clearFieldErrors() {
    ["rfq-name", "rfq-company", "rfq-email", "rfq-notes"].forEach((id) => {
      const input = document.getElementById(id);
      const err = document.getElementById("err-" + id);
      if (input) {
        input.classList.remove("invalid");
        input.removeAttribute("aria-invalid");
      }
      if (err) err.textContent = "";
    });
  }

  function setFieldError(id, msg) {
    const input = document.getElementById(id);
    const err = document.getElementById("err-" + id);
    if (input) {
      input.classList.add("invalid");
      input.setAttribute("aria-invalid", "true");
    }
    if (err) err.textContent = msg;
  }

  function handleRfqSubmit(e) {
    e.preventDefault();
    clearFieldErrors();

    const name = document.getElementById("rfq-name").value.trim();
    const company = document.getElementById("rfq-company").value.trim();
    const email = document.getElementById("rfq-email").value.trim();
    const notes = document.getElementById("rfq-notes").value.trim();
    const process = document.getElementById("rfq-process").value;
    const tolerance = document.getElementById("rfq-tolerance").value;
    const cad = document.getElementById("rfq-cad").value;

    let firstInvalid = null;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (name.length < 2) {
      setFieldError("rfq-name", t("err_name"));
      firstInvalid = firstInvalid || document.getElementById("rfq-name");
    }
    if (company.length < 2) {
      setFieldError("rfq-company", t("err_company"));
      firstInvalid = firstInvalid || document.getElementById("rfq-company");
    }
    if (!emailRegex.test(email)) {
      setFieldError("rfq-email", t("err_email"));
      firstInvalid = firstInvalid || document.getElementById("rfq-email");
    }
    if (notes.length < 10) {
      setFieldError("rfq-notes", t("err_notes"));
      firstInvalid = firstInvalid || document.getElementById("rfq-notes");
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const now = new Date();
    const stamp =
      now.getFullYear().toString() +
      String(now.getMonth() + 1).padStart(2, "0") +
      String(now.getDate()).padStart(2, "0");
    const rand = String(Math.floor(1000 + Math.random() * 9000));
    const rfqId = `RFQ-KP-${stamp}-${rand}`;

    const payload = {
      rfq_id: rfqId,
      created_at: now.toISOString(),
      vendor: DATA.brand.name_en,
      contact: { name, company, email },
      engineering: { process, tolerance, cad_format: cad },
      selected_skus: state.tray.map((i) => ({ sku: i.sku, qty: i.qty })),
      notes
    };

    state.lastReceipt = payload;
    const receiptBody = document.getElementById("receipt-modal-body");
    receiptBody.innerHTML = `
      <p style="margin-top:0;color:var(--text-secondary);font-size:0.9rem;">${escapeHtml(t("receipt_sub"))}</p>
      <p class="mono" style="font-weight:700;color:var(--teal);">${escapeHtml(t("receipt_id_label"))}: ${escapeHtml(rfqId)}</p>
      <pre class="receipt-pre mono">${escapeHtml(JSON.stringify(payload, null, 2))}</pre>
    `;
    document.getElementById("receipt-modal").hidden = false;
    document.getElementById("receipt-close-btn").focus();
  }

  function downloadReceiptJson() {
    if (!state.lastReceipt) return;
    const blob = new Blob([JSON.stringify(state.lastReceipt, null, 2)], {
      type: "application/json;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.lastReceipt.rfq_id}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================

  function renderAll() {
    applyStaticI18n();
    renderHeroKpis();
    renderCapabilitiesAndFleet();
    renderProducts();
    updateEstimator();
    renderQualityAndCerts();
    renderCases();
    renderFaq();
    updateTrayUI();
  }

  function bindEvents() {
    // Language Switcher
    document.getElementById("lang-toggle").addEventListener("click", () => {
      state.lang = state.lang === "zh" ? "en" : "zh";
      savePref("kestrel_lang", state.lang);
      renderAll();
    });

    // Mobile Menu
    const mobileBtn = document.getElementById("mobile-menu-btn");
    const mobileNav = document.getElementById("mobile-nav");
    mobileBtn.addEventListener("click", () => {
      const open = mobileNav.hidden;
      mobileNav.hidden = !open;
      mobileBtn.setAttribute("aria-expanded", String(open));
    });
    mobileNav.addEventListener("click", (e) => {
      if (e.target.tagName === "A") {
        mobileNav.hidden = true;
        mobileBtn.setAttribute("aria-expanded", "false");
      }
    });

    // Category Filters
    document.getElementById("category-filters").addEventListener("click", (e) => {
      const btn = e.target.closest(".pill-btn");
      if (!btn) return;
      state.category = btn.getAttribute("data-category");
      document.querySelectorAll("#category-filters .pill-btn").forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      renderProducts();
    });

    // Search & Sort
    document.getElementById("product-search").addEventListener("input", (e) => {
      state.search = e.target.value;
      renderProducts();
    });
    document.getElementById("product-sort").addEventListener("change", (e) => {
      state.sort = e.target.value;
      renderProducts();
    });
    document.getElementById("reset-filters-btn").addEventListener("click", () => {
      state.category = "all";
      state.search = "";
      state.sort = "default";
      document.getElementById("product-search").value = "";
      document.getElementById("product-sort").value = "default";
      document.querySelectorAll("#category-filters .pill-btn").forEach((b) => {
        const active = b.getAttribute("data-category") === "all";
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      renderProducts();
    });

    // Product Card Actions (Event Delegation)
    document.getElementById("products-grid").addEventListener("click", (e) => {
      const specBtn = e.target.closest(".js-open-spec");
      if (specBtn) {
        openSpecModal(specBtn.getAttribute("data-sku"));
        return;
      }
      const addBtn = e.target.closest(".js-add-tray");
      if (addBtn) {
        addToTray(addBtn.getAttribute("data-sku"));
      }
    });

    // Spec Modal Actions
    document.getElementById("spec-modal-close").addEventListener("click", closeSpecModal);
    document.getElementById("spec-modal-dismiss").addEventListener("click", closeSpecModal);
    document.getElementById("spec-modal").addEventListener("click", (e) => {
      if (e.target.id === "spec-modal") closeSpecModal();
    });
    document.getElementById("spec-modal-add-btn").addEventListener("click", () => {
      if (state.activeModalSku) {
        addToTray(state.activeModalSku);
        document.getElementById("spec-modal-add-btn").textContent = t("prod_btn_added");
      }
    });

    // Tray Drawer
    document.getElementById("tray-open-btn").addEventListener("click", () => {
      document.getElementById("tray-drawer").hidden = false;
      document.getElementById("tray-close-btn").focus();
    });
    document.getElementById("tray-close-btn").addEventListener("click", () => {
      document.getElementById("tray-drawer").hidden = true;
    });
    document.getElementById("tray-drawer").addEventListener("click", (e) => {
      if (e.target.id === "tray-drawer") {
        document.getElementById("tray-drawer").hidden = true;
      }
    });
    document.getElementById("tray-list-body").addEventListener("click", (e) => {
      const inc = e.target.closest(".js-tray-inc");
      const dec = e.target.closest(".js-tray-dec");
      const rem = e.target.closest(".js-tray-remove");
      if (inc) changeTrayQty(inc.getAttribute("data-sku"), 5);
      if (dec) changeTrayQty(dec.getAttribute("data-sku"), -5);
      if (rem) removeFromTray(rem.getAttribute("data-sku"));
    });
    document.getElementById("tray-clear-btn").addEventListener("click", () => {
      state.tray = [];
      updateTrayUI();
      renderProducts();
    });
    document.getElementById("tray-fill-btn").addEventListener("click", populateRfqFromTray);

    // Estimator Controls
    ["est-material", "est-tolerance", "est-qty"].forEach((id) => {
      document.getElementById(id).addEventListener("change", updateEstimator);
    });
    document.getElementById("est-apply-btn").addEventListener("click", () => {
      const matText = document.getElementById("est-material").selectedOptions[0].textContent;
      const tolVal = document.getElementById("est-tolerance").value;
      const qtyText = document.getElementById("est-qty").selectedOptions[0].textContent;
      const route = document.getElementById("est-res-route").textContent;
      const lead = document.getElementById("est-res-lead").textContent;

      const tolMap = { std: "±0.020 mm", prec: "±0.005 mm", ultra: "±0.002 mm" };
      document.getElementById("rfq-tolerance").value = tolMap[tolVal];
      const notesEl = document.getElementById("rfq-notes");
      notesEl.value =
        state.lang === "zh"
          ? `估算器配置预填：\n- 材料：${matText}\n- 目标批量：${qtyText}\n- 推荐工艺：${route}\n- 预计交期：${lead}`
          : `Estimator Configuration:\n- Material: ${matText}\n- Target Volume: ${qtyText}\n- Route: ${route}\n- Est. Lead Time: ${lead}`;
      document.getElementById("rfq").scrollIntoView({ behavior: "smooth" });
      notesEl.focus();
    });

    // FAQ Accordion
    document.getElementById("faq-list").addEventListener("click", (e) => {
      const trigger = e.target.closest(".faq-trigger");
      if (!trigger) return;
      const expanded = trigger.getAttribute("aria-expanded") === "true";
      const panelId = trigger.getAttribute("aria-controls");
      trigger.setAttribute("aria-expanded", String(!expanded));
      const panel = document.getElementById(panelId);
      if (panel) panel.hidden = expanded;
    });

    // RFQ Form & Receipt Modal
    document.getElementById("rfq-form").addEventListener("submit", handleRfqSubmit);
    document.getElementById("rfq-reset-btn").addEventListener("click", clearFieldErrors);
    const closeReceipt = () => {
      document.getElementById("receipt-modal").hidden = true;
    };
    document.getElementById("receipt-close-btn").addEventListener("click", closeReceipt);
    document.getElementById("receipt-dismiss-btn").addEventListener("click", closeReceipt);
    document.getElementById("receipt-modal").addEventListener("click", (e) => {
      if (e.target.id === "receipt-modal") closeReceipt();
    });
    document.getElementById("receipt-download-btn").addEventListener("click", downloadReceiptJson);

    // Escape closes active dialogs
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!document.getElementById("spec-modal").hidden) closeSpecModal();
        if (!document.getElementById("tray-drawer").hidden) {
          document.getElementById("tray-drawer").hidden = true;
        }
        if (!document.getElementById("receipt-modal").hidden) closeReceipt();
      }
    });
  }

  // Init
  const savedLang = loadPref("kestrel_lang", "zh");
  if (savedLang === "zh" || savedLang === "en") {
    state.lang = savedLang;
  }
  bindEvents();
  renderAll();
})();
