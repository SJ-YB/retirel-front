// 백엔드(GET /api/v1/loans)가 반환하는 대출 응답 본문.
// 금액·금리는 부동소수 오차를 피하려고 문자열로 온다. 화면에서 Number()로 바꿔 표시한다.
// principal이 처음 빌린 대출금액, balance가 지금 남은 잔액이다. 순자산에서는
// balance를 뺀다.
export interface LoanResponse {
  id: string
  alias: string
  principal: string
  balance: string
  interest_rate: string
  // 대출을 받은 날(YYYY-MM-DD). 순자산 추이에서 이 날부터 잔액을 뺀다. 없으면
  // 백엔드가 등록한 날부터 반영한다.
  started_on: string | null
  maturity_date: string
  created_at: string | null
  updated_at: string | null
}

// 백엔드(POST /api/v1/loans, PUT /api/v1/loans/{id})가 기대하는 대출 등록·수정 요청 본문.
// 수정은 PUT으로 모든 필드를 다시 보낸다. balance를 빼면 백엔드가 대출금액으로 채운다.
export interface LoanRequest {
  alias: string
  principal: string
  balance?: string
  interest_rate: string
  started_on: string | null
  maturity_date: string
}

// 폼이 다루는 값. 숫자 입력은 number로 받고 전송 시 문자열로 바꾼다.
// 현재 잔액은 비워 둘 수 있다(null/undefined).
export interface LoanFormValues {
  alias: string
  principal: number
  balance?: number | null
  interest_rate: number
  // 네이티브 date 입력 값. 비워 두면 빈 문자열이다.
  started_on?: string
  maturity_date: string
}
