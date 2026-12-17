# 장민석 포트폴리오

**사이트:** https://20201971-homepage.vercel.app

HTML, CSS, JavaScript로 만들고 Vercel에 배포했습니다.

## 폴더 안내

| 위치 | 내용 |
|---|---|
| `index.html` | 소개 (첫 화면) |
| `info.html`, `project.html`, `career.html`, `ideas.html`, `guestbook.html` | 인적사항, 프로젝트, 커리어, 아이디어, 방명록 |
| `mportfolio.css`, `js/`, `images/` | 공통 디자인, 스크립트, 이미지 |
| `api/` | 인증키를 숨기고 외부 API를 호출하는 서버 기능 |
| `supabase/` | 방명록 DB 테이블과 보안 정책 |
| `11rd/` | 오늘 날씨 한눈에 |
| `11rd-1/` | CINEMA ON (영화) |
| `2026-11-23 bus/gg-bus/` | 경기버스 도착알림 |
| `14rd-real/` | 온길 (관광정보) |
| `practice/` | 수업 실습 (계산기, 로또, 구구단, 벽돌깨기) |
| `voxel-world/` | Voxel World, 3D 복셀 게임 (기말과제) |

## 배포

`.vercelignore`에 적힌 파일만 사이트에 올라갑니다. 새 파일을 공개하려면 여기에 추가해야 합니다.

```
npx vercel deploy --prod
```
