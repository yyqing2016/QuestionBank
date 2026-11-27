import { CREATE_ORDER_URL, GOODS_TYPE_CATEGORY } from '../config/api'
import { apiRequest } from './request'

/** 购买科目可选 durationMonths（与后端一致） */
export const DURATION_MONTHS_OPTIONS = [1, 3, 6, 9, 12]

/** 科目开通套餐（对应 durationMonths：1 / 3 / 6 / 12） */
export const CATEGORY_DURATION_PLANS = [
  { months: 1, label: '月卡', subtitle: '1 个月' },
  { months: 3, label: '季卡', subtitle: '3 个月' },
  { months: 6, label: '半年卡', subtitle: '6 个月' },
  { months: 12, label: '年卡', subtitle: '12 个月' },
]

export function getCategoryDurationLabel(months) {
  const plan = CATEGORY_DURATION_PLANS.find((p) => p.months === months)
  return plan?.label ?? `${months} 个月`
}

/**
 * 创建待支付订单
 * POST /app-api/exam/order/create
 * goodsType：1 课程，2 试卷，3 科目；科目购买须传 durationMonths
 */
export async function createExamOrder({
  goodsType,
  goodsId,
  clientType,
  durationMonths,
}) {
  const body = {
    goodsType: Number(goodsType),
    goodsId: Number(goodsId),
    clientType: Number(clientType),
  }

  if (Number(goodsType) === GOODS_TYPE_CATEGORY) {
    const months = Number(durationMonths)
    if (!DURATION_MONTHS_OPTIONS.includes(months)) {
      throw new Error('请选择有效的开通时长')
    }
    body.durationMonths = months
  }

  console.log('========== 创建订单 exam/order/create ==========')
  console.log('URL:', CREATE_ORDER_URL)
  console.log('Body:', JSON.stringify(body, null, 2))

  return apiRequest('exam/order/create', {
    method: 'POST',
    body,
  })
}