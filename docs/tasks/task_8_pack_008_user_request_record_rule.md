# Task 8 · Pack · 008 — Pack 008 — 기록에 사용자 요청 원문과 작업 중 바뀐 요청을 남기는 규칙

상태: development_complete

Task Category: pack

Category Index: 008

Index Priority: P0 active

Index Areas: Decal Pack, ITS policy, ITS skills

Index Summary: Pack 설치 프로젝트의 AI가 기록을 시작한 사용자 요청 원문과 작업 중 더하거나 바꾼 요청을 같은 기록에 남기게 합니다.

Version Impact: none

Version Applied: pending

Remote Version Impact: none

Remote Version Applied: not-required

Registration Intent: zuz-pack-user-request-record-20261211:user_request_record

## Context Budget

- 필수: CLAUDE.md, docs/decal-pack-release-guide.md, packs/decal-pack/pack.source.json, packs/decal-pack/src/contracts/its-tracking-policy.md, packs/decal-pack/src/contracts/its-entry-guidance.md.
- 조건부: packs/decal-pack/src/skills/agents/decal-task·decal-work·decal-bug·decal-incident/SKILL.md, packs/decal-pack/src/project-skill-pack-policy.json, tests/decal-pack-source.test.mjs, tests/conditional-guidance.test.mjs.
- 제외: 발행된 versioned 계약 bytes, its-guides 상세 본문, 이 저장소의 설치 사본(skills/, .claude/, .agents/, contracts/), 다른 프로젝트 설치.

## 사용자 요약

```zuz-its-context
{
  "schemaVersion": 1,
  "reason": "기록의 네 항목은 요청을 풀어 쓴 것이라 사용자가 실제로 한 말과 작업 중 바뀐 요청이 남지 않습니다. 데칼에는 이 규칙이 생겼지만 Pack을 설치한 다른 프로젝트에는 아직 없습니다.",
  "goal": "Pack을 설치한 모든 프로젝트의 AI가 기록 본문에 사용자 요청 원문과 작업 중 바뀐 요청을 날짜와 함께 남깁니다.",
  "completion": "- 등록 판단 정본에 사용자 요청 원문 규칙을 짧게 추가합니다.\n- 짧은 입구와 Task·Work·Bug·Incident 스킬이 그 규칙을 가리킵니다.\n- source 검증·전체 테스트를 통과하고 새 Pack tag와 GitHub Release를 만듭니다.",
  "nextAction": "worktree에서 정책·입구·스킬을 고치고 검증한 뒤 main 병합, tag, GitHub Release를 만듭니다."
}
```

## 사용자 요청

- 2026-12-11 (데칼 세션이 전달한 사용자 원문)

> 데칼 ITS도 데칼팩 배포 해야합니다

데칼에서 먼저 정한 규칙(데칼 main 9882655e5의 `docs/its-writing-guide.md` `사용자 요청 원문과 변경` 절)을 Pack에 넣어 배포해 달라는 요청이다.

## 범위와 승인

2026-12-11 사용자가 이 저장소의 등록, worktree 구현, 테스트, 커밋, main 병합, 새 `decal-pack-vX.Y.Z` tag, main·tag push, 이전과 같은 dist asset의 GitHub Release 생성을 승인했다. Store 공개(skills.zuz.dev)와 데칼 동기화, 다른 저장소 변경, branch·tag 삭제는 포함하지 않는다.

규칙 내용: 기록을 시작한 분명한 사용자 요청은 본문 `## 사용자 요청`에 날짜와 함께 원문 인용으로 남기고 캡처·첨부에 대한 AI 설명과 구분한다. 여러 기록으로 나뉜 요청은 묶는 기록 하나에 원문 전체와 항목별 담당 표를 두고 나머지는 그 기록을 가리킨다. 작업 중 더하거나 바꾼 요청·결정은 같은 절에 날짜와 원문을 덧붙이고 앞선 원문은 지우지 않으며, 범위·완료 기준·다음 행동이 바뀌면 요약과 범위를 같은 변경에서 고친다. 독립 목표는 등록 판단에 따라 새 기록으로 나눈다. 진행 지시는 적지 않고 비밀값·개인정보·다른 사람 정보는 `[생략: 이유]`로 뺀다. 원문이 빠진 기록은 대화에 원문이 남아 있을 때만 보강하고 추정해 만들지 않는다.

## 완료 기준

- [x] `its-tracking-policy.md`에 사용자 요청 원문 규칙 bullet 추가.
- [x] `its-entry-guidance.md`가 길이 제한 안에서 기록 작성 시에도 정책을 읽도록 안내.
- [x] Task·Work·Bug·Incident 스킬의 등록 내용 안내에 짧은 지시 추가, 스킬·모듈·Pack version과 minimumCompatible 갱신.
- [x] `npm run verify:source`, `npm test`, `git diff --check` 통과.
- [x] main 병합, tag, push, GitHub Release asset 업로드와 해시 대조.

## Remote parity

not-applicable: UI 없는 Pack 원본이며 모든 공급자에 같은 bytes를 설치한다.

## App.tsx 영향 계획

해당 없음.

## 구현 기록 · 2026-12-11

- Pack 3.15.0 / zuz-its module 1.12.0: `its-tracking-policy.md`에 `사용자 요청 원문` bullet을 추가했다(최초 요청 원문 인용, 여러 기록 묶음, 작업 중 요청·결정 덧붙임과 요약·범위 동시 갱신, 진행 지시 제외와 `[생략: 이유]`, 추정 금지 보강).
- `its-entry-guidance.md`(프로젝트 AGENTS·CLAUDE 관리 구획으로 설치되는 짧은 입구)에 한 문장과 읽기 조건을 더했다. 649자로 700자 제한 안이다.
- decal-task 1.22.0, decal-work 1.17.0, decal-bug 1.17.0, decal-incident 1.9.0: 등록 내용 안내 끝에 같은 짧은 지시를 넣고 minimumCompatible을 함께 올렸다. its-guides 상세 본문과 versioned 계약 bytes는 바꾸지 않았다.
- 정책·입구·네 스킬에 규칙이 남아 있는지 `tests/conditional-guidance.test.mjs`에 검사를 추가했다.
- 검증: `npm run verify:source` 통과(31 skills, 4 modules), `npm test` 356개 중 352 통과·4 조건부 skip·0 실패, `git diff --check` 통과.

## Pack 빌드·발행 영수증 · 2026-12-11

Source commit `d9304466c655ad4229514026958d62044c5539c2`(main 병합 commit, tree는 2e15b2d와 같음), Pack 3.15.0, 31 skills / 378 files. 같은 소스로 두 번 빌드해 해시가 같았다: manifest identity `2821ddd086fdc835543ce2b86db94ba935da644d531baaf3022afb71e9d30d77`, manifest file `eb22b858e8c45bff214442a61fff949951b4d7696c6a673575e1ee382c1aea00`, package `2c54994433cbde24ccbe2f1b95a69c97c493c3749c0f89174217ca295fbca6bc`.

annotated tag `decal-pack-v3.15.0` → `d930446`, main과 tag push. GitHub Release `Decal Pack 3.15.0`에 manifest·`.zuz-pack.json`을 올리고 내려받은 두 파일의 SHA-256이 위 값과 같음을 확인했다. Store 공개(skills.zuz.dev), 데칼 내장 동기화, 다른 소비 프로젝트 갱신은 이 작업에서 하지 않았다. 상태 전이(in_progress·development_complete)는 별도 승인 뒤 진행한다.


## Store 공개·데칼 동기화 영수증 · 2026-12-11

Store(skills.zuz.dev) 후보 `candidate-ebdf24cb-4cd8-411c-b2dc-69e6d301fd34`를 tag로 준비하고 세션 AI 검수(`ai-review-2eff64c7-f66e-4d16-a1a3-820ee4987ec0`, Claude 세션 2583df82, 판정 passed)를 등록했다. 28개 묶음 382개 항목을 재조립해 파일별 SHA-256이 증거와 모두 일치했고, 378개 고유 경로 통합 해시가 GitHub Release 패키지와 같았다. 직전 공개판 3.14.6 대비 바뀐 7개 파일은 전문을 읽었고, 나머지 371개는 바이트 동일을 해시로 확인했다. 사용자가 최종 공개 승인을 눌러 release `decal-project-pack-r34`(packVersion 3.15.0, source `d9304466`)가 공개됐다.

데칼(Tool_AgentStudio) main에 3.15.0 스냅샷을 동기화했다(`e9313f5ac`, 병합 `6fe42ce1b`, push 전). 다른 소비 프로젝트 갱신은 하지 않았다.
