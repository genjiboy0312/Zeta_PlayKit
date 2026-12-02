# Zeta PlayKit 개발 협업

- [프로젝트 명세서](MyAIAgent/PROJECT_SPEC.md)를 먼저 확인하고 새 결정 및 검증 범위를 [개발 기록](docs/DEV_LOG.md)에 남긴다.
- 제타 DOM 접근은 콘텐츠 스크립트에 두고, 저장 상태의 변경은 서비스 워커를 통해 처리한다. 원문과 로그인 정보는 외부로 보내지 않는다.
- 실제 DOM에서 확인한 식별자와 구조를 바탕으로 구현한다. 더미 픽스처는 `MyAIAgent`에서 관리하고 실제 검증 결과와 구분해서 기록한다.
- `node --test`와 `node scripts/build.mjs`로 변경을 검증한다. 배포 ZIP은 `scripts/package.ps1`으로 생성한다.
