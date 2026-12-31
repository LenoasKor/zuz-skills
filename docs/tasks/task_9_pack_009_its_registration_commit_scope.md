# Task 9 · Pack · 009 — 공통 스킬과 설치 안내에 ITS 신규 발급 커밋의 자동 승인 범위 명시

상태: in_progress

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
  "nextAction": "공통 정책과 스킬을 검증하고 새 Pack을 만들어 공개 절차를 진행합니다."
}
```

## 사용자 요청

2026-12-31

> 넹 그럼 zuz-skills 원본이랑 데칼 프로젝트 설치 규칙 둘 다 수정해주세요. ITS 발급에 필요한 커밋은 별도 승인 안 받도록 해주세요.

> 스킬 쪽 저장소 수정 및 푸시까지 승인합니다. 배포까지 완료해주세요

## 범위

- 공통 스킬 정본, 안내, 호환성, 설치 검증과 GitHub Release 및 Store 공개 절차.
- Remote parity: required
- Remote disposition: required
- Desktop과 Remote가 같은 설치 안내와 발급 정책을 사용합니다. 별도 원격 화면 변경은 없습니다.

## App.tsx 영향 계획

- 변경 없음

## 완료 기준

- [ ] 신규 발급에 필요한 로컬 커밋의 범위와 기존 권한 경계를 구분합니다.
- [ ] 등록 도구와 설치 안내 검증을 통과합니다.
- [ ] 공개한 버전과 검수 상태를 확인합니다.

## 작업 로그

- 2026-12-31 기준 기존 작업과 후속 공개 단위가 달라 새 기록으로 분리했습니다.
