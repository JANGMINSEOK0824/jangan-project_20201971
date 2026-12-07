/**
 * TourAPI 4.0 (KorService2) 서버 프록시 클라이언트
 * 인증키는 브라우저에 노출하지 않고 server/server.js 에서 환경변수로 사용합니다.
 */
(function () {
  "use strict";

  const CACHE_TTL = 30 * 60 * 1000;
  const CACHE_PREFIX = "ongil.api:";

  class ApiError extends Error {
    constructor(code, message, detail) {
      super(message);
      this.name = "ApiError";
      this.code = code;
      this.detail = detail || "";
    }
  }

  function readCache(key) {
    try {
      const hit = JSON.parse(sessionStorage.getItem(key));
      if (hit && Date.now() - hit.t < CACHE_TTL) return hit.v;
    } catch (_) {}
    return null;
  }

  function writeCache(key, value) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), v: value }));
    } catch (_) {
      Object.keys(sessionStorage)
        .filter((item) => item.startsWith(CACHE_PREFIX))
        .forEach((item) => sessionStorage.removeItem(item));
    }
  }

  async function request(operation, params = {}, options = {}) {
    const { cache = true, timeout = 12000 } = options;
    const query = new URLSearchParams(params);
    const cacheKey = `${CACHE_PREFIX}${operation}?${query}`;
    if (cache) {
      const hit = readCache(cacheKey);
      if (hit) return hit;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let response;
    try {
      response = await fetch(`/api/tour/${encodeURIComponent(operation)}?${query}`, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
    } catch (err) {
      if (err.name === "AbortError") throw new ApiError("TIMEOUT", "응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.");
      throw new ApiError("NETWORK", "네트워크에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.", err.message);
    } finally {
      clearTimeout(timer);
    }

    let data;
    try {
      data = await response.json();
    } catch (_) {
      throw new ApiError("SERVER", "관광정보 서버의 응답을 해석하지 못했어요.");
    }
    if (!response.ok) {
      throw new ApiError(data.code || "SERVER", data.message || "정보를 불러오지 못했어요.", data.detail || "");
    }
    if (cache) writeCache(cacheKey, data);
    return data;
  }

  const first = (result) => result.items[0] || null;

  window.TourAPI = {
    ApiError,
    hasKey: () => true,
    request,
    areaBased: (p = {}) => request("areaBasedList2", { numOfRows: 12, pageNo: 1, arrange: "Q", ...p }),
    location: (p = {}) => request("locationBasedList2", { numOfRows: 20, pageNo: 1, arrange: "E", radius: 3000, ...p }),
    keyword: (p = {}) => request("searchKeyword2", { numOfRows: 12, pageNo: 1, arrange: "Q", ...p }),
    festival: (p = {}) => request("searchFestival2", { numOfRows: 50, pageNo: 1, arrange: "A", ...p }),
    stay: (p = {}) => request("searchStay2", { numOfRows: 12, pageNo: 1, arrange: "Q", ...p }),
    common: (contentId) => request("detailCommon2", { contentId }).then(first),
    intro: (contentId, contentTypeId) => request("detailIntro2", { contentId, contentTypeId }).then(first),
    info: (contentId, contentTypeId) => request("detailInfo2", { contentId, contentTypeId, numOfRows: 50 }).then((r) => r.items),
    images: (contentId, imageYN = "Y") => request("detailImage2", { contentId, imageYN, numOfRows: 40 }).then((r) => r.items),
    pet: (contentId) => request("detailPetTour2", { contentId }).then(first),
    ldong: (lDongRegnCd) => request("ldongCode2", { lDongRegnCd, lDongListYn: "N", numOfRows: 100 }).then((r) => r.items),
    lcls: (p = {}) => request("lclsSystmCode2", { lclsSystmListYn: "N", numOfRows: 100, ...p }).then((r) => r.items),
  };
})();
