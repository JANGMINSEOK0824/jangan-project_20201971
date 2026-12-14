# 경기버스 도착알림

경기도 버스 도착정보를 조회하는 바닐라 HTML/CSS/JS 웹사이트입니다. 빌드 과정 없이 실행됩니다.

## 실행 방법

1. 공공데이터포털에서 경기도 버스 API(정류소, 도착, 노선, 위치) 활용을 신청합니다.
2. `js/config.example.js`를 복사해 `js/config.js`를 만듭니다.
3. `SERVICE_KEY`에 **Decoding 키**를 넣습니다. 인코딩은 코드가 한 번만 처리합니다.
4. `index.html`을 더블클릭해 브라우저로 엽니다. 서버는 필요 없습니다. (Live Server로 열어도 됩니다.)

```js
window.GGBUS_CONFIG = {
  SERVICE_KEY: "여기에_공공데이터포털_Decoding_키",
  REFRESH_INTERVAL: 30000,
};
```

## 알아둘 점

- `js/config.js`와 `.env`는 `.gitignore`에 포함되어 있어 커밋되지 않습니다.
- 브라우저에서 API를 직접 호출하므로, 사이트를 인터넷에 배포하면 방문자가 키를 볼 수 있습니다. 배포할 때는 서버 프록시를 두고 `js/api.js`의 `BASE_URL`을 바꾸세요.
- 개발 계정의 호출 제한을 아끼기 위해 검색 300ms 디바운스, 같은 요청 20초 캐시를 쓰고, 탭이 보이지 않으면 자동 새로고침을 멈춥니다.
- API 주소는 모두 `js/api.js` 맨 위의 `ENDPOINTS`에 있습니다.

## 화면 주소

| 주소 | 화면 |
|---|---|
| `#/` | 홈 |
| `#/station/{stationId}` | 정류소 도착정보 |
| `#/route/{routeId}` | 노선 상세 |
