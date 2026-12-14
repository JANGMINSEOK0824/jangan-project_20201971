"use strict";
// 서버 기능이 함께 쓰는 도구. 이름이 _로 시작해서 주소로는 열리지 않는다.

const TIMEOUT_MS = 12000;

function sendJson(res, status, body, cacheSeconds = 0) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  // 정상 응답만 Vercel에 잠시 저장해서 공공 API 호출 횟수를 아낀다.
  res.setHeader("Cache-Control", cacheSeconds > 0 ? `public, max-age=0, s-maxage=${cacheSeconds}` : "no-store");
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

// 허용한 이름의 값만 골라낸다.
function pickParams(query, allowed) {
  const params = new URLSearchParams();
  for (const name of allowed) {
    const value = query[name];
    if (typeof value === "string" && value.length <= 100) params.set(name, value);
  }
  return params;
}

function readKey(name) {
  return String(process.env[name] || "").trim();
}

// 외부 API를 호출한다. 오류가 나도 인증키가 든 주소는 밖으로 내보내지 않는다.
async function fetchUpstream(url, key) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = (await response.text()).split(key).join("***").split(encodeURIComponent(key)).join("***");
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // JSON이 아니면 data는 null
  }
  return { status: response.status, ok: response.ok, text, data };
}

module.exports = { sendJson, pickParams, readKey, fetchUpstream };
