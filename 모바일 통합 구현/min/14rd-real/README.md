# 온길 (Ongil)

한국관광공사 TourAPI 4.0(KorService2)을 사용하는 반응형 여행 정보 웹사이트입니다.

## 실행

요구 사항: Node.js 18 이상

```powershell
Copy-Item .env.example .env
# .env 의 TOURAPI_SERVICE_KEY에 공공데이터포털 일반 인증키(Decoding)를 입력
npm start
```

브라우저에서 `http://localhost:3000` 을 엽니다.

## 인증키 설정

1. 공공데이터포털에서 **한국관광공사_국문 관광정보 서비스_GW**를 활용 신청합니다.
2. 마이페이지의 일반 인증키(Decoding)를 복사합니다.
3. 프로젝트 루트의 `.env`에 `TOURAPI_SERVICE_KEY`로 저장합니다.
4. 서버를 재시작합니다.

인증키는 서버 측 환경변수에만 보관되며 브라우저로 전달되지 않습니다. `.env`와 `js/config.js`는 `.gitignore`에 등록되어 있습니다.

## 주요 기능

- 지역 기반 여행지 조회
- 키워드 검색 및 관광 유형/지역 필터
- 행사 일정 조회
- 여행지 상세정보, 소개, 이용정보, 이미지
- 위치 기반 주변 여행지 조회
- 저장함(localStorage)
- 로딩, 빈 결과, 네트워크 및 API 오류 안내

## API 명세 기준

- 기준 매뉴얼: 한국관광공사 개방데이터 활용매뉴얼 v4.4
- 기본 엔드포인트: `https://apis.data.go.kr/B551011/KorService2`
- 개발계정 일일 호출 제한: 오퍼레이션별 1,000건
- 프론트엔드는 `/api/tour/:operation` 서버 프록시만 호출합니다.
