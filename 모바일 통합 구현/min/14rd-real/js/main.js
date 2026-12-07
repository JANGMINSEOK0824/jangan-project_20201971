(function () {
  "use strict";

  const page = document.body.dataset.page;
  const params = new URLSearchParams(location.search);

  async function initHome() {
    const grid = UI.qs("[data-pick-grid]");
    const visual = UI.qs("[data-home-visual]");
    const form = UI.qs("[data-home-search]");
    form?.addEventListener("submit", (event) => {
      event.preventDefault();
      const keyword = form.elements.keyword.value.trim();
      location.href = `./explore.html${keyword ? `?keyword=${encodeURIComponent(keyword)}` : ""}`;
    });

    try {
      const result = await TourAPI.areaBased({ numOfRows: 6, pageNo: 1, arrange: "P" });
      if (!result.items.length) {
        UI.state(grid, { icon: "compass", title: "표시할 여행지가 없어요.", desc: "잠시 후 다시 시도해 주세요." });
        return;
      }
      grid.innerHTML = result.items.slice(0, 6).map((item) => UI.card(item)).join("");
      UI.reveal(grid);
      if (visual) {
        const items = result.items.filter((item) => item.firstimage).slice(0, 3);
        visual.innerHTML = items.length
          ? items.map((item, index) => `
              <a class="postcard postcard--${index + 1}" href="./detail.html?id=${encodeURIComponent(item.contentid)}&type=${encodeURIComponent(item.contenttypeid || "")}">
                <div class="postcard-photo">${UI.imgTag(item.firstimage, item.title)}</div>
                <div class="postcard-cap"><b>${UI.esc(item.title)}</b><small>${UI.esc(UI.regionLabel(item.addr1))}</small></div>
              </a>`).join("")
          : "";
      }
    } catch (error) {
      UI.errorState(grid, error, () => initHome());
    }
  }

  function initExplore() {
    const regionSelect = UI.qs("#region");
    const typeSelect = UI.qs("#type");
    Codes.REGIONS.forEach((region) => regionSelect.insertAdjacentHTML("beforeend", `<option value="${region.code}">${UI.esc(region.full)}</option>`));
    Codes.TYPES.forEach((type) => typeSelect.insertAdjacentHTML("beforeend", `<option value="${type.id}">${UI.esc(type.name)}</option>`));

    const keywordInput = UI.qs("#keyword");
    const results = UI.qs("[data-results]");
    const summary = UI.qs("[data-result-summary]");
    const more = UI.qs("[data-more]");
    let pageNo = 1;
    let total = 0;

    keywordInput.value = params.get("keyword") || "";
    regionSelect.value = params.get("region") || "";
    typeSelect.value = params.get("type") || "";

    async function load(reset = true) {
      if (reset) {
        pageNo = 1;
        results.innerHTML = UI.skeletonCards(8);
      }
      const keyword = keywordInput.value.trim();
      const region = regionSelect.value;
      const type = typeSelect.value;
      const common = {
        numOfRows: 12,
        pageNo,
        arrange: "Q",
        ...(region ? { lDongRegnCd: region } : {}),
      };
      try {
        const result = type === "15"
          ? await TourAPI.festival({ ...common, eventStartDate: UI.ymd(new Date()), eventEndDate: "20261231", ...(keyword ? { keyword } : {}) })
          : keyword
            ? await TourAPI.keyword({ ...common, ...(type ? { contentTypeId: type } : {}), keyword })
            : await TourAPI.areaBased({ ...common, ...(type ? { contentTypeId: type } : {}) });
        total = result.totalCount;
        if (reset) results.innerHTML = "";
        if (!result.items.length) {
          if (reset) UI.state(results, { icon: "search", title: "검색 결과가 없어요.", desc: "지역, 유형 또는 키워드를 변경해 다시 검색해 주세요." });
          more.hidden = true;
          summary.textContent = "0개의 여행지";
          return;
        }
        results.insertAdjacentHTML("beforeend", result.items.map((item) => UI.card(item)).join(""));
        UI.reveal(results);
        summary.textContent = `${UI.fmtNum(total)}개 중 ${UI.fmtNum(results.querySelectorAll(".card:not(.card--skeleton)").length)}개 표시`;
        more.hidden = results.querySelectorAll(".card:not(.card--skeleton)").length >= total;
      } catch (error) {
        UI.errorState(results, error, () => load(true));
        more.hidden = true;
      }
    }

    UI.qs("[data-search]").addEventListener("click", () => load(true));
    keywordInput.addEventListener("keydown", (event) => { if (event.key === "Enter") load(true); });
    more.addEventListener("click", () => { pageNo += 1; load(false); });
    load(true);
  }

  async function initDetail() {
    const host = UI.qs("[data-detail]");
    const id = params.get("id");
    if (!id) {
      UI.errorState(host, { code: "PARAM", message: "선택한 여행지 정보가 없어요." });
      return;
    }
    host.innerHTML = '<div class="detail-skeleton"><div class="sk sk-title"></div><div class="sk sk-gallery"></div></div>';
    try {
      const typeId = params.get("type") || "";
      const [common, intro, images, pet] = await Promise.all([
        TourAPI.common(id),
        typeId ? TourAPI.intro(id, typeId) : Promise.resolve(null),
        TourAPI.images(id),
        TourAPI.pet(id),
      ]);
      if (!common) {
        UI.state(host, { icon: "info", title: "여행지 정보를 찾을 수 없어요." });
        return;
      }
      document.title = `${common.title} — 온길`;
      const gallery = images.length ? images.slice(0, 4) : [{ originimgurl: common.firstimage, imgname: common.title }];
      const introRows = typeId && Codes.INTRO[typeId]
        ? Codes.INTRO[typeId].filter(([field]) => intro && intro[field]).map(([field, label, icon]) => ({ label, icon, value: intro[field] })).slice(0, 12)
        : [];
      host.innerHTML = `
        <div class="detail-head"><div><div class="detail-kicker"><span class="tag tag--accent">${UI.esc(Codes.type(common.contenttypeid || typeId).name)}</span></div><h1 class="detail-title">${UI.esc(common.title)}</h1><p class="detail-sub"><i data-icon="pin"></i>${UI.esc(common.addr1 || "")}</p></div><div class="detail-actions"><button class="btn" type="button" data-fav="${UI.esc(id)}" data-title="${UI.esc(common.title)}"><i data-icon="heart"></i><span>저장</span></button></div></div>
        <div class="detail-gallery">${gallery.map((image, index) => `<figure class="${index === 0 ? "detail-gallery-main" : ""}">${UI.imgTag(image.originimgurl || image.smallimageurl || common.firstimage, common.title)}</figure>`).join("")}</div>
        <div class="detail-layout"><article class="detail-main"><section><h2 class="block-title">소개</h2><p class="detail-overview">${UI.esc(UI.toText(common.overview || "자세한 소개 정보가 제공되지 않았어요."))}</p></section>
        ${introRows.length ? `<section><h2 class="block-title">이용 정보</h2><div class="info-grid">${introRows.map((row) => `<div class="info-item"><i data-icon="${row.icon}"></i><div><b>${UI.esc(row.label)}</b><p>${UI.esc(UI.toText(row.value))}</p></div></div>`).join("")}</div></section>` : ""}
        ${pet ? `<section><h2 class="block-title">반려동물 동반</h2><p>${UI.esc(UI.toText(pet.relaAcdntMtr || pet.etcAccom || "반려동물 동반 정보가 제공되지 않았어요."))}</p></section>` : ""}</article>
        <aside class="aside-sticky"><div class="info-card"><h3>기관 및 문의</h3>${common.tel ? `<p><i data-icon="phone"></i>${UI.esc(common.tel)}</p>` : ""}${common.homepage ? `<a class="btn btn--ghost" href="${UI.esc(UI.extractUrl(common.homepage))}" target="_blank" rel="noopener">홈페이지 방문</a>` : ""}${common.mapx && common.mapy ? `<a class="btn btn--ghost" href="https://map.naver.com/p/search/${encodeURIComponent(common.title)}" target="_blank" rel="noopener">지도에서 보기</a>` : ""}</div></aside></div>`;
      UI.hydrateIcons(host);
      UI.setFavState(id, UI.Saved.has(id));
      UI.reveal(host);
    } catch (error) {
      UI.errorState(host, error, () => initDetail());
    }
  }

  function initNearby() {
    const button = UI.qs("[data-locate]");
    const radius = UI.qs("[data-radius]");
    const list = UI.qs("[data-nearby-list]");
    const summary = UI.qs("[data-nearby-summary]");
    button.addEventListener("click", () => {
      if (!navigator.geolocation) {
        summary.textContent = "이 브라우저에서는 위치 서비스를 사용할 수 없어요.";
        return;
      }
      summary.textContent = "현재 위치를 확인하는 중...";
      navigator.geolocation.getCurrentPosition(async (position) => {
        list.innerHTML = UI.skeletonCards(5, "row");
        try {
          const result = await TourAPI.location({
            mapX: position.coords.longitude,
            mapY: position.coords.latitude,
            radius: radius.value,
            numOfRows: 20,
          });
          if (!result.items.length) {
            UI.state(list, { icon: "locate", title: "주변에 표시할 여행지가 없어요.", desc: "검색 반경을 넓혀 다시 시도해 주세요." });
            summary.textContent = "현재 위치 주변";
            return;
          }
          list.innerHTML = result.items.map((item) => UI.card(item, { variant: "row", badge: UI.fmtDistance(item.dist), badgeTone: "dist" })).join("");
          summary.innerHTML = `현재 위치에서 반경 <b>${UI.fmtDistance(Number(radius.value))}</b> 이내 장소 <b>${UI.fmtNum(result.totalCount)}</b>개`;
          UI.reveal(list);
        } catch (error) {
          UI.errorState(list, error, () => button.click());
        }
      }, (error) => {
        summary.textContent = error.code === 1 ? "위치 권한이 차단되어 있어요. 브라우저 설정에서 허용해 주세요." : "현재 위치를 확인하지 못했어요.";
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 });
    });
  }

  function initSaved() {
    const grid = UI.qs("[data-saved-grid]");
    const summary = UI.qs("[data-saved-summary]");
    const clear = UI.qs("[data-clear-saved]");
    function render() {
      const saved = UI.Saved.all();
      summary.textContent = `${UI.fmtNum(saved.length)}개의 여행지를 저장했어요`;
      clear.hidden = saved.length === 0;
      if (!saved.length) {
        UI.state(grid, { icon: "heart", title: "아직 저장한 여행지가 없어요.", desc: "마음에 드는 여행지를 담아두세요.", action: '<a class="btn btn--ghost btn--sm" href="./explore.html">여행지 둘러보기</a>' });
        return;
      }
      grid.innerHTML = saved.map((item) => UI.card(item)).join("");
      UI.reveal(grid);
    }
    clear.addEventListener("click", () => {
      if (confirm("저장한 여행지를 모두 지울까요?")) UI.Saved.clear();
    });
    document.addEventListener("saved:change", render);
    render();
  }

  if (page === "home") initHome();
  if (page === "explore") initExplore();
  if (page === "detail") initDetail();
  if (page === "nearby") initNearby();
  if (page === "saved") initSaved();
})();
