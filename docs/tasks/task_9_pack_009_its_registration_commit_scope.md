# Task 9 · Pack · 009 — 공통 스킬과 설치 안내에 ITS 신규 발급 커밋의 자동 승인 범위 명시

상태: development_complete

Task Category: pack

Category Index: 009

Index Priority: P1 active

Index Areas: Decal Pack, zuz ITS

Index Summary: 공통 스킬과 설치 안내에서 요청 범위의 ITS 신규 발급에 필요한 로컬 커밋만 함께 허용합니다.

Version Impact: none

Version Applied: pending

Remote Version Impact: none

Remote Version Applied: not-required

Registration Intent: its-registration-commit-policy-20261231-pack:registration-policy

## Context Budget

- 필수 문서와 변경 대상은 docs/decal-pack-release-guide.md, packs/decal-pack/pack.source.json 및 src 안의 정책·스킬과 tests입니다.
- 기존 등록기 검증과 다른 저장소·일반 커밋·푸시 권한은 유지합니다.

## 사용자 요약

```zuz-its-context
{
  "schemaVersion": 1,
  "reason": "외부 AI가 필요한 티켓을 만들면서 등록 파일의 커밋을 따로 물어 작업이 멈춥니다.",
  "goal": "공통 스킬과 설치 안내에서 요청 범위의 ITS 신규 발급에 필요한 로컬 커밋만 함께 허용합니다.",
  "completion": "등록에 필요한 커밋은 다시 묻지 않습니다. 일반 코드 커밋과 푸시 등은 별도 기준을 따릅니다. 설치와 갱신에 같은 안내를 제공합니다.",
  "nextAction": "기존 설치 프로젝트는 각 프로젝트의 업데이트 절차에 따라 새 버전을 적용합니다."
}
```

## 사용자 요청

2026-12-31

> 넹 그럼 zuz-skills 원본이랑 데칼 프로젝트 설치 규칙 둘 다 수정해주세요. ITS 발급에 필요한 커밋은 별도 승인 안 받도록 해주세요.

> 스킬 쪽 저장소 수정 및 푸시까지 승인합니다. 배포까지 완료해주세요

> 넹 로그인했습니다. 스킬 스토어 배포까지 이어서 진행해주세요.

## 범위

- 공통 스킬 정본, 안내, 호환성, 설치 검증과 GitHub Release 및 Store 공개 절차.
- Remote parity: required
- Remote disposition: required
- Desktop과 Remote가 같은 설치 안내와 발급 정책을 사용합니다. 별도 원격 화면 변경은 없습니다.

## App.tsx 영향 계획

- 변경 없음

## 완료 기준

- [x] 신규 발급에 필요한 로컬 커밋의 범위와 기존 권한 경계를 구분합니다.
- [x] 등록 도구와 설치 안내 검증을 통과합니다.
- [x] 공개한 버전과 검수 상태를 확인합니다.

## 작업 로그

- 2026-12-31 기준 기존 작업과 후속 공개 단위가 달라 새 기록으로 분리했습니다.

- 2026-12-31 공통 스킬 다섯 개와 안내·입력 검증 규칙을 변경했습니다. 자동 진행 범위는 요청에 필요한 신규 등록의 공식 발급 커밋 한 건입니다. 일반 코드 커밋, 다른 저장소 접근과 배포 승인은 별개입니다.
- 원본 검증과 전체 테스트에서 353건 통과, Windows 전용 4건 건너뜀, 실패 0건. 같은 커밋의 두 빌드와 GitHub에서 받은 두 파일의 SHA-256이 일치했습니다. 격리된 프로젝트에서 3.14.6·3.15.0·3.15.1을 갱신한 후 Codex·Claude·Gemini·ACP에서 새 안내와 재검사 결과 current를 확인했습니다.

## Store 공개 영수증 · 2026-12-31

- [Decal Pack 3.15.2](https://github.com/LenoasKor/zuz-skills/releases/tag/decal-pack-v3.15.2) 원본 커밋은 `37d016ddfac0a7ec07411dd6424f279431d66a7c`입니다. 스킬 31개와 파일 378개를 포함합니다.
- manifest 식별 지문은 `0313a23015e2c009be71fc9502e9b8dc6025c07681ec4600bc1311f0a33ac18b`, manifest 파일 SHA-256은 `53bf42ef6ff6ae668e2769c156bf725d913c8eceaae1dabb7428aad7696f3b84`, 패키지 SHA-256은 `9dc386aacaa510916a3067939ec998cd1410e7991ecd2732bad567dbfdc25b65`입니다.
- 공식 후보 `candidate-6ca04ce6-5aee-42e4-974c-fea64e3d0346`의 세션 AI 검수 `ai-review-95e2df61-f04b-4c27-b910-a2919802bb16`가 통과했습니다. 29개 묶음 원문 382건을 재조립했습니다. 고유 경로 378개의 지문과 계약 파일·의존성 지문 444건이 일치했고 네트워크 차단 환경에서 스크립트 137개의 구문 검사가 통과했습니다.
- 사용자 요청에 따라 스토어에서 공개 승인 단계를 진행했습니다. [공개 릴리스 decal-project-pack-r35](https://skills.zuz.dev/api/v1/releases/decal-project-pack-r35/manifest)는 2026-12-31 12:23:36 UTC에 게시됐습니다. 공개 카드의 버전·커밋·Apache-2.0 표시, manifest 전체 경로·크기·실행 속성·지문과 미리보기 문서 10개의 내용 지문을 확인했습니다.
- 데칼 설치 규칙 반영과 검증은 Task 993에서 기록했습니다. 다른 소비 프로젝트 설치본은 변경하지 않았습니다.
