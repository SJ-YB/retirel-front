import type { ReactNode } from 'react'

import { ASSUMED_INFLATION } from '../dashboard/withdrawal'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ display: 'grid', gap: 8 }}>
      <h2
        className="serif"
        style={{ fontSize: 18, margin: 0, fontWeight: 400 }}
      >
        {title}
      </h2>
      <div
        style={{
          fontSize: 13,
          lineHeight: 1.75,
          color: 'var(--text-2)',
          display: 'grid',
          gap: 8,
        }}
      >
        {children}
      </div>
    </section>
  )
}

const TABLE_STYLE = {
  borderCollapse: 'collapse',
  fontSize: 12,
  width: '100%',
  maxWidth: 560,
} as const
const CELL = {
  border: '1px solid var(--border-hi)',
  padding: '4px 8px',
  textAlign: 'right',
} as const
const HEAD = { ...CELL, textAlign: 'left', color: 'var(--text)' } as const

/** 시간가중수익률이 무엇이고, 이 앱에서 어떻게 계산하며, 어떻게 읽어야 하는지. */
function ReturnsGuide() {
  return (
    <div
      className="card"
      style={{ padding: 24, display: 'grid', gap: 28 }}
      aria-label="시간가중수익률 설명"
    >
      <Section title="시간가중수익률(TWR)이란">
        <p style={{ margin: 0 }}>
          투자 기간을 잘게 나눠(이 앱은 하루 단위) 구간마다 수익률을 구하고, 그
          수익률들을 곱해서 이어 붙인 값입니다. 언제 얼마를 넣고 뺐는지는 결과에
          영향을 주지 않습니다. 남는 것은 <b>들고 있던 자산 구성이 낸 성과</b>
          뿐입니다. 펀드와 주가지수의 수익률이 이 방식이라, 같은 기간의 지수와
          바로 비교할 수 있습니다.
        </p>
        <p style={{ margin: 0 }}>
          예를 들어 1억 원으로 시작해 첫해에 +10%가 났고, 연말에 1억 원을 더
          넣은 뒤 둘째 해에 −10%가 났다고 해 봅시다.
        </p>
        <table style={TABLE_STYLE}>
          <tbody>
            <tr>
              <th style={HEAD}>잔액</th>
              <td style={CELL}>1억 → 1.1억 → (+1억) 2.1억 → 1.89억</td>
            </tr>
            <tr>
              <th style={HEAD}>넣은 돈 대비 (평가손익률)</th>
              <td style={CELL}>1.89억 ÷ 2억 − 1 = −5.5%</td>
            </tr>
            <tr>
              <th style={HEAD}>시간가중수익률</th>
              <td style={CELL}>1.10 × 0.90 − 1 = −1.0%</td>
            </tr>
          </tbody>
        </table>
        <p style={{ margin: 0 }}>
          돈을 많이 넣은 직후에 하락했기 때문에 실제 손익은 −5.5%입니다. 하지만
          자산 자체의 성과는 −1.0%였습니다. 시간가중수익률은 이 −1.0%를 봅니다.
        </p>
      </Section>

      <Section title="이 앱에서 어떻게 계산하나">
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
          <li>
            <b>하루 수익률</b>: 전날 장 마감 기준 보유 수량(모든 계좌 합계)을
            그대로 들고 있었다고 보고{' '}
            <span className="mono">오늘 평가액 ÷ 어제 평가액</span>을 구합니다.
            평가액은 <span className="mono">수량 × 종가</span>이고, 해외 종목은
            그날의 USD/KRW 환율로 원화로 바꿉니다.
          </li>
          <li>
            <b>누적과 연평균</b>: 첫 보유일부터 오늘까지 하루 수익률을 곱해 누적
            수익률을 만듭니다. 연평균은{' '}
            <span className="mono">(1 + 누적)^(1 / 년수) − 1</span>입니다(복리).
            보유 기간이 1년 미만이면 연평균은 내지 않습니다.
          </li>
          <li>
            <b>매매와 입출금</b>: 그날 장이 끝난 뒤의 보유 수량으로만 반영되고,
            그날 수익률에는 들어가지 않습니다. 그래서 매수·매도·입금이 많아도
            그래프가 튀지 않습니다.
          </li>
          <li>
            <b>배당과 분할</b>: 분할과 배당이 반영된 수정 종가를 쓰므로 배당을
            재투자한 총수익률이 됩니다. 해외 상장 종목과 국내 상장 ETF는
            배당·분배금이 종가에 반영돼 있습니다. 다만 국내 개별주(삼성전자
            등)는 수정 종가에 현금 배당이 반영되지 않아, 그 배당만큼은
            수익률에서 빠집니다. 개별주 비중이 크던 2021~2022년에도 배당이 작은
            종목이 대부분이라 영향은 작습니다. 수정 종가는 분할·병합을 과거로
            거슬러 반영한 값이라, 분할 전 보유 수량도 그 비율만큼 바꿔 단위를
            맞춥니다. 분할·병합은 Assets 탭 '투자 종목'의 '액면분할 · 병합'에
            등록된 것을 씁니다.
          </li>
          <li>
            <b>빈 날</b>: 휴장일과 주말에는 직전 종가와 환율을 그대로 씁니다.
            수익률은 실제 종가 기록이 처음 있는 날부터 셉니다. 지금은 팔았더라도
            한 번이라도 보유한 종목은 종가를 수집해 그때의 평가액에 넣습니다.
          </li>
          <li>
            <b>실질 수익률</b>: 인출·은퇴 시뮬레이션은 물가를 뺀 실질 수익률을
            씁니다.{' '}
            <span className="mono">
              (1 + 명목) ÷ (1 + {ASSUMED_INFLATION}%) − 1
            </span>
            입니다. 예를 들어 명목 10%면 실질 약 6.8%입니다.
          </li>
        </ol>
        <p style={{ margin: 0 }}>
          <b>포함하지 않는 것</b>
        </p>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          <li>증권 계좌의 예수금(현금)</li>
          <li>국내 개별주의 현금 배당(종가에 반영되지 않음)</li>
          <li>
            예적금, 주택청약, 임대 보증금, 대출. 이 탭은 주식 자산만 다룹니다.
          </li>
          <li>
            시장 정보나 종가가 없는 종목. 평가액이 0으로 나오는 종목은 계산에서
            빠집니다.
          </li>
          <li>
            매매 수수료와 세금, 배당소득세(15.4%)·해외 배당 원천징수(15%) 같은
            비용. 배당은 세금을 떼기 전 금액이 재투자됐다고 보므로, 이 탭의
            숫자는 실제 손에 남는 수익보다 조금 높습니다.
          </li>
        </ul>
      </Section>

      <Section title="다른 수익률과 무엇이 다른가">
        <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
          <li>
            <b>증권사 앱의 수익률(평가손익률)</b>:{' '}
            <span className="mono">(평가액 − 매수원가) ÷ 매수원가</span>입니다.
            지금 들고 있는 종목만 보고, 언제 샀는지에 따라 크게 달라집니다. 판
            종목의 손익과 배당은 들어가지 않습니다.
          </li>
          <li>
            <b>금액가중수익률(MWR, 내부수익률)</b>: 실제로 넣고 뺀 시점과 금액을
            반영해 "내 돈이 실제로 몇 % 불었나"를 봅니다. 많이 넣은 뒤에 오르면
            TWR보다 높고, 많이 넣은 뒤에 떨어지면 낮습니다. 이 앱은 증권 계좌
            입출금 기록이 연동되지 않아 계산하지 않습니다.
          </li>
          <li>
            <b>명목과 실질</b>: 이 탭은 명목(실제 원화 금액 기준)입니다.
            인출·은퇴 시뮬레이션의 "우리 자산 %"는 물가를 뺀 실질입니다.
          </li>
        </ul>
      </Section>

      <Section title="어떻게 받아들여야 하나">
        <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
          <li>
            <b>과거 성과입니다.</b> 같은 수익률이 이어진다는 보장이 없습니다.
            시작 시점에 따라 크게 달라지니, 연도별 수익률과 최대 낙폭을 같이
            보세요. 좋은 해와 나쁜 해의 폭이 연평균보다 더 많은 것을 알려
            줍니다.
          </li>
          <li>
            <b>원화 기준입니다.</b> 원화가 약해진 기간에는 달러 자산의 수익이
            원화로 더 크게 보이고, 원화가 강해지면 반대입니다. 환율 효과가
            앞으로도 같은 방향이라고 기대하기는 어렵습니다.
          </li>
          <li>
            <b>비교는 같은 기간 지수와 하세요.</b> 잘했는지는 절대 숫자보다 같은
            기간·같은 기준의 지수와의 차이로 판단하는 게 맞습니다. 위의 '지수와
            비교'는 S&amp;P 500(SPY)과 KOSPI 200(KODEX 200) ETF를 우리 자산과
            같은 날부터, 같은 방식(원화 환산, 배당 재투자, 시간가중)으로 계산한
            값입니다. ETF 보수는 가격에 이미 반영돼 있고, 매매 비용과 세금은
            양쪽 모두 빠져 있습니다. 수익률뿐 아니라 최대 낙폭도 함께 비교해,
            같은 수익을 더 큰 흔들림으로 얻었는지 보세요.
          </li>
          <li>
            <b>계획에는 보수적으로 쓰세요.</b> 은퇴·인출 계산에는 장기 평균(미국
            지수 실질 약 7%)으로 먼저 보고, 우리 자산 수익률은 낙관적인 경우로
            참고하는 편이 안전합니다.
          </li>
          <li>
            <b>세전, 비용 전입니다.</b> 실제로 쓸 수 있는 돈의 증가율은 이보다
            조금 낮습니다.
          </li>
        </ul>
      </Section>
    </div>
  )
}

export default ReturnsGuide
