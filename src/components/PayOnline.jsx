import { useState, useEffect } from "react";
import { initWeChat, payWithWeChat } from "../utils/wechat";
import { API_BASE } from "../config/api";
import "../styles/PayOnline.css";

const LOCAL_DEVICE_KEY = "initialDeviceId";

function PayOnline() {
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState("idle"); // idle, paying, success, failed
  const [error, setError] = useState("");
  const [initialDeviceId, setInitialDeviceId] = useState(""); // 保存最开始从URL获取的id，用于deviceId
  const [authCode, setAuthCode] = useState("");
  const [authState, setAuthState] = useState("");
  const [loginResp, setLoginResp] = useState(null);
  const [copyStatus, setCopyStatus] = useState("");
  const [copyVoicePayRespStatus, setCopyVoicePayRespStatus] = useState("");
  const [voicePayReq, setVoicePayReq] = useState(null);
  const [voicePayResp, setVoicePayResp] = useState(null);
  const [payReq, setPayReq] = useState(null);
  const [payResp, setPayResp] = useState(null);
  const [jsapiReq, setJsapiReq] = useState(null);
  const [jsapiResp, setJsapiResp] = useState(null);
  const [hasPaidFlag, setHasPaidFlag] = useState(false); // 通过支付后设置的本地标记
  const [voiceDetail, setVoiceDetail] = useState(null); // 商家信息（从voice-detail接口获取）
  const [voicePayList, setVoicePayList] = useState(null); // 支付列表（从voice-pay-list接口获取）
  const [showDebugTools, setShowDebugTools] = useState(false); // 是否显示调试工具
  const [amount, setAmount] = useState(""); // 支付金额
  const [copiedOrderCode, setCopiedOrderCode] = useState(null); // 已复制的订单号

  // 清除授权信息的辅助函数
  const clearAuthInfo = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("expiresTime");
    localStorage.removeItem("tokenCreateTime");
    localStorage.removeItem("openid");
    localStorage.removeItem("loginResp");
  };

  // 检查 accessToken 是否过期（有效时间30分钟）
  const checkAccessTokenExpired = () => {
    const accessToken = localStorage.getItem("accessToken");
    const expiresTime = localStorage.getItem("expiresTime");
    const tokenCreateTime = localStorage.getItem("tokenCreateTime");

    if (!accessToken) {
      return true; // 没有 token，视为过期
    }

    const currentTimestamp = Date.now();

    // 优先使用 expiresTime（接口返回的过期时间点）
    if (expiresTime) {
      try {
        const expiresTimestamp = parseInt(expiresTime, 10);
        // 检查是否过期（提前 1 分钟检查，避免在接口调用时刚好过期）
        const isExpired = currentTimestamp >= expiresTimestamp - 60000;

        if (isExpired) {
          // 清除过期的 token 信息
          clearAuthInfo();
          return true;
        }
        return false;
      } catch (e) {
        // 解析失败，使用备用方案
      }
    }

    // 如果没有 expiresTime，使用 tokenCreateTime 计算（30分钟有效期）
    if (tokenCreateTime) {
      try {
        const createTimestamp = parseInt(tokenCreateTime, 10);
        const thirtyMinutes = 30 * 60 * 1000; // 30分钟的毫秒数
        // 检查是否超过30分钟（提前 1 分钟检查）
        const isExpired =
          currentTimestamp - createTimestamp >= thirtyMinutes - 60000;

        if (isExpired) {
          clearAuthInfo();
          return true;
        }
        return false;
      } catch (e) {
        // 解析失败，视为过期
        clearAuthInfo();
        return true;
      }
    }

    // 既没有 expiresTime 也没有 tokenCreateTime，视为过期
    clearAuthInfo();
    return true;
  };

  // 微信授权回调后自动登录
  const handleWeChatLogin = async (code, state) => {
    setAuthLoading(true);
    setError("");
    setLoginResp(null);

    try {
      const url = `${API_BASE}member/auth/fwh-login`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          code,
          state,
        }),
      });

      if (!response.ok) {
        throw new Error(`登录请求失败: ${response.status}`);
      }

      const data = await response.json();
      setLoginResp(data);

      // 处理登录成功的情况
      if (data.code === 0 || data.code === "0") {
        // 如果返回了用户信息，保存到本地
        if (data.data) {
          const { accessToken, refreshToken, expiresTime, openid } =
            data.data || {};

          // 缓存完整响应
          try {
            localStorage.setItem("loginResp", JSON.stringify(data));
          } catch (e) {
            // 缓存失败，忽略
          }
          if (accessToken) {
            localStorage.setItem("accessToken", accessToken);
            const currentTime = Date.now();
            // 保存获取 token 的时间戳（用于计算是否超过30分钟）
            localStorage.setItem("tokenCreateTime", String(currentTime));

            // 如果接口返回了 expiresTime，需要判断是时间戳还是有效时长
            if (expiresTime) {
              const expiresValue = parseInt(expiresTime, 10);
              let expiresTimestamp;

              if (expiresValue < 10000000000) {
                // 小于10位数，可能是秒级时间戳或有效时长（秒）
                if (expiresValue < 86400) {
                  // 小于一天的秒数，视为有效时长（秒），转换为毫秒后加上当前时间
                  expiresTimestamp = currentTime + expiresValue * 1000;
                } else {
                  // 视为秒级时间戳，转换为毫秒
                  expiresTimestamp = expiresValue * 1000;
                }
              } else if (expiresValue < 1000000000000) {
                // 10-12位数，可能是秒级时间戳
                expiresTimestamp = expiresValue * 1000;
              } else {
                // 13位数及以上，已经是毫秒级时间戳
                expiresTimestamp = expiresValue;
              }

              // 确保过期时间不早于当前时间，如果接口返回的时间已过期，使用默认30分钟
              if (expiresTimestamp <= currentTime) {
                expiresTimestamp = currentTime + 30 * 60 * 1000;
              }

              localStorage.setItem("expiresTime", String(expiresTimestamp));
            } else {
              // 默认30分钟过期（从当前时间开始计算）
              const defaultExpiresTime = currentTime + 30 * 60 * 1000;
              localStorage.setItem("expiresTime", String(defaultExpiresTime));
            }
          }
          if (refreshToken) localStorage.setItem("refreshToken", refreshToken);
          if (openid) localStorage.setItem("openid", openid);
        }
        // 清除URL中的code和state参数，避免重复请求
        const urlObj = new URL(window.location.href);
        urlObj.searchParams.delete("code");
        urlObj.searchParams.delete("state");
        window.history.replaceState({}, "", urlObj.toString());
      } else {
        setError(data.message || data.msg || "登录失败");
      }
    } catch (err) {
      setError(err.message || "微信登录请求失败，请重试");
    } finally {
      setAuthLoading(false);
    }
  };

  // 请求后端微信登录接口（GET）
  const handleAuthRedirect = async () => {
    // 获取当前页面的完整路径和参数
    const currentUrl = window.location.href.split("#")[0]; // 移除 hash，保留路径和查询参数
    const redirectUri = currentUrl;
    setAuthLoading(true);
    setError("");

    try {
      const url = `${API_BASE}member/auth/fwh-redirect?redirectUri=${encodeURIComponent(
        redirectUri
      )}`;
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(`请求失败: ${response.status}`);
      }

      const data = await response.json();
      // 兼容 code 为数字或字符串的成功码
      if (data.code === 0 || data.code === "0") {
        if (typeof data.data === "string" && data.data.startsWith("http")) {
          window.location.href = data.data;
          return;
        }
      }

      setError("未获取到跳转地址，请稍后重试");
    } catch (err) {
      setError(err.message || "微信登录请求失败，请重试");
    } finally {
      setAuthLoading(false);
    }
  };

  // 复制登录响应内容
  const handleCopyLoginResp = async () => {
    if (!loginResp) return;
    const text = JSON.stringify(loginResp, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus("复制成功");
      setTimeout(() => setCopyStatus(""), 1500);
    } catch (e) {
      setCopyStatus("复制失败");
      setTimeout(() => setCopyStatus(""), 1500);
    }
  };

  // 复制下单响应内容
  const handleCopyVoicePayResp = async () => {
    if (!voicePayResp) return;
    const text = JSON.stringify(voicePayResp, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setCopyVoicePayRespStatus("复制成功");
      setTimeout(() => setCopyVoicePayRespStatus(""), 1500);
    } catch (e) {
      setCopyVoicePayRespStatus("复制失败");
      setTimeout(() => setCopyVoicePayRespStatus(""), 1500);
    }
  };

  useEffect(() => {
    // 进入页面时获取 URL 中的 id，并缓存
    const cacheIdFromUrl = () => {
      try {
        const url = new URL(window.location.href);
        const id = url.searchParams.get("id");
        const vconsole = url.searchParams.get("vconsole");

        // 检查是否显示调试工具
        if (vconsole === "1") {
          setShowDebugTools(true);
        }

        if (id) {
          localStorage.setItem(LOCAL_DEVICE_KEY, id);
          setInitialDeviceId(id); // 保存最开始从URL获取的id，用于deviceId
          setHasPaidFlag(localStorage.getItem(`${id}_paid`) === "1");
        } else {
          // 如果 URL 没有携带，尝试从本地读取
          const cached = localStorage.getItem(LOCAL_DEVICE_KEY);
          if (cached) {
            setInitialDeviceId(cached); // 也保存到initialDeviceId
            setHasPaidFlag(localStorage.getItem(`${cached}_paid`) === "1");
          }
        }
      } catch (e) {
        // 解析失败，忽略
      }
    };

    cacheIdFromUrl();

    // 检查微信授权回调参数，如果有 code 和 state，自动登录
    const checkWeChatAuth = async () => {
      try {
        const url = new URL(window.location.href);
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");

        // 显示 code 和 state 到页面
        if (code) {
          setAuthCode(code);
        }
        if (state) {
          setAuthState(state);
        }

        if (code && state) {
          // 如果是授权回调，先进行登录，登录完成后不需要再检查授权
          await handleWeChatLogin(code, state);
          return true; // 返回 true 表示是授权回调，已处理
        }
        return false; // 返回 false 表示不是授权回调
      } catch (e) {
        // 检查失败，忽略
        return false;
      }
    };

    // 检查授权信息，如果没有且不在授权回调中，则自动获取授权
    const checkAndAutoAuth = async () => {
      try {
        // 先检查是否是授权回调，如果是则等待登录完成
        const isAuthCallback = await checkWeChatAuth();

        // 如果是授权回调，已经处理了登录，不需要再检查授权
        if (isAuthCallback) {
          return;
        }

        // 如果不是授权回调，检查是否有授权信息
        // 先检查 accessToken 是否过期
        if (checkAccessTokenExpired()) {
          // Token 已过期，自动触发授权
          handleAuthRedirect();
          return;
        }

        const cachedOpenId = localStorage.getItem("openid") || "";
        const accessToken = localStorage.getItem("accessToken") || "";

        // 如果没有授权信息，自动触发授权
        if (!cachedOpenId || !accessToken) {
          handleAuthRedirect();
        }
      } catch (e) {
        // 检查失败，忽略
      }
    };

    // 执行授权检查和自动授权
    checkAndAutoAuth();

    // 初始化微信JSAPI
    const init = async () => {
      try {
        const currentUrl = window.location.href.split("#")[0];
        const requestUrl = `${API_BASE}member/auth/create-weixin-jsapi-signature?url=${encodeURIComponent(
          currentUrl
        )}`;
        const requestHeaders = { "Content-Type": "application/json" };
        const requestParams = { url: currentUrl };

        // 记录请求信息
        const rawRequest = {
          url: requestUrl,
          method: "POST",
          headers: requestHeaders,
          params: requestParams,
        };
        setJsapiReq(rawRequest);

        const resp = await fetch(requestUrl, {
          method: "POST",
          headers: requestHeaders,
        });

        // 获取响应文本
        const responseText = await resp.text();

        // 记录完整响应信息
        const rawResponse = {
          status: resp.status,
          statusText: resp.statusText,
          ok: resp.ok,
          headers: Object.fromEntries(resp.headers.entries()),
          body: responseText,
        };
        setJsapiResp(rawResponse);

        // 解析响应并初始化微信JSAPI
        const responseData = JSON.parse(responseText);
        if (responseData?.code === 0 && responseData?.data) {
          await initWeChat(responseData.data);
        }
      } catch (err) {
        setError("微信初始化失败，请刷新页面重试");
        setJsapiResp({ error: err.message });
      }
    };

    init();
  }, []);

  // 页面进入时获取商家信息（通过voice-detail接口）
  useEffect(() => {
    const fetchMerchantInfo = async () => {
      try {
        const deviceId =
          initialDeviceId || localStorage.getItem(LOCAL_DEVICE_KEY) || "";
        if (!deviceId) {
          return;
        }

        // 调用 voice-detail 接口获取商家信息（deviceDesc, picUrl等）
        const url = `${API_BASE}iot/voice/voice-detail?deviceId=${deviceId}`;
        const response = await fetch(url, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });

        if (!response.ok) {
          throw new Error(`获取商家信息失败: ${response.status}`);
        }

        const data = await response.json();
        setVoiceDetail(data);

        // 如果接口返回已支付状态，更新本地标记
        if (data?.data?.paid === true && deviceId) {
          localStorage.setItem(`${deviceId}_paid`, "1");
          setHasPaidFlag(true);
        }
      } catch (err) {
        // 获取失败，忽略
        console.error("获取商家信息失败:", err);
      }
    };

    if (initialDeviceId) {
      fetchMerchantInfo();
    }
  }, [initialDeviceId]);

  // 获取支付列表的公共函数
  const fetchVoicePayList = async (showAuthRedirect = true) => {
    try {
      // 先检查 accessToken 是否过期
      if (checkAccessTokenExpired()) {
        // Token 已过期，不调用接口
        return;
      }

      const accessToken = localStorage.getItem("accessToken") || "";
      if (!accessToken) {
        return;
      }

      // 调用 voice-pay-list 接口
      const url = `${API_BASE}iot/voice/voice-pay-list`;
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
      });

      // 如果返回 401 或 403，说明 token 无效
      if (response.status === 401 || response.status === 403) {
        clearAuthInfo();
        if (showAuthRedirect) {
          handleAuthRedirect();
        }
        return;
      }

      if (!response.ok) {
        throw new Error(`获取支付列表失败: ${response.status}`);
      }

      const data = await response.json();
      console.log(data);
      setVoicePayList(data);
    } catch (err) {
      // 获取失败，忽略
      console.error("获取支付列表失败:", err);
    }
  };

  // 页面进入时，如果 accessToken 未过期，立即请求 voice-pay-list 接口
  useEffect(() => {
    // 页面进入时立即调用（仅执行一次）
    fetchVoicePayList();
  }, []); // 空依赖数组，只在组件挂载时执行一次

  // 登录完成后（loginResp 更新时），如果 accessToken 未过期，请求 voice-pay-list 接口
  useEffect(() => {
    if (loginResp) {
      // 登录完成后，重新获取支付列表
      fetchVoicePayList();
    }
  }, [loginResp]); // 当登录响应更新时（获取到 accessToken 后）重新获取

  const handlePayment = async () => {
    // 先检查 accessToken 是否过期
    if (checkAccessTokenExpired()) {
      // Token 已过期，重新授权
      setError("登录已过期，请重新授权");
      handleAuthRedirect();
      return;
    }

    // 检查授权信息，如果没有则先获取授权
    const cachedOpenId = localStorage.getItem("openid") || "";
    const accessToken = localStorage.getItem("accessToken") || "";

    if (!cachedOpenId || !accessToken) {
      // 缺少授权信息，先获取授权
      setError(""); // 清除之前的错误
      handleAuthRedirect();
      return;
    }

    // 有授权信息，开始支付流程
    setLoading(true);
    setError("");
    setPaymentStatus("paying");
    setVoicePayResp(null);
    setPayReq(null);
    setPayResp(null);

    try {
      // 使用页面最开始从URL获取的id作为deviceId（不使用授权后的userId）
      const deviceId = initialDeviceId ? Number(initialDeviceId) : 0;

      // 验证金额（如果输入了金额）
      if (amount && (isNaN(parseFloat(amount)) || parseFloat(amount) <= 0)) {
        throw new Error("请输入有效的支付金额");
      }

      const payload = {
        deviceId: deviceId,
        openid: cachedOpenId,
      };

      // 如果输入了金额，添加到payload中
      if (amount && !isNaN(parseFloat(amount)) && parseFloat(amount) > 0) {
        payload.payAmount = parseFloat(amount);
      }

      setVoicePayReq(payload);

      // 调用后端下单接口
      const orderResp = await fetch(`${API_BASE}iot/voice/create-online-pay`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      // 如果返回 401 或 403，说明 token 无效，清除并重新授权
      if (orderResp.status === 401 || orderResp.status === 403) {
        clearAuthInfo();
        setLoading(false);
        setPaymentStatus("failed");
        setError("登录已过期，请重新授权");
        handleAuthRedirect();
        return;
      }

      if (!orderResp.ok) {
        throw new Error(`下单请求失败: ${orderResp.status}`);
      }

      const orderData = await orderResp.json();
      setVoicePayResp(orderData);

      // 从下单响应的data字段中提取支付参数
      if (!orderData || orderData.code !== 0 || !orderData.data) {
        throw new Error("下单返回数据格式错误");
      }

      const paymentData = orderData.data;

      // 构建微信支付参数（注意：微信支付需要package字段，而下单接口返回的是packageValue）
      const paymentParams = {
        timeStamp: paymentData.timeStamp,
        nonceStr: paymentData.nonceStr,
        package: paymentData.packageValue || paymentData.package, // 优先使用packageValue，兼容package
        signType: paymentData.signType || "RSA",
        paySign: paymentData.paySign,
      };

      // 验证必要参数
      if (
        !paymentParams.timeStamp ||
        !paymentParams.nonceStr ||
        !paymentParams.package ||
        !paymentParams.paySign
      ) {
        throw new Error("下单返回的支付参数不完整");
      }

      // 调用微信支付
      await payWithWeChat(paymentParams, {
        onSuccess: async () => {
          setPaymentStatus("success");
          setLoading(false);
          setPayResp({ status: "success", payload: paymentParams });
          // 清除输入框的金额
          setAmount("");
          // 设置支付完成标记
          if (initialDeviceId) {
            localStorage.setItem(`${initialDeviceId}_paid`, "1");
            setHasPaidFlag(true);
          }

          // 更新商家信息中的支付状态（不重新调用接口，只更新本地状态）
          if (voiceDetail?.data) {
            setVoiceDetail({
              ...voiceDetail,
              data: {
                ...voiceDetail.data,
                paid: true,
              },
            });
          }

          // 支付成功后，重新获取支付列表
          fetchVoicePayList(false); // 支付成功后不自动跳转授权页面
        },
        onCancel: () => {
          setPaymentStatus("idle");
          setLoading(false);
          setError("用户取消支付");
          setPayResp({ status: "cancel", payload: paymentParams });
        },
        onFail: (err) => {
          setPaymentStatus("failed");
          setLoading(false);
          setError(err.errMsg || "支付失败");
          setPayResp({ status: "fail", payload: err });
        },
      });
      setPayReq(paymentParams);
    } catch (err) {
      setPaymentStatus("failed");
      setLoading(false);
      setError(err.message || "支付过程中发生错误");
    }
  };

  return (
    <div className="pay-online">
      <div className="payment-card">
        {/* 金额输入区域 */}
        <div className="payment-info">
          <h2>支付金额</h2>
          <div style={{ marginTop: "1rem" }}>
            {/* 金额输入框 */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                marginBottom: "0.75rem",
              }}
            >
              <span
                style={{ fontSize: "1.2rem", color: "#333", fontWeight: 500 }}
              >
                ¥
              </span>
              <input
                type="number"
                value={amount}
                onChange={(e) => {
                  const value = e.target.value;
                  // 只允许输入数字和小数点
                  if (value === "" || /^\d*\.?\d*$/.test(value)) {
                    setAmount(value);
                    // 清除之前的错误
                    if (error && error.includes("金额")) {
                      setError("");
                    }
                  }
                }}
                placeholder="请输入支付金额"
                min="0"
                step="0.01"
                disabled={loading || paymentStatus === "paying"}
                style={{
                  flex: 1,
                  padding: "0.75rem 1rem",
                  fontSize: "1.1rem",
                  border: "2px solid #e0e0e0",
                  borderRadius: "8px",
                  outline: "none",
                  transition: "all 0.3s",
                  backgroundColor:
                    loading || paymentStatus === "paying" ? "#f5f5f5" : "white",
                }}
                onFocus={(e) => {
                  if (!loading && paymentStatus !== "paying") {
                    e.target.style.borderColor = "#667eea";
                    e.target.style.boxShadow =
                      "0 0 0 3px rgba(102, 126, 234, 0.1)";
                  }
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = "#e0e0e0";
                  e.target.style.boxShadow = "none";
                }}
                onKeyPress={(e) => {
                  // 按回车键触发支付
                  if (
                    e.key === "Enter" &&
                    !loading &&
                    paymentStatus !== "paying"
                  ) {
                    handlePayment();
                  }
                }}
              />
            </div>
            {/* 支付按钮 */}
            <button
              type="button"
              className="pay-button"
              onClick={handlePayment}
              disabled={loading || paymentStatus === "paying"}
              style={{
                width: "100%",
                padding: "0.75rem 1.5rem",
                fontSize: "1rem",
                fontWeight: 600,
              }}
            >
              {loading || paymentStatus === "paying" ? "支付中..." : "立即支付"}
            </button>
            {amount && parseFloat(amount) > 0 && (
              <div
                style={{
                  fontSize: "0.9rem",
                  color: "#51cf66",
                  marginTop: "0.5rem",
                  fontWeight: 500,
                }}
              >
                支付金额：¥{parseFloat(amount).toFixed(2)}
              </div>
            )}
            {amount &&
              (isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) && (
                <div
                  style={{
                    fontSize: "0.85rem",
                    color: "#ff6b6b",
                    marginTop: "0.5rem",
                  }}
                >
                  请输入有效的金额
                </div>
              )}
            {error && (
              <div className="error-message" style={{ marginTop: "0.75rem" }}>
                {error}
              </div>
            )}
          </div>
        </div>

        {/* 商家信息展示 */}
        {voiceDetail?.data && (
          <div className="payment-info">
            {voiceDetail.data.deviceDesc && (
              <div
                style={{
                  marginTop: "0.5rem",
                  fontSize: "0.9rem",
                  color: "#666",
                  lineHeight: "1.6",
                }}
                className="device-desc"
                dangerouslySetInnerHTML={{
                  __html: voiceDetail.data.deviceDesc,
                }}
              />
            )}
            {voiceDetail.data.picUrl && (
              <div style={{ marginTop: "0.5rem" }}>
                <img
                  src={voiceDetail.data.picUrl}
                  alt={voiceDetail.data.deviceName || "商家图片"}
                  style={{ maxWidth: "100%", borderRadius: "8px" }}
                />
              </div>
            )}
            {voiceDetail.data.address && (
              <div style={{ marginTop: "0.5rem" }}>
                {voiceDetail.data.address}
              </div>
            )}
            {voiceDetail.data.paid && (
              <div
                style={{
                  marginTop: "0.5rem",
                  fontSize: "0.9rem",
                  color: "#51cf66",
                }}
              >
                ✓ 已支付
              </div>
            )}
          </div>
        )}

        {/* 支付列表展示 */}
        {voicePayList && (
          <div className="payment-info">
            <h2>支付记录</h2>
            {(() => {
              // 处理不同的数据结构
              let listData = null;
              if (voicePayList.data) {
                // 如果 data 是数组
                if (Array.isArray(voicePayList.data)) {
                  listData = voicePayList.data;
                }
                // 如果 data 有 list 字段
                else if (Array.isArray(voicePayList.data.list)) {
                  listData = voicePayList.data.list;
                }
                // 如果 data 是对象，尝试转换为数组
                else if (typeof voicePayList.data === "object") {
                  listData = [voicePayList.data];
                }
              } else if (Array.isArray(voicePayList)) {
                // 如果直接是数组
                listData = voicePayList;
              }

              if (listData && listData.length > 0) {
                // 获取当前deviceId（用于过滤）
                const currentDeviceId = initialDeviceId
                  ? Number(initialDeviceId)
                  : null;

                // 过滤：只显示deviceId和当前deviceId一样的
                const filteredData = currentDeviceId
                  ? listData.filter((item) => {
                      const itemDeviceId =
                        typeof item.deviceId === "number"
                          ? item.deviceId
                          : typeof item.deviceId === "string"
                          ? Number(item.deviceId)
                          : null;
                      return itemDeviceId === currentDeviceId;
                    })
                  : listData;

                // 排序：时间最新的在最前（使用payTime或createTime）
                const sortedData = [...filteredData].sort((a, b) => {
                  const timeA = a.payTime || a.createTime || 0;
                  const timeB = b.payTime || b.createTime || 0;
                  return timeB - timeA; // 降序，最新的在前
                });

                return (
                  <div style={{ marginTop: "1rem" }}>
                    {sortedData.map((item, index) => (
                      <div
                        key={item.id || item.orderCode || index}
                        style={{
                          border: "1px solid #e8e8e8",
                          borderRadius: "12px",
                          padding: "1.25rem",
                          marginBottom: "1rem",
                          backgroundColor: "white",
                          boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
                          transition: "all 0.3s ease",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.12)";
                          e.currentTarget.style.transform = "translateY(-2px)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.boxShadow = "0 2px 8px rgba(0, 0, 0, 0.08)";
                          e.currentTarget.style.transform = "translateY(0)";
                        }}
                      >
                        {item.orderCode && (
                          <div
                            style={{
                              fontSize: "0.9rem",
                              color: "#666",
                              marginBottom: "0.75rem",
                              display: "flex",
                              alignItems: "center",
                              gap: "0.5rem",
                              paddingBottom: "0.75rem",
                              borderBottom: "1px solid #f0f0f0",
                            }}
                          >
                            <span style={{ fontWeight: 500 }}>订单号：{item.orderCode}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(item.orderCode);
                                  setCopiedOrderCode(item.orderCode);
                                  // 2秒后清除复制提示
                                  setTimeout(() => {
                                    setCopiedOrderCode(null);
                                  }, 2000);
                                } catch (err) {
                                  console.error("复制失败:", err);
                                  // 降级方案：使用传统方法
                                  const textArea = document.createElement("textarea");
                                  textArea.value = item.orderCode;
                                  textArea.style.position = "fixed";
                                  textArea.style.opacity = "0";
                                  document.body.appendChild(textArea);
                                  textArea.select();
                                  try {
                                    document.execCommand("copy");
                                    setCopiedOrderCode(item.orderCode);
                                    setTimeout(() => {
                                      setCopiedOrderCode(null);
                                    }, 2000);
                                  } catch (fallbackErr) {
                                    console.error("降级复制也失败:", fallbackErr);
                                  }
                                  document.body.removeChild(textArea);
                                }
                              }}
                              style={{
                                padding: "0.3rem 0.65rem",
                                fontSize: "0.75rem",
                                backgroundColor:
                                  copiedOrderCode === item.orderCode
                                    ? "#51cf66"
                                    : "#667eea",
                                color: "white",
                                border: "none",
                                borderRadius: "6px",
                                cursor: "pointer",
                                transition: "all 0.2s ease",
                                fontWeight: 500,
                                boxShadow:
                                  copiedOrderCode === item.orderCode
                                    ? "0 2px 4px rgba(81, 207, 102, 0.3)"
                                    : "0 2px 4px rgba(102, 126, 234, 0.2)",
                              }}
                              onMouseEnter={(e) => {
                                if (copiedOrderCode !== item.orderCode) {
                                  e.target.style.backgroundColor = "#5568d3";
                                }
                              }}
                              onMouseLeave={(e) => {
                                if (copiedOrderCode !== item.orderCode) {
                                  e.target.style.backgroundColor = "#667eea";
                                }
                              }}
                            >
                              {copiedOrderCode === item.orderCode ? "已复制" : "复制"}
                            </button>
                          </div>
                        )}
                        {item.payAmount !== undefined && (
                          <div
                            style={{
                              fontSize: "1.25rem",
                              color: "#ff6b6b",
                              fontWeight: 600,
                              marginBottom: "0.75rem",
                              display: "flex",
                              alignItems: "center",
                              gap: "0.5rem",
                            }}
                          >
                            <span style={{ fontSize: "0.9rem", fontWeight: 500, color: "#666" }}>
                              支付金额：
                            </span>
                            <span style={{ fontSize: "1.4rem", fontWeight: 700 }}>
                              ¥
                              {typeof item.payAmount === "number"
                                ? item.payAmount.toFixed(2)
                                : item.payAmount}
                            </span>
                          </div>
                        )}
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "0.75rem",
                            marginTop: "0.5rem",
                          }}
                        >
                          {item.payTime && (
                            <div
                              style={{
                                fontSize: "0.85rem",
                                color: "#888",
                                backgroundColor: "#f5f5f5",
                                padding: "0.35rem 0.75rem",
                                borderRadius: "6px",
                              }}
                            >
                              支付时间：{new Date(item.payTime).toLocaleString("zh-CN")}
                            </div>
                          )}
                          {item.createTime && (
                            <div
                              style={{
                                fontSize: "0.85rem",
                                color: "#888",
                                backgroundColor: "#f5f5f5",
                                padding: "0.35rem 0.75rem",
                                borderRadius: "6px",
                              }}
                            >
                              创建时间：{new Date(item.createTime).toLocaleString("zh-CN")}
                            </div>
                          )}
                          {item.payStatus !== undefined && (
                            <div
                              style={{
                                fontSize: "0.85rem",
                                color: item.payStatus === 10 ? "#51cf66" : "#ff9800",
                                backgroundColor:
                                  item.payStatus === 10 ? "#e8f5e9" : "#fff3e0",
                                padding: "0.35rem 0.75rem",
                                borderRadius: "6px",
                                fontWeight: 500,
                              }}
                            >
                              {item.payStatus === 10 ? "✓ 已支付" : "待支付"}
                            </div>
                          )}
                        </div>
                        {/* {item.deviceName && (
                          <div
                            style={{
                              fontSize: "0.85rem",
                              color: "#666",
                              marginTop: "0.5rem",
                            }}
                          >
                            设备：{item.deviceName}
                          </div>
                        )} */}
                        {(item.deviceId || item.remark) && (
                          <div
                            style={{
                              marginTop: "0.75rem",
                              paddingTop: "0.75rem",
                              borderTop: "1px solid #f0f0f0",
                            }}
                          >
                            {item.deviceId && (
                              <div
                                style={{
                                  fontSize: "0.85rem",
                                  color: "#666",
                                  marginBottom: item.remark ? "0.5rem" : "0",
                                }}
                              >
                                <span style={{ color: "#999" }}>商户ID：</span>
                                {item.deviceId}
                              </div>
                            )}
                            {item.remark && (
                              <div
                                style={{
                                  fontSize: "0.85rem",
                                  color: "#666",
                                }}
                              >
                                <span style={{ color: "#999" }}>备注：</span>
                                {item.remark}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                );
              } else {
                return (
                  <div
                    style={{
                      marginTop: "1rem",
                      padding: "1rem",
                      textAlign: "center",
                      color: "#999",
                      fontSize: "0.9rem",
                    }}
                  >
                    暂无支付记录
                  </div>
                );
              }
            })()}
          </div>
        )}

        {/* 支付成功提示 */}
        {paymentStatus === "success" && (
          <div className="payment-info">
            <div
              style={{
                marginTop: "0.5rem",
                fontSize: "1rem",
                color: "#51cf66",
                fontWeight: 500,
                textAlign: "center",
                padding: "1rem",
              }}
            >
              ✓ 支付成功！
            </div>
          </div>
        )}

        {showDebugTools && (
          <div className="payment-info">
            <h2>用户ID</h2>
            <div className="product-details">
              <p className="product-name">当前ID</p>
              <p className="product-price" style={{ fontSize: "1.2rem" }}>
                {initialDeviceId || "未获取到ID"}
              </p>
            </div>
            <div
              style={{
                marginTop: "0.75rem",
                display: "flex",
                gap: "0.5rem",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="pay-button secondary"
                style={{
                  width: "auto",
                  padding: "10px 14px",
                  fontSize: "0.95rem",
                }}
                onClick={() => {
                  // 清除所有缓存
                  if (initialDeviceId) {
                    localStorage.removeItem(`${initialDeviceId}_paid`);
                  }
                  clearAuthInfo();
                  localStorage.removeItem(LOCAL_DEVICE_KEY);

                  // 重置状态
                  setHasPaidFlag(false);
                  setLoginResp(null);
                  setPaymentStatus("idle");
                  setVoiceDetail(null);
                }}
              >
                清除所有缓存
              </button>
              {hasPaidFlag && (
                <span
                  style={{
                    alignSelf: "center",
                    color: "#51cf66",
                    fontSize: "0.95rem",
                  }}
                >
                  当前已标记为已支付
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default PayOnline;
