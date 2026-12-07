"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const ENV_FILE = path.resolve(__dirname, "..", ".env");
if (fs.existsSync(ENV_FILE)) {
  fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/).forEach((line) => {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  });
}
const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || 3000);
const BASE = "https://apis.data.go.kr/B551011/KorService2";
const ALLOWED_OPERATIONS = new Set([
  "areaBasedList2", "locationBasedList2", "searchKeyword2", "searchFestival2",
  "searchStay2", "detailCommon2", "detailIntro2", "detailInfo2", "detailImage2",
  "detailPetTour2", "ldongCode2", "lclsSystmCode2"
]);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon"
};

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(body));
}

async function proxyTour(req, res, pathname) {
  const operation = decodeURIComponent(pathname.split("/").pop());
  if (!ALLOWED_OPERATIONS.has(operation)) {
    return sendJson(res, 404, { code: "PARAM", message: "지원하지 않는 관광정보 조회 기능이에요." });
  }
  const key = String(process.env.TOURAPI_SERVICE_KEY || "").trim();
  if (!key) {
    return sendJson(res, 503, {
      code: "NO_KEY",
      message: "서버에 관광정보 인증키가 설정되지 않았어요.",
      detail: "TOURAPI_SERVICE_KEY 환경변수를 설정하고 서버를 다시 시작해 주세요."
    });
  }

  const url = new URL(`${BASE}/${operation}`);
  const incoming = new URL(req.url, "http://localhost").searchParams;
  incoming.forEach((value, name) => url.searchParams.set(name, value));
  url.searchParams.set("serviceKey", key);
  url.searchParams.set("MobileOS", "ETC");
  url.searchParams.set("MobileApp", process.env.MOBILE_APP_NAME || "Ongil");
  url.searchParams.set("_type", "json");

  let upstream;
  try {
    upstream = await fetch(url, { signal: AbortSignal.timeout(15000) });
  } catch (error) {
    return sendJson(res, 502, {
      code: "NETWORK",
      message: "관광정보 서버에 연결할 수 없어요.",
      detail: error.name === "TimeoutError" ? "요청 시간이 초과됐어요." : error.message
    });
  }

  const text = await upstream.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (_) {
    return sendJson(res, 502, { code: "SERVER", message: "관광정보 서버 응답 형식이 올바르지 않아요." });
  }

  if (data.OpenAPI_ServiceResponse) {
    const header = data.OpenAPI_ServiceResponse.cmmMsgHeader || {};
    const reason = String(header.returnReasonCode || "");
    if (reason === "22") return sendJson(res, 429, { code: "LIMIT", message: "오늘의 호출 횟수를 모두 사용했어요.", detail: header.errMsg || "" });
    if (["20", "30", "31", "32"].includes(reason)) return sendJson(res, 401, { code: "KEY_INVALID", message: "인증키를 확인해 주세요.", detail: header.errMsg || "" });
  }

  const response = data.response || {};
  const header = response.header || {};
  const code = String(header.resultCode || "");
  if (code === "03") {
    return sendJson(res, 200, { items: [], totalCount: 0, pageNo: 1, numOfRows: 0 });
  }
  if (code && code !== "0000") {
    const status = code === "10" || code === "11" ? 400 : 502;
    return sendJson(res, status, {
      code: status === 400 ? "PARAM" : "SERVER",
      message: status === 400 ? "요청 조건이 올바르지 않아요." : "관광정보 서버에서 오류가 발생했어요.",
      detail: `${code} ${header.resultMsg || ""}`
    });
  }
  const body = response.body || {};
  let items = body.items && body.items.item;
  if (!items) items = [];
  else if (!Array.isArray(items)) items = [items];
  sendJson(res, 200, {
    items,
    totalCount: Number(body.totalCount) || 0,
    pageNo: Number(body.pageNo) || 1,
    numOfRows: Number(body.numOfRows) || items.length
  });
}

function staticFile(req, res) {
  const url = new URL(req.url, "http://localhost");
  let relative = decodeURIComponent(url.pathname);
  if (relative === "/") relative = "/html/index.html";
  if (!relative.startsWith("/html/") && !["/css", "/js"].some((prefix) => relative.startsWith(prefix))) {
    relative = `/html${relative}`;
  }
  if (!relative.endsWith(".html") && !path.extname(relative)) relative += ".html";

  const file = path.resolve(ROOT, "." + relative);
  if (!file.startsWith(ROOT + path.sep)) return sendJson(res, 403, { message: "접근할 수 없는 경로예요." });
  fs.readFile(file, (error, content) => {
    if (error) {
      fs.readFile(path.join(ROOT, "html", "index.html"), (fallbackError, fallback) => {
        if (fallbackError) return sendJson(res, 404, { message: "페이지를 찾을 수 없어요." });
        res.writeHead(404, { "Content-Type": MIME[".html"] });
        res.end(fallback);
      });
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": path.extname(file) === ".html" ? "no-cache" : "public, max-age=3600" });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  if (pathname.startsWith("/api/tour/")) proxyTour(req, res, pathname);
  else if (req.method === "GET" || req.method === "HEAD") staticFile(req, res);
  else sendJson(res, 405, { message: "지원하지 않는 요청 방식이에요." });
});

server.listen(PORT, () => {
  console.log(`Ongil is running at http://localhost:${PORT}`);
  if (!process.env.TOURAPI_SERVICE_KEY) console.warn("Warning: TOURAPI_SERVICE_KEY is not set.");
});
