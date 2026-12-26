// 이 브라우저에만 저장하는 숫자 설정(민감하지 않은 개인 설정). 저장소를 쓸 수
// 없으면(사파리 사생활 보호 등) 이번 화면에서만 기억한다.

export function readStoredNumber(
  key: string,
  fallback: number | null,
): number | null {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    const n = Number(raw)
    return Number.isFinite(n) ? n : fallback
  } catch {
    return fallback
  }
}

export function writeStoredNumber(key: string, value: number | null) {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, String(value))
  } catch {
    // 무시한다.
  }
}
