// 백엔드(GET /api/v1/rental-deposits)가 반환하는 임대 보증금 응답 본문.
// 금액은 부동소수 오차를 피하려고 문자열로 온다. 화면에서 Number()로 바꿔 표시한다.
export interface RentalDepositResponse {
  id: string
  alias: string
  amount: string
  // 보증금을 맡긴 날(YYYY-MM-DD). 순자산 추이에서 이 날부터 더한다. 없으면
  // 백엔드가 등록한 날부터 반영한다.
  started_on: string | null
  maturity_date: string
  created_at: string | null
  updated_at: string | null
}

// 백엔드(POST /api/v1/rental-deposits, PUT /api/v1/rental-deposits/{id})가 기대하는
// 임대 보증금 등록·수정 요청 본문. 수정은 PUT으로 모든 필드를 다시 보낸다.
export interface RentalDepositRequest {
  alias: string
  amount: string
  started_on: string | null
  maturity_date: string
}

// 폼이 다루는 값. 숫자 입력은 number로 받고 전송 시 문자열로 바꾼다.
export interface RentalDepositFormValues {
  alias: string
  amount: number
  // 네이티브 date 입력 값. 비워 두면 빈 문자열이다.
  started_on?: string
  maturity_date: string
}
