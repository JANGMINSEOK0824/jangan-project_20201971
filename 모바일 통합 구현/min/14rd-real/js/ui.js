/**
 * 공용 UI 유틸 — 아이콘, 카드, 저장함, 상태 화면, 토스트, 헤더 동작
 */
(function () {
  "use strict";

  /* ───────────── 아이콘 (24px 라인 아이콘) ───────────── */
  const ICONS = {
    search: '<circle cx="11" cy="11" r="7.5"/><path d="m20.5 20.5-4.2-4.2"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    arrowUpRight: '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4"/><path d="m15.4 6.5-6.8 4"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z"/>',
    clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
    parking: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9.5 17V7h3.5a3 3 0 0 1 0 6H9.5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    navigation: '<path d="m3 11 19-9-9 19-2-8-8-2Z"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3Z"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4.5M12 8h.01"/>',
    paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.05Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
    mountain: '<path d="m8 3 4 8 5-5 5 15H2Z"/>',
    landmark: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l9 5H3Z"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
    route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    bike: '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
    bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    utensils: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3Zm0 0v7"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4M12 17h.01"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5"/>',
  };

  function icon(name, cls = "") {
    return `<svg class="ico${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ICONS.info}</svg>`;
  }

  function hydrateIcons(root = document) {
    root.querySelectorAll("i[data-icon]").forEach((el) => {
      el.insertAdjacentHTML("afterend", icon(el.dataset.icon, el.className));
      el.remove();
    });
  }

  /* ───────────── 텍스트 유틸 ───────────── */
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

  /** API 의 HTML 섞인 문자열 → 순수 텍스트 (스크립트 실행 없음) */
  function toText(html) {
    if (!html) return "";
    const withBreaks = String(html).replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li)>/gi, "\n");
    const doc = new DOMParser().parseFromString(withBreaks, "text/html");
    return (doc.body.textContent || "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  /** 홈페이지 필드(<a href=...> 문자열)에서 안전한 URL 만 추출 */
  function extractUrl(html) {
    if (!html) return "";
    const href = String(html).match(/href=["']?([^"'\s>]+)/i);
    const raw = href ? href[1] : (String(html).match(/https?:\/\/[^\s"'<>]+/i) || [])[0];
    if (!raw) return "";
    const url = raw.replace(/&amp;/g, "&");
    return /^https?:\/\//i.test(url) ? url : `http://${url.replace(/^\/+/, "")}`;
  }

  const https = (url) => (url ? String(url).replace(/^http:\/\//i, "https://") : "");

  /* ───────────── 날짜 / 거리 ───────────── */
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  function parseYmd(s) {
    const m = String(s || "").match(/^(\d{4})(\d{2})(\d{2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function fmtDate(s, sep = ".") {
    const d = parseYmd(s);
    return d ? `${d.getFullYear()}${sep}${pad(d.getMonth() + 1)}${sep}${pad(d.getDate())}` : "";
  }
  function fmtShort(s) {
    const d = parseYmd(s);
    return d ? `${pad(d.getMonth() + 1)}.${pad(d.getDate())}` : "";
  }
  const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

  /** 행사 상태: ongoing / upcoming / ended */
  function eventStatus(start, end) {
    const s = parseYmd(start), e = parseYmd(end) || s, t = today();
    if (!s) return { key: "unknown", label: "" };
    if (t < s) {
      const days = Math.round((s - t) / 86400000);
      return { key: "upcoming", label: days === 0 ? "오늘 시작" : `D-${days}` };
    }
    if (t > e) return { key: "ended", label: "종료" };
    const left = Math.round((e - t) / 86400000);
    return { key: "ongoing", label: left === 0 ? "오늘 마감" : "진행 중" };
  }

  function fmtDistance(m) {
    const n = Number(m);
    if (!Number.isFinite(n)) return "";
    return n < 1000 ? `${Math.round(n)}m` : `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}km`;
  }

  function regionLabel(addr) {
    if (!addr) return "";
    const [a, b] = String(addr).trim().split(/\s+/);
    const short = window.Codes.shortRegion(a);
    return b && !/^\d/.test(b) ? `${short} ${b}` : short;
  }

  /* ───────────── 저장함 (localStorage) ───────────── */
  const SAVED_KEY = "ongil.saved.v1";
  const registry = new Map(); // contentid → 카드 스냅샷

  const Saved = {
    all() {
      try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch (_) { return []; }
    },
    write(list) {
      localStorage.setItem(SAVED_KEY, JSON.stringify(list));
      syncSavedCount();
      document.dispatchEvent(new CustomEvent("saved:change"));
    },
    has(id) { return Saved.all().some((x) => x.contentid === String(id)); },
    toggle(snapshot) {
      const list = Saved.all();
      const i = list.findIndex((x) => x.contentid === String(snapshot.contentid));
      if (i >= 0) { list.splice(i, 1); Saved.write(list); return false; }
      list.unshift({ ...snapshot, contentid: String(snapshot.contentid), savedAt: Date.now() });
      Saved.write(list);
      return true;
    },
    remove(id) { Saved.write(Saved.all().filter((x) => x.contentid !== String(id))); },
    clear() { Saved.write([]); },
  };

  function snapshot(it) {
    return {
      contentid: String(it.contentid),
      contenttypeid: String(it.contenttypeid || ""),
      title: it.title || "",
      firstimage: it.firstimage || it.firstimage2 || "",
      addr1: it.addr1 || "",
      eventstartdate: it.eventstartdate || "",
      eventenddate: it.eventenddate || "",
    };
  }

  function syncSavedCount() {
    const n = Saved.all().length;
    document.querySelectorAll("[data-saved-count]").forEach((el) => {
      el.textContent = n > 99 ? "99+" : String(n);
      el.hidden = n === 0;
    });
  }

  function setFavState(id, on) {
    document.querySelectorAll(`[data-fav="${CSS.escape(String(id))}"]`).forEach((btn) => {
      btn.setAttribute("aria-pressed", String(on));
      const title = btn.dataset.title || "";
      btn.setAttribute("aria-label", `${on ? "저장 해제" : "저장하기"}: ${title}`);
      btn.classList.remove("is-pop");
      void btn.offsetWidth;
      if (on) btn.classList.add("is-pop");
    });
  }

  /* ───────────── 카드 ───────────── */
  function placeholder(type, title) {
    const initial = esc(String(title || "").trim().charAt(0) || "온");
    return `<div class="media-ph" aria-hidden="true"><span class="media-ph-char">${initial}</span>${icon(type.icon, "media-ph-ico")}</div>`;
  }

  function imgTag(src, alt = "", extra = "") {
    return `<img src="${esc(https(src))}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" ${extra}>`;
  }

  /**
   * @param {object} it  API 목록 아이템
   * @param {object} opt { badge, badgeTone, meta, variant: 'row' }
   */
  function card(it, opt = {}) {
    const id = String(it.contentid);
    const type = window.Codes.type(it.contenttypeid);
    registry.set(id, snapshot(it));
    const saved = Saved.has(id);
    const href = `./detail.html?id=${encodeURIComponent(id)}${it.contenttypeid ? `&type=${encodeURIComponent(it.contenttypeid)}` : ""}`;
    const img = it.firstimage || it.firstimage2;
    const region = regionLabel(it.addr1);
    const cat = window.Codes.category(it.lclsSystm1, it.lclsSystm2);
    const badge = opt.badge ? `<span class="card-badge${opt.badgeTone ? ` is-${opt.badgeTone}` : ""}">${esc(opt.badge)}</span>` : "";
    const meta = opt.meta ?? (it.addr1 ? esc(it.addr1) : "");

    return `
      <article class="card${opt.variant ? ` card--${opt.variant}` : ""}" style="--tone:${type.tone}" data-reveal ${opt.attrs || ""}>
        <a class="card-link" href="${href}">
          <div class="card-media" data-ph="${esc(type.id)}" data-title="${esc(it.title)}">
            ${img ? imgTag(img, "") : placeholder(type, it.title)}
            ${badge}
          </div>
          <div class="card-body">
            <p class="card-eyebrow"><span class="type-dot" aria-hidden="true"></span>${esc(cat || type.short || type.name)}${region ? `<span class="sep" aria-hidden="true"></span>${esc(region)}` : ""}</p>
            <h3 class="card-title">${esc(it.title)}</h3>
            ${meta ? `<p class="card-meta">${meta}</p>` : ""}
          </div>
        </a>
        <button class="fav-btn" type="button" data-fav="${esc(id)}" data-title="${esc(it.title)}" aria-pressed="${saved}" aria-label="${saved ? "저장 해제" : "저장하기"}: ${esc(it.title)}">${icon("heart")}</button>
      </article>`;
  }

  function skeletonCards(n = 8, variant = "") {
    return Array.from({ length: n }, () => `
      <div class="card card--skeleton${variant ? ` card--${variant}` : ""}" aria-hidden="true">
        <div class="card-media sk"></div>
        <div class="card-body"><span class="sk sk-line w40"></span><span class="sk sk-line w80 lg"></span><span class="sk sk-line w60"></span></div>
      </div>`).join("");
  }

  /* ───────────── 상태 화면 ───────────── */
  function state(el, { icon: ic = "info", title, desc = "", action = "", tone = "" }) {
    el.innerHTML = `
      <div class="state${tone ? ` state--${tone}` : ""}" role="status">
        <span class="state-ico">${icon(ic)}</span>
        <p class="state-title">${esc(title)}</p>
        ${desc ? `<p class="state-desc">${desc}</p>` : ""}
        ${action}
      </div>`;
    return el.querySelector(".state");
  }

  function errorState(el, err, retry) {
    const code = err && err.code;
    if (code === "NO_KEY") {
      return state(el, {
        icon: "key", tone: "key",
        title: "인증키를 연결하면 실제 여행 정보가 채워져요",
        desc: `<code>js/config.js</code> 의 <code>SERVICE_KEY</code> 에 공공데이터포털 인증키를 넣어 주세요.`,
      });
    }
    const s = state(el, {
      icon: code === "NETWORK" || code === "TIMEOUT" ? "refresh" : "alert",
      tone: "error",
      title: (err && err.message) || "정보를 불러오지 못했어요.",
      desc: err && err.detail ? `<span class="state-detail">${esc(err.detail)}</span>` : "",
      action: retry ? `<button class="btn btn--ghost btn--sm" type="button" data-retry>${icon("refresh")}다시 시도</button>` : "",
    });
    if (retry) s.querySelector("[data-retry]").addEventListener("click", retry);
    if (err && !err.code) console.error(err);
    return s;
  }

  /* ───────────── 토스트 ───────────── */
  let toastTimer;
  function toast(message, { action } = {}) {
    let el = document.querySelector(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.innerHTML = `<span>${esc(message)}</span>${action ? `<a href="${esc(action.href)}">${esc(action.label)}</a>` : ""}`;
    requestAnimationFrame(() => el.classList.add("is-show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-show"), 2600);
  }

  /* ───────────── 등장 애니메이션 ───────────── */
  const revealObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            revealObserver.unobserve(e.target);
          }
        });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 })
    : null;

  function reveal(root = document) {
    const els = root.querySelectorAll("[data-reveal]:not(.is-in)");
    els.forEach((el, i) => {
      el.style.setProperty("--d", `${Math.min(i % 8, 7) * 55}ms`);
      if (revealObserver) revealObserver.observe(el);
      else el.classList.add("is-in");
    });
  }

  /* ───────────── 공통 초기화 ───────────── */
  function keyNotice() {
    // 인증키는 서버 환경변수로만 관리되므로 브라우저 안내를 표시하지 않습니다.
  }

  function initChrome() {
    hydrateIcons();
    syncSavedCount();
    keyNotice();

    const header = document.querySelector("[data-header]");
    if (header) {
      const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }

    reveal();
  }

  /* 전역 위임 리스너 — 스크립트 평가 즉시 등록 */
  function bindGlobal() {
    // 이미지 로드/실패 (캡처 단계 위임)
    document.addEventListener("load", (e) => {
      if (e.target.tagName === "IMG") e.target.classList.add("is-loaded");
    }, true);
    document.addEventListener("error", (e) => {
      const img = e.target;
      if (img.tagName !== "IMG" || img.dataset.failed) return;
      img.dataset.failed = "1";
      const host = img.closest("[data-ph]");
      if (host) {
        img.insertAdjacentHTML("afterend", placeholder(window.Codes.type(host.dataset.ph), host.dataset.title || ""));
        img.remove();
      } else {
        img.classList.add("is-broken");
      }
    }, true);

    // 저장 버튼 (위임)
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-fav]");
      if (!btn) return;
      e.preventDefault();
      const id = btn.dataset.fav;
      const snap = registry.get(id) || Saved.all().find((x) => x.contentid === id);
      if (!snap) return;
      const on = Saved.toggle(snap);
      setFavState(id, on);
      toast(on ? "저장함에 담았어요" : "저장함에서 뺐어요", on ? { action: { href: "./saved.html", label: "보러 가기" } } : {});
    });

    // 다른 탭에서 저장함이 바뀐 경우
    window.addEventListener("storage", (e) => { if (e.key === SAVED_KEY) syncSavedCount(); });
  }

  /* 가로 스크롤러 좌우 버튼 */
  function bindScroller(root) {
    const track = root.querySelector("[data-track]");
    const prev = root.querySelector("[data-prev]");
    const next = root.querySelector("[data-next]");
    if (!track) return;
    const update = () => {
      if (prev) prev.disabled = track.scrollLeft <= 4;
      if (next) next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    };
    const step = () => Math.max(track.clientWidth * 0.8, 280);
    prev && prev.addEventListener("click", () => track.scrollBy({ left: -step(), behavior: "smooth" }));
    next && next.addEventListener("click", () => track.scrollBy({ left: step(), behavior: "smooth" }));
    track.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
    return update;
  }

  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const fmtNum = (n) => Number(n || 0).toLocaleString("ko-KR");

  window.UI = {
    icon, hydrateIcons, esc, toText, extractUrl, https,
    ymd, parseYmd, fmtDate, fmtShort, WEEK, today, eventStatus, fmtDistance, regionLabel, fmtNum,
    Saved, snapshot, registry, setFavState, syncSavedCount,
    card, skeletonCards, placeholder, imgTag, state, errorState, toast, reveal, bindScroller,
    initChrome, qs, qsa,
  };

  bindGlobal();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initChrome);
  else initChrome();
})();
