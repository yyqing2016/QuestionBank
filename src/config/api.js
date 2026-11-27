/**
 * API 配置
 */
export const API_BASE = 'https://tka.colorfulcloud.news/app-api/'

export const WECHAT_LOGIN_URL = `${API_BASE}exam/member/auth/wechat-mp-login`
export const REFRESH_TOKEN_URL = `${API_BASE}exam/member/auth/refresh-token`
export const SOCIAL_AUTH_REDIRECT_URL = `${API_BASE}exam/member/auth/social-auth-redirect`
export const PAPER_PAGE_URL = `${API_BASE}exam/paper/page`
/** 科目树、详情（AppExamQuestionCategory_getCategoryTree / getCategory） */
export const QUESTION_CATEGORY_TREE_URL = `${API_BASE}exam/question-category/tree`
export const QUESTION_CATEGORY_GET_URL = `${API_BASE}exam/question-category/get`
export const ORDER_PAGE_URL = `${API_BASE}exam/order/page`
export const ORDER_DETAIL_URL = `${API_BASE}exam/order/get-detail`
/** 创建待支付订单（课程 / 试卷 / 科目） */
export const CREATE_ORDER_URL = `${API_BASE}exam/order/create`
export const PAY_ORDER_SUBMIT_URL = `${API_BASE}pay/order/submit`
export const START_EXAM_URL = `${API_BASE}exam/record/start-exam`
export const EXAM_RECORD_PAGE_URL = `${API_BASE}exam/record/page`
export const EXAM_RECORD_DETAIL_URL = `${API_BASE}exam/record/get-detail`
export const EXAM_RECORD_ANSWER_URL = `${API_BASE}exam/record/answer`
export const EXAM_RECORD_SUBMIT_URL = `${API_BASE}exam/record/submit`
export const WRONG_PAGE_URL = `${API_BASE}exam/wrong/page`
export const WRONG_ANSWER_URL = `${API_BASE}exam/wrong/answer`
// 支付渠道编码：微信公众号 JSAPI
export const PAY_CHANNEL_WX_PUB = 'wx_pub'
// 商品类型：1 课程，2 试卷，3 科目/题库（时长权益，以服务端为准）
export const GOODS_TYPE_PAPER = 2
export const GOODS_TYPE_CATEGORY = 3
// 客户端：1 H5，2 小程序，3 公众号
export const CLIENT_TYPE = 3
export const AUTH_STATE = 'exam'
export const TENANT_ID = '162'
// 社交类型：31 = 微信公众号
export const SOCIAL_TYPE = 31
