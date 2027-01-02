(function () {
  const DATA = window.TEMPLE_DATA;
  const LANGS = ["en", "zh", "ms", "my"];
  const PLACEHOLDER = "./assets/images/event-placeholder.svg"; // shown until an event has photos
  const STICKS = [0, 0, 3, 3, 3, 4]; // sticks placed at each guide step
  // Storage can be blocked (private mode), so never depend on it.
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }
  };
  // Language: ?lang= link, then the visitor's last choice, then the browser.
  let currentLang = [new URLSearchParams(location.search).get("lang"), store.get("lang"), ...(navigator.languages || [])]
    .map((w) => (w || "").slice(0, 2).toLowerCase())
    .find((w) => LANGS.includes(w)) || "en";
  let currentGuideLang = currentLang;
  let photoIdx = 0;
  const MY_MONTHS = ["ဇန်နဝါရီ", "ဖေဖော်ဝါရီ", "မတ်", "ဧပြီ", "မေ", "ဇွန်", "ဇူလိုင်", "ဩဂုတ်", "စက်တင်ဘာ", "အောက်တိုဘာ", "နိုဝင်ဘာ", "ဒီဇင်ဘာ"];

  const PAGES = [
    { id: "home", labelKey: "nav_home" },
    { id: "about", labelKey: "nav_about" },
    { id: "gallery", labelKey: "nav_gallery" },
    { id: "notices", labelKey: "nav_notices" },
    { id: "visit", labelKey: "nav_visit" },
    { id: "guide", labelKey: "nav_guide" },
    { id: "donate", labelKey: "nav_donate" }
  ];
  let currentPageId = "home";

  const mainView = document.getElementById("main-view");
  const detailView = document.getElementById("event-detail-view");
  const detailCard = document.getElementById("event-detail-card");
  const prevBtn = document.getElementById("prev-event-btn");
  const nextBtn = document.getElementById("next-event-btn");
  const backBtn = document.getElementById("back-to-archive-btn");
  const prevPageBtn = document.getElementById("prev-page-btn");
  const nextPageBtn = document.getElementById("next-page-btn");
  const pageIndicator = document.getElementById("page-indicator");

  const galleryGrid = document.getElementById("gallery-grid");
  const archiveGrid = document.getElementById("event-archive-grid");
  const etiquetteList = document.getElementById("etiquette-list");
  const guideStepsEl = document.getElementById("guide-steps");

  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");

  function t(key) {
    return (DATA.i18n[currentLang] && DATA.i18n[currentLang][key]) || DATA.i18n.en[key] || key;
  }

  // Not every browser ships Burmese locale data, so convert digits and dates here.
  function burmese(n) {
    return String(n).replace(/\d/g, (d) => "၀၁၂၃၄၅၆၇၈၉"[d]);
  }

  function num(n) {
    return currentLang === "my" ? burmese(n) : String(n);
  }

  function updateStatus() {
    const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kuala_Lumpur" }).format(new Date()));
    const open = hour >= 7 && hour < 19;
    const el = document.getElementById("open-status");
    el.textContent = t(open ? "open_now" : "closed_now");
    el.className = open ? "open" : "closed";
  }

  function showStep(i) {
    const lit = STICKS.slice(0, i + 1).reduce((sum, n) => sum + n, 0);
    document.querySelectorAll(".sticks i").forEach((s, n) => s.classList.toggle("lit", n < lit));
    guideStepsEl.querySelectorAll(".step-card").forEach((card, n) => card.setAttribute("aria-pressed", n === i));
    const words = DATA.i18n[currentGuideLang].sticks_placed;
    document.getElementById("stick-count").textContent = words.replace("{n}", currentGuideLang === "my" ? burmese(lit) : lit);
  }

  function eventText(ev) {
    if (currentLang === "zh") return { title: ev.titleZh, summary: ev.summaryZh, intro: ev.introZh, highlights: ev.highlightsZh, badge: ev.badgeZh, date: ev.dateZh };
    const en = { title: ev.titleEn, summary: ev.summaryEn, intro: ev.introEn, highlights: ev.highlightsEn, badge: ev.badgeEn, date: ev.dateEn };
    if (currentLang === "en") return en;
    const day = new Date(ev.dateEn);
    const date = currentLang === "ms"
      ? new Intl.DateTimeFormat("ms-MY", { dateStyle: "long" }).format(day)
      : `${burmese(day.getFullYear())} ခုနှစ်၊ ${MY_MONTHS[day.getMonth()]} ${burmese(day.getDate())} ရက်`;
    return { ...en, ...DATA.extra.events[ev.slug][currentLang], date };
  }

  function caption(idx) {
    return DATA.extra.captions[idx][currentLang];
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang === "zh" ? "zh-CN" : currentLang;
    document.querySelectorAll("[data-i18n-label]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nLabel)));
    document.querySelectorAll(".lang-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.lang === currentLang);
      b.setAttribute("aria-pressed", b.dataset.lang === currentLang);
    });
    document.getElementById("copy-status").textContent = "";
    updateStatus();
    // Hide the upcoming-event notice once its day has passed in Malaysia.
    const notYetPast = Date.now() < Date.parse("2027-02-01T00:00:00+08:00");
    document.querySelectorAll("[data-upcoming]").forEach((el) => { el.hidden = !notYetPast; });
    renderGallery();
    renderStrip();
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      el.textContent = t(key);
    });
    renderEtiquette();
    renderFaq();
    renderArchiveCards();
    updatePagePager();
    if (!detailView.hidden) {
      const slug = getEventSlugFromHash();
      if (slug) renderEventDetail(slug);
    }
  }

  function renderFaq() {
    const faq = DATA.faq[currentLang] || DATA.faq.en;
    document.getElementById("faq-title").textContent = faq.title;
    document.getElementById("faq-list").innerHTML = faq.items
      .map(([q, a]) => `<details><summary>${escapeHtml(q)}</summary><p>${escapeHtml(a)}</p></details>`)
      .join("");
  }

  function renderEtiquette() {
    const items = DATA.etiquette[currentLang] || DATA.etiquette.en;
    etiquetteList.innerHTML = items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  }

  const filtersEl = document.getElementById("gallery-filters");
  let album = "temple";

  // Previous / next stay inside the open album.
  function albumPhotos() {
    return DATA.gallery.map((_, i) => i).filter((i) => album === "all" || DATA.gallery[i].group === album);
  }

  function showPhoto(idx) {
    photoIdx = idx;
    lightboxImg.src = DATA.gallery[photoIdx].src;
    lightboxImg.alt = caption(photoIdx);
    lightboxCaption.textContent = caption(photoIdx);
  }

  function stepPhoto(step) {
    const list = albumPhotos();
    showPhoto(list[(list.indexOf(photoIdx) + step + list.length) % list.length]);
  }

  function renderGallery() {
    const keys = [...Object.keys(DATA.galleryGroups), "all"];
    filtersEl.innerHTML = keys
      .map((k) => {
        const name = k === "all" ? t("all_photos") : DATA.galleryGroups[k][currentLang];
        const count = DATA.gallery.filter((p) => k === "all" || p.group === k).length;
        return `<button type="button" class="filter-chip" data-album="${k}" aria-pressed="${k === album}">${escapeHtml(name)} (${num(count)})</button>`;
      })
      .join("");
    filtersEl.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        album = chip.dataset.album;
        renderGallery();
        filtersEl.querySelector(`[data-album="${album}"]`).focus();
      });
    });

    galleryGrid.innerHTML = DATA.gallery
      .map((item, idx) => {
        if (album !== "all" && item.group !== album) return "";
        const text = escapeHtml(caption(idx));
        return `
      <button type="button" class="gallery-item" data-gallery-idx="${idx}">
        <img src="${item.thumb || item.src}" alt="" loading="lazy" />
        <div class="gallery-item-caption">${text}</div>
      </button>`;
      })
      .join("");

    galleryGrid.querySelectorAll("button.gallery-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        showPhoto(Number(btn.dataset.galleryIdx));
        opener = btn;
        lightbox.hidden = false;
        document.body.classList.add("no-scroll");
        lightboxClose.focus();
      });
    });
  }

  // Home page photo strip: drifts sideways as the page scrolls, until the visitor swipes it.
  const strip = document.getElementById("filmstrip");
  let stripTouched = false;
  function renderStrip() {
    const picks = Object.keys(DATA.galleryGroups).flatMap((g) =>
      DATA.gallery.map((p, i) => ({ p, i })).filter((x) => x.p.group === g).slice(0, 2));
    strip.innerHTML = picks.map(({ p, i }) =>
      `<figure><img src="${p.thumb || p.src}" alt="" loading="lazy" /><figcaption>${escapeHtml(caption(i))}</figcaption></figure>`).join("");
  }
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  ["pointerdown", "wheel", "keydown"].forEach((type) =>
    strip.addEventListener(type, () => { stripTouched = true; }, { passive: true }));
  window.addEventListener("scroll", () => {
    if (stripTouched || calm.matches || !strip.offsetParent) return;
    const box = strip.getBoundingClientRect();
    const seen = Math.min(1, Math.max(0, (innerHeight - box.top) / (innerHeight + box.height)));
    strip.scrollLeft = seen * (strip.scrollWidth - strip.clientWidth);
  }, { passive: true });

  function renderArchiveCards() {
    archiveGrid.innerHTML = DATA.events
      .map((ev) => {
        const badgeClass = ev.badgeType === "past" ? "badge-past" : "badge-archive";
        const { badge: badgeText, title, summary } = eventText(ev);
        return `
        <button type="button" class="event-card" data-event-slug="${ev.slug}">
          <img class="event-card-thumb${ev.image ? "" : " placeholder"}" src="${ev.image || PLACEHOLDER}" alt="${escapeHtml(title)}" loading="lazy"${ev.imagePos ? ` style="object-position:${ev.imagePos}"` : ""} />
          <div class="event-card-body">
            <span class="badge ${badgeClass}">${escapeHtml(badgeText)}</span>
            <h4>${escapeHtml(title)}</h4>
            <p class="event-card-meta">${escapeHtml(summary)}</p>
            <span class="event-card-cta">${escapeHtml(t("view_details"))}</span>
          </div>
        </button>`;
      })
      .join("");

    archiveGrid.querySelectorAll(".event-card").forEach((card) => {
      card.addEventListener("click", () => {
        openEventPage(card.dataset.eventSlug);
      });
    });
  }

  function renderGuide(lang) {
    currentGuideLang = lang;
    document.querySelectorAll(".guide-tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.guideLang === lang);
      tab.setAttribute("aria-selected", tab.dataset.guideLang === lang);
    });
    const steps = DATA.guideSteps[lang] || DATA.guideSteps.en;
    guideStepsEl.innerHTML = steps
      .map(
        (step, idx) => `
      <article class="step-card" role="button" tabindex="0" aria-pressed="false">
        <span class="step-num">${idx + 1}</span>
        <h3>${escapeHtml(step.title)}</h3>
        <p>${escapeHtml(step.body)}</p>
      </article>`
      )
      .join("");
    guideStepsEl.querySelectorAll(".step-card").forEach((card, idx) => {
      card.addEventListener("click", () => showStep(idx));
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showStep(idx); }
      });
    });
    showStep(-1);
  }

  function renderEventDetail(slug) {
    const index = DATA.events.findIndex((e) => e.slug === slug);
    if (index === -1) {
      showMainView();
      return;
    }

    const ev = DATA.events[index];
    const isZh = currentLang === "zh";
    const badgeClass = ev.badgeType === "past" ? "badge-past" : "badge-archive";

    const { title, intro, highlights, badge, date } = eventText(ev);
    const secondaryTitle = isZh ? ev.titleEn : ev.titleZh;
    const highlightsTitle = t("highlights");
    const archiveNote = t("archive_note");

    detailCard.innerHTML = `
      <img class="detail-hero-img${ev.image ? "" : " placeholder"}${ev.imagePos ? " whole" : ""}" src="${ev.image || PLACEHOLDER}" alt="${escapeHtml(title)}" />
      <div class="detail-content">
        <span class="badge ${badgeClass}">${escapeHtml(badge)}</span>
        <h1 tabindex="-1">${escapeHtml(title)}</h1>
        <div class="detail-meta-row">
          <span>📅 ${escapeHtml(date)}</span>
          <span>📍 ${escapeHtml(ev.location)}</span>
          <span>☸ ${escapeHtml(secondaryTitle)}</span>
        </div>
        <p class="detail-intro">${escapeHtml(intro)}</p>
        ${DATA.recaps[ev.slug] ? `<p>${escapeHtml(DATA.recaps[ev.slug][currentLang])}</p>` : ""}
        ${highlights.length ? `<div class="detail-highlights">
          <h3>${escapeHtml(highlightsTitle)}</h3>
          <ul>
            ${highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join("")}
          </ul>
        </div>` : ""}
        ${(DATA.photos[ev.slug] || []).length ? `<div class="event-photos">${DATA.photos[ev.slug].map((p) => `
          <figure>
            <a href="${p.src}" target="_blank" rel="noopener"><img src="${p.src}" alt="${escapeHtml(p[currentLang])}" loading="lazy" /></a>
            <figcaption>${escapeHtml(p[currentLang])}</figcaption>
          </figure>`).join("")}
        </div>` : ""}
        <p class="detail-archive-note">${escapeHtml(archiveNote)}</p>
      </div>
    `;

    const prevEv = DATA.events[(index - 1 + DATA.events.length) % DATA.events.length];
    const nextEv = DATA.events[(index + 1) % DATA.events.length];
    prevBtn.textContent = `← ${eventText(prevEv).title}`;
    nextBtn.textContent = `${eventText(nextEv).title} →`;
    prevBtn.onclick = () => openEventPage(prevEv.slug);
    nextBtn.onclick = () => openEventPage(nextEv.slug);

    mainView.hidden = true;
    detailView.hidden = false;
    setTitle(title);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  const HOME_TITLE = document.title;
  function setTitle(name) {
    document.title = name ? `${name} · Samnak Sambodhi 三宝寺` : HOME_TITLE;
  }

  function updatePagePager() {
    if (detailView.hidden) setTitle(currentPageId === "home" ? "" : t(PAGES.find((p) => p.id === currentPageId).labelKey));
    const idx = PAGES.findIndex((p) => p.id === currentPageId);
    const safeIdx = idx === -1 ? 0 : idx;
    pageIndicator.textContent = `${safeIdx + 1} / ${PAGES.length}`;

    if (safeIdx > 0) {
      const prev = PAGES[safeIdx - 1];
      prevPageBtn.disabled = false;
      prevPageBtn.textContent = `← ${t("prev_label")}: ${t(prev.labelKey)}`;
      prevPageBtn.onclick = () => navigateToPage(prev.id);
    } else {
      prevPageBtn.disabled = true;
      prevPageBtn.textContent = `← ${t("prev_label")}`;
      prevPageBtn.onclick = null;
    }

    if (safeIdx < PAGES.length - 1) {
      const next = PAGES[safeIdx + 1];
      nextPageBtn.disabled = false;
      nextPageBtn.textContent = `${t("next_label")}: ${t(next.labelKey)} →`;
      nextPageBtn.onclick = () => navigateToPage(next.id);
    } else {
      const home = PAGES[0];
      nextPageBtn.disabled = false;
      nextPageBtn.textContent = `${t("nav_home")} ↺`;
      nextPageBtn.onclick = () => navigateToPage(home.id);
    }
  }

  function showPage(pageId) {
    const validPage = PAGES.some((p) => p.id === pageId) ? pageId : "home";
    currentPageId = validPage;
    detailView.hidden = true;
    mainView.hidden = false;

    document.querySelectorAll(".page-section").forEach((section) => {
      section.classList.toggle("active-page", section.dataset.page === validPage);
    });

    document.querySelectorAll(".main-nav a[data-page-link]").forEach((link) => {
      link.classList.toggle("active", link.dataset.pageLink === validPage);
    });

    updatePagePager();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function navigateToPage(pageId) {
    window.location.hash = `#${pageId}`;
  }

  function showMainView() {
    showPage(currentPageId);
  }

  function openEventPage(slug) {
    window.location.hash = `#event/${slug}`;
  }

  function getEventSlugFromHash() {
    const match = window.location.hash.match(/^#event\/([a-z0-9-]+)$/);
    return match ? match[1] : null;
  }

  function handleHashChange() {
    const slug = getEventSlugFromHash();
    if (slug) {
      document.querySelectorAll(".main-nav a[data-page-link]").forEach((link) => {
        link.classList.toggle("active", link.dataset.pageLink === "notices");
      });
      renderEventDetail(slug);
      return;
    }

    const rawHash = window.location.hash.replace(/^#/, "");
    const targetPage = PAGES.some((p) => p.id === rawHash) ? rawHash : "home";
    showPage(targetPage);
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  // Event listeners
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentLang = btn.dataset.lang;
      store.set("lang", currentLang);
      const url = new URL(location.href);
      url.searchParams.set("lang", currentLang);
      history.replaceState(null, "", url);
      applyTranslations();
      renderGuide(currentLang);
    });
  });

  document.querySelectorAll(".guide-tab").forEach((tab) => {
    tab.addEventListener("click", () => renderGuide(tab.dataset.guideLang));
  });

  backBtn.addEventListener("click", () => {
    navigateToPage("notices");
  });

  document.querySelectorAll(".main-nav a, #brand-home-link").forEach((link) => {
    link.addEventListener("click", () => {
      if (!detailView.hidden) {
        detailView.hidden = true;
        mainView.hidden = false;
      }
    });
  });

  let opener = null;
  function closeLightbox() {
    if (lightbox.hidden) return;
    lightbox.hidden = true;
    document.body.classList.remove("no-scroll");
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  }
  lightboxClose.addEventListener("click", closeLightbox);
  window.addEventListener("hashchange", closeLightbox);

  lightbox.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const items = [...lightbox.querySelectorAll("button")];
    const next = (items.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + items.length) % items.length;
    e.preventDefault();
    items[next].focus();
  });

  let touchX = null;
  lightbox.addEventListener("touchstart", (e) => { touchX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  lightbox.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 50) stepPhoto(dx < 0 ? 1 : -1);
  }, { passive: true });

  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLightbox();
  });

  window.addEventListener("hashchange", handleHashChange);

  document.getElementById("sticks").innerHTML = "<i></i>".repeat(13);
  document.getElementById("lb-prev").addEventListener("click", () => stepPhoto(-1));
  document.getElementById("lb-next").addEventListener("click", () => stepPhoto(1));
  document.addEventListener("keydown", (e) => {
    if (lightbox.hidden) return;
    if (e.key === "ArrowLeft") stepPhoto(-1);
    if (e.key === "ArrowRight") stepPhoto(1);
  });

  const sizeBtn = document.getElementById("size-btn");
  function setSize(big) {
    document.documentElement.classList.toggle("big", big);
    sizeBtn.setAttribute("aria-pressed", big);
  }
  sizeBtn.addEventListener("click", () => {
    const big = !document.documentElement.classList.contains("big");
    setSize(big);
    store.set("big", big ? "1" : "");
  });
  setSize(store.get("big") === "1");

  document.getElementById("copy-btn").addEventListener("click", async () => {
    const dd = document.querySelector("#visit .info-list dd");
    try {
      await navigator.clipboard.writeText(dd.textContent.trim());
      document.getElementById("copy-status").textContent = t("copied");
    } catch {
      getSelection().selectAllChildren(dd);
    }
  });
  setInterval(updateStatus, 60000);

  // Initial render
  applyTranslations();
  renderGuide(currentGuideLang);
  handleHashChange();
})();
