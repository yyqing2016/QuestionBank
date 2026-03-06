import { useState, useEffect, useRef } from "react";
import { initWeChat, payWithWeChat, playAudio } from "../utils/wechat";
import { API_BASE } from "../config/api";
import "../styles/WeChatPayment.css";

const LOCAL_DEVICE_KEY = "initialDeviceId";

function WeChatPayment() {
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
  const [voiceDetail, setVoiceDetail] = useState(null);
  const [showDebugTools, setShowDebugTools] = useState(false); // 是否显示调试工具
  const [currentPosition, setCurrentPosition] = useState(null); // 当前用户位置
  const [locationWatchId, setLocationWatchId] = useState(null); // watchPosition 的 watchId
  const [showLocationPrompt, setShowLocationPrompt] = useState(false); // 是否显示位置提示框
  const [matchedVoices, setMatchedVoices] = useState([]); // 匹配到的语音列表（支持多个重叠范围）
  const currentPromptingVoiceKeysRef = useRef(new Set()); // 当前正在显示提示框的语音keys集合，避免重复弹出
  const isPromptShowingRef = useRef(false); // 是否正在显示提示框（使用ref避免闭包问题）
  const locationWatchIdRef = useRef(null); // watchPosition 的 watchId（使用ref避免闭包问题）
  const locationTimeoutRef = useRef(null); // setTimeout 的 timeoutId（用于清理）
  const audioRef = useRef(null);
  const playingAudioRefs = useRef([]); // 跟踪所有正在播放的 audio 元素

  // 特殊规则：id 为 84 的设备语音免费，无需支付
  const isFreeDevice = initialDeviceId === "84";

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
              localStorage.setItem(
                "expiresTime",
                String(currentTime + 30 * 60 * 1000),
              );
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
    // 获取当前页面的完整路径和参数，去掉 del、refresh 等临时参数，避免授权回调带上这些参数
    const urlObj = new URL(window.location.href.split("#")[0]);
    urlObj.searchParams.delete("del");
    urlObj.searchParams.delete("refresh");
    const redirectUri = urlObj.toString();
    setAuthLoading(true);
    setError("");

    try {
      const url = `${API_BASE}member/auth/fwh-redirect?redirectUri=${encodeURIComponent(
        redirectUri,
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

  // 暂停所有正在播放的音频（除了指定的 audio 元素）
  const pauseAllOtherAudios = (currentAudio) => {
    // 暂停所有 DOM 中的 audio 元素
    const allAudios = document.querySelectorAll("audio");
    allAudios.forEach((audio) => {
      if (audio !== currentAudio && !audio.paused) {
        audio.pause();
      }
    });

    // 暂停所有通过 new Audio() 创建的音频对象
    playingAudioRefs.current.forEach((audio) => {
      if (audio !== currentAudio && !audio.paused) {
        audio.pause();
      }
    });
  };

  // 播放音频函数
  const handlePlayAudio = (voiceUrl) => {
    // 先暂停所有其他正在播放的音频
    pauseAllOtherAudios(null);

    // 如果有voiceUrl，播放该语音
    if (voiceUrl) {
      const audio = new Audio(voiceUrl);
      // 将新创建的 audio 对象添加到跟踪列表
      playingAudioRefs.current.push(audio);

      // 当音频播放结束时，从跟踪列表中移除
      audio.addEventListener("ended", () => {
        playingAudioRefs.current = playingAudioRefs.current.filter(
          (a) => a !== audio,
        );
      });

      audio.play().catch((err) => {
        // 如果播放失败，使用Web Audio API作为备选方案
        playAudio();
      });
      return;
    }

    // 如果没有voiceUrl，使用audio元素或Web Audio API
    if (audioRef.current) {
      pauseAllOtherAudios(audioRef.current);
      audioRef.current.play().catch((err) => {
        // 如果播放失败，使用Web Audio API作为备选方案
        playAudio();
      });
    } else {
      // 如果没有audio元素，直接使用Web Audio API
      playAudio();
    }
  };

  // 计算两点之间的距离（米）- 使用 Haversine 公式
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371000; // 地球半径（米）
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // 检查用户是否在语音范围内，并返回距离（米）；不在范围内返回 null
  const getDistanceIfInRange = (userLat, userLon, voice) => {
    if (
      voice.latitude == null ||
      voice.longitude == null ||
      voice.allowableDistance == null
    ) {
      return null;
    }
    const distance = calculateDistance(
      userLat,
      userLon,
      voice.latitude,
      voice.longitude,
    );
    const radius = voice.allowableDistance / 2;
    return distance <= radius ? distance : null;
  };

  // 检查用户是否在语音范围内（兼容原有调用）
  const checkVoiceRange = (userLat, userLon, voice) => {
    return getDistanceIfInRange(userLat, userLon, voice) !== null;
  };

  // 语音唯一键（id 可能缺失，用 voiceUrl/index 兜底）
  const getVoiceKey = (v, i) => v.id ?? v.voiceUrl ?? `voice-${i}`;

  // 根据当前位置在 voiceList 中找所有在范围内的语音（去重同经纬度、按距离+sort排序）
  // 返回 [{ voice, key, distance }] 数组，如果没有则返回空数组
  const findAllVoicesInRange = (latitude, longitude, voiceList) => {
    if (!Array.isArray(voiceList) || voiceList.length === 0) return [];
    const inRange = [];
    const seenLocations = new Set();
    for (let i = 0; i < voiceList.length; i++) {
      const v = voiceList[i];
      if (v.latitude == null || v.longitude == null) continue;
      const locationKey = `${Number(v.latitude).toFixed(6)},${Number(v.longitude).toFixed(6)}`;
      if (seenLocations.has(locationKey)) continue;
      const d = getDistanceIfInRange(latitude, longitude, v);
      if (d != null) {
        seenLocations.add(locationKey);
        inRange.push({
          voice: v,
          distance: d,
          key: getVoiceKey(v, i),
          index: i,
        });
      }
    }
    if (inRange.length === 0) return [];
    inRange.sort((a, b) => {
      const dist = a.distance - b.distance;
      if (dist !== 0) return dist;
      return (a.voice.sort ?? 0) - (b.voice.sort ?? 0);
    });
    return inRange;
  };

  // 兼容旧代码：返回第一个最佳匹配（用于单语音场景）
  const findBestVoiceInRange = (latitude, longitude, voiceList) => {
    const all = findAllVoicesInRange(latitude, longitude, voiceList);
    if (all.length === 0) return null;
    return { voice: all[0].voice, key: all[0].key };
  };

  // 获取第一个可用的语音URL（支持voiceList数组或单个voiceUrl）
  const getVoiceUrl = () => {
    if (!voiceDetail?.data) return null;

    // 优先使用 voiceList 数组
    if (
      voiceDetail.data.voiceList &&
      Array.isArray(voiceDetail.data.voiceList) &&
      voiceDetail.data.voiceList.length > 0
    ) {
      // 按 sort 排序，取第一个
      const sortedList = [...voiceDetail.data.voiceList].sort(
        (a, b) => (a.sort || 0) - (b.sort || 0),
      );
      return sortedList[0]?.voiceUrl || null;
    }

    // 兼容单个 voiceUrl
    return voiceDetail.data.voiceUrl || null;
  };

  // 检查 accessToken 是否过期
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
        return isExpired;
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
        return isExpired;
      } catch (e) {
        // 解析失败，视为过期
        return true;
      }
    }

    // 既没有 expiresTime 也没有 tokenCreateTime，视为过期
    return true;
  };

  // 刷新 accessToken
  const refreshAccessToken = async () => {
    const refreshToken = localStorage.getItem("refreshToken");
    if (!refreshToken) {
      throw new Error("没有 refreshToken，需要重新授权");
    }

    try {
      const response = await fetch(`${API_BASE}member/auth/refresh-token`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        throw new Error(`刷新 token 请求失败: ${response.status}`);
      }

      const result = await response.json();

      if (result.code === 0 || result.code === "0") {
        if (result.data) {
          const {
            accessToken,
            refreshToken: newRefreshToken,
            expiresTime,
          } = result.data || {};

          if (accessToken) {
            localStorage.setItem("accessToken", accessToken);
            const currentTime = Date.now();
            localStorage.setItem("tokenCreateTime", String(currentTime));

            // 保存新的 refreshToken（如果有）
            if (newRefreshToken) {
              localStorage.setItem("refreshToken", newRefreshToken);
            }

            // 处理过期时间
            if (expiresTime) {
              const expiresValue = parseInt(expiresTime, 10);
              let expiresTimestamp;

              if (expiresValue < 10000000000) {
                if (expiresValue < 86400) {
                  expiresTimestamp = currentTime + expiresValue * 1000;
                } else {
                  expiresTimestamp = expiresValue * 1000;
                }
              } else if (expiresValue < 1000000000000) {
                expiresTimestamp = expiresValue * 1000;
              } else {
                expiresTimestamp = expiresValue;
              }

              if (expiresTimestamp <= currentTime) {
                expiresTimestamp = currentTime + 30 * 60 * 1000;
              }

              localStorage.setItem("expiresTime", String(expiresTimestamp));
            } else {
              localStorage.setItem(
                "expiresTime",
                String(currentTime + 30 * 60 * 1000),
              );
            }

            return accessToken;
          } else {
            throw new Error("刷新 token 成功但未返回新的 accessToken");
          }
        } else {
          throw new Error("刷新 token 返回数据格式错误");
        }
      } else {
        throw new Error(result.msg || result.message || "刷新 token 失败");
      }
    } catch (err) {
      console.error("Refresh token error:", err);
      throw err;
    }
  };

  // 播放按钮点击，控制权限：已支付或当前设备免费直接播，否则触发支付流程
  const handlePlayButtonClick = async () => {
    const voiceUrl = getVoiceUrl();
    // 优先使用 initialDeviceId（来自 URL），避免缓存冲突
    const deviceId = initialDeviceId || "";

    // 支付状态仅从缓存读取，与 voice-detail 无关
    const isPaid = hasPaidFlag;
    const canPlayWithoutPay = isPaid || isFreeDevice;

    // 如果已支付或当前设备配置为免费，直接播放
    if (canPlayWithoutPay) {
      if (voiceUrl) {
        handlePlayAudio(voiceUrl);
        return;
      }
      // 如果没有voiceUrl，尝试刷新一次详情
      try {
        if (deviceId) {
          const detailUrl = `${API_BASE}iot/voice/voice-detail?deviceId=${deviceId}`;
          const detailResp = await fetch(detailUrl, {
            method: "GET",
            headers: { "Content-Type": "application/json" },
          });
          if (detailResp.ok) {
            const detailData = await detailResp.json();
            if (detailData?.code === 0 && detailData?.data) {
              setVoiceDetail(detailData);
              // 重新获取voiceUrl
              const newVoiceUrl =
                detailData.data.voiceList?.[0]?.voiceUrl ||
                detailData.data.voiceUrl;
              if (newVoiceUrl) {
                handlePlayAudio(newVoiceUrl);
                return;
              }
            }
          }
        }
      } catch (err) {
        // 刷新失败，忽略
      }
      // fallback
      handlePlayAudio();
      return;
    }

    // 未支付，需要先授权、下单、支付
    const cachedOpenId = localStorage.getItem("openid") || "";
    const accessToken = localStorage.getItem("accessToken") || "";

    // 如果尚未登录，先授权
    if (!cachedOpenId || !accessToken) {
      // 尚未登录，先授权
      handleAuthRedirect();
      return;
    }

    // 已授权，调用支付流程
    handlePayment();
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
    // 清除所有缓存的函数
    const clearAllCache = () => {
      try {
        // 清除所有已知的缓存项
        localStorage.removeItem("loginResp");
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("expiresTime");
        localStorage.removeItem("tokenCreateTime");
        localStorage.removeItem("openid");
        localStorage.removeItem(LOCAL_DEVICE_KEY);

        // 清除所有 deviceId 的支付标记（遍历 localStorage）
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.endsWith("_paid")) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach((key) => localStorage.removeItem(key));

        // 重置状态
        setHasPaidFlag(false);
        setLoginResp(null);
        setVoiceDetail(null);
        setInitialDeviceId("");
      } catch (e) {
        console.error("清除缓存失败:", e);
      }
    };

    // 进入页面时获取 URL 中的 id，并缓存
    const cacheIdFromUrl = () => {
      try {
        const url = new URL(window.location.href);
        const refresh = url.searchParams.get("refresh");
        const del = url.searchParams.get("del");
        const id = url.searchParams.get("id");
        const vconsole = url.searchParams.get("vconsole");

        // 如果 URL 中有 refresh 参数，删除该参数后强制刷新页面（确保拿到最新代码）
        if (refresh) {
          url.searchParams.delete("refresh");
          try {
            // 记录当前 URL（不含 refresh/del 参数）为“刚刷新过”，避免无限循环
            const urlWithoutParams =
              url.toString().split("?")[0] + (id ? `?id=${id}` : "");
            sessionStorage.setItem(
              "_payment_just_refreshed_url",
              urlWithoutParams,
            );
          } catch (e) {}
          // 先更新 URL（去掉 refresh 参数），然后强制刷新以获取最新代码
          window.history.replaceState({}, "", url.toString());
          window.location.reload();
          return;
        }

        // 每次进入页面都强制刷新代码（除非刚刚刷新过），确保获取最新代码
        // 使用完整的 URL（不含 refresh/del 参数）作为标记，避免换 id 后仍是旧代码
        try {
          const currentUrlWithoutParams =
            url.toString().split("?")[0] + (id ? `?id=${id}` : "");
          const justRefreshedUrl = sessionStorage.getItem(
            "_payment_just_refreshed_url",
          );
          if (justRefreshedUrl === currentUrlWithoutParams) {
            // 当前 URL 刚刷新过，清除标记并继续
            sessionStorage.removeItem("_payment_just_refreshed_url");
          } else {
            // 当前 URL 未刷新过，加 refresh=1 强制刷新
            url.searchParams.set("refresh", "1");
            window.location.href = url.toString();
            return;
          }
        } catch (e) {
          // 如果 sessionStorage 出错，也强制刷新以确保获取最新代码
          url.searchParams.set("refresh", "1");
          window.location.href = url.toString();
          return;
        }

        // 如果 URL 中有 del 参数，清除所有缓存并强制刷新
        if (del) {
          clearAllCache();
          // 只删除 del 参数，保留其他所有 URL 参数
          url.searchParams.delete("del");
          // 构建新的 URL（保留所有其他参数）
          const newUrl = url.toString();
          // 强制刷新页面，确保所有状态都被重置，URL 中已不包含 del 参数
          window.location.href = newUrl;
          return;
        }

        // 检查是否显示调试工具
        if (vconsole === "1") {
          setShowDebugTools(true);
        }

        if (id) {
          // 优先使用 URL 中的 id，避免缓存冲突
          // 只在 URL 有 id 时才更新缓存（用于调试工具等场景）
          localStorage.setItem(LOCAL_DEVICE_KEY, id);
          setInitialDeviceId(id); // 保存最开始从URL获取的id，用于deviceId
          setHasPaidFlag(localStorage.getItem(`${id}_paid`) === "1");
        } else {
          // 如果 URL 没有携带 id，不读取缓存（避免不同 deviceId 之间的冲突）
          // 如果确实需要从缓存读取，应该确保当前页面确实对应该 deviceId
          // 这里改为不自动读取，避免缓存冲突
          setInitialDeviceId("");
          setHasPaidFlag(false);
        }
      } catch (e) {
        // 解析失败，忽略
      }
    };

    cacheIdFromUrl();

    // 进入页面后延迟 2 秒打印已支付过的 id（从缓存读取）
    const paidIdsTimer = setTimeout(() => {
      try {
        const paidIds = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (
            key &&
            key.endsWith("_paid") &&
            localStorage.getItem(key) === "1"
          ) {
            paidIds.push(key.replace(/_paid$/, ""));
          }
        }
        console.log("已支付过的 id:", paidIds.length > 0 ? paidIds : "无");
      } catch (e) {
        // 忽略
      }
    }, 2000);

    // 检查微信授权回调参数和自动授权
    const checkWeChatAuthAndAutoAuth = async () => {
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

        // 如果是授权回调，执行登录流程
        if (code && state) {
          await handleWeChatLogin(code, state);
          // 授权回调已处理，不需要再检查授权
          return;
        }

        // 如果不是授权回调，检查是否有授权信息
        const cachedOpenId = localStorage.getItem("openid") || "";
        const accessToken = localStorage.getItem("accessToken") || "";

        // 如果没有授权信息，自动触发授权
        if (!cachedOpenId || !accessToken) {
          handleAuthRedirect();
        }
      } catch (e) {
        // 检查失败，忽略
        console.error("检查授权失败:", e);
      }
    };

    // 执行授权检查和自动授权
    checkWeChatAuthAndAutoAuth();

    // 初始化微信JSAPI
    const init = async () => {
      try {
        const currentUrl = window.location.href.split("#")[0];
        const requestUrl = `${API_BASE}member/auth/create-weixin-jsapi-signature?url=${encodeURIComponent(
          currentUrl,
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

    return () => clearTimeout(paidIdsTimer);
  }, []);

  // 页面进入时立即获取语音详情（在initialDeviceId设置后调用）
  useEffect(() => {
    const fetchVoiceDetail = async () => {
      try {
        // 只使用 initialDeviceId（来自 URL），避免缓存冲突
        const deviceId = initialDeviceId || "";
        if (!deviceId) {
          return;
        }
        // 页面进入时立即调用 voice-detail 接口获取语音详情（voiceList 等，不包含 paid；支付状态仅从缓存读取）
        const url = `${API_BASE}iot/voice/voice-detail?deviceId=${deviceId}`;
        const response = await fetch(url, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });

        if (!response.ok) {
          throw new Error(`获取语音详情失败: ${response.status}`);
        }

        const data = await response.json();
        setVoiceDetail(data);
        console.log(data);

        // 支付状态仅从缓存读取，voice-detail 不返回 paid，不在此处更新支付状态
      } catch (err) {
        // 获取失败，忽略
        console.error("获取语音详情失败:", err);
      }
    };

    if (initialDeviceId) {
      fetchVoiceDetail();
    }
  }, [initialDeviceId]);

  // 监听位置变化，检查是否在语音范围内
  useEffect(() => {
    // 检查是否在 HTTPS 环境下（localhost 也允许）
    const isSecureContext =
      window.isSecureContext ||
      window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";

    if (!isSecureContext) {
      console.warn("定位功能需要在 HTTPS 环境下使用，或使用 localhost 访问");
      return;
    }

    if (!navigator.geolocation) {
      console.warn("您的浏览器不支持地理定位功能");
      return;
    }

    // 如果没有语音详情，不启动监听
    if (
      !voiceDetail?.data?.voiceList ||
      voiceDetail.data.voiceList.length === 0
    ) {
      return;
    }

    // 只有支付完成或当前设备免费时才启动位置监听（支付状态仅从缓存读取）
    if (!hasPaidFlag && !isFreeDevice) {
      return; // 未支付且非免费，不启动位置监听
    }

    // 当语音详情更新时，重置当前提示的语音
    currentPromptingVoiceKeysRef.current.clear();

    // 延迟启动位置监听，避免与支付完成后的 getCurrentPosition 冲突
    // 延迟 500ms，给支付完成后的位置检查足够时间完成
    locationTimeoutRef.current = setTimeout(() => {
      const watchId = navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setCurrentPosition({ latitude, longitude });

          // 如果当前正在显示提示框，不重复弹出（双重检查）
          if (isPromptShowingRef.current) {
            return;
          }

          const voiceList = voiceDetail.data.voiceList || [];
          const allInRange = findAllVoicesInRange(
            latitude,
            longitude,
            voiceList,
          );

          if (allInRange.length === 0) {
            currentPromptingVoiceKeysRef.current.clear();
            return;
          }

          // 检查是否有新的语音（不在已提示的集合中）
          const newVoices = allInRange.filter(
            (item) => !currentPromptingVoiceKeysRef.current.has(item.key),
          );

          // 若当前有已提示的语音，检查是否仍在这些语音范围内
          if (currentPromptingVoiceKeysRef.current.size > 0) {
            const stillInAny = allInRange.some((item) =>
              currentPromptingVoiceKeysRef.current.has(item.key),
            );
            if (stillInAny && newVoices.length === 0) {
              // 仍在已提示的语音范围内，且没有新的语音，不弹窗
              return;
            }
            // 如果离开了所有已提示的语音范围，清除标记
            if (!stillInAny) {
              currentPromptingVoiceKeysRef.current.clear();
            }
          }

          if (isPromptShowingRef.current) return;

          // 更新已提示的语音keys集合（包含所有在范围内的语音）
          allInRange.forEach((item) => {
            currentPromptingVoiceKeysRef.current.add(item.key);
          });

          isPromptShowingRef.current = true;
          setMatchedVoices(allInRange.map((item) => item.voice));
          setShowLocationPrompt(true);
        },
        (error) => {
          console.error("位置监听失败:", error);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0, // 不缓存，位置变化后尽快拿到新坐标，进入新区间即可提示
        },
      );

      locationWatchIdRef.current = watchId;
      setLocationWatchId(watchId);
    }, 500);

    // 清理函数：停止监听和定时器
    return () => {
      if (locationTimeoutRef.current !== null) {
        clearTimeout(locationTimeoutRef.current);
        locationTimeoutRef.current = null;
      }
      if (locationWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(locationWatchIdRef.current);
        locationWatchIdRef.current = null;
      }
    };
  }, [voiceDetail, hasPaidFlag]);

  // 处理位置提示框确认（选择某个语音播放）
  const handleLocationPromptConfirm = (selectedVoice) => {
    if (selectedVoice && selectedVoice.voiceUrl) {
      handlePlayAudio(selectedVoice.voiceUrl);
    }
    setShowLocationPrompt(false);
    setMatchedVoices([]);
    isPromptShowingRef.current = false;
    // 清除当前提示的语音标记，允许再次提示（如果用户离开后又回来，或更换到其他区间）
    currentPromptingVoiceKeysRef.current.clear();
  };

  // 处理位置提示框取消
  const handleLocationPromptCancel = () => {
    setShowLocationPrompt(false);
    setMatchedVoices([]);
    isPromptShowingRef.current = false;
    // 清除当前提示的语音标记，允许再次提示（如果用户离开后又回来，或更换到其他区间）
    currentPromptingVoiceKeysRef.current.clear();
  };

  const handlePayment = async (retryAfterRefresh = false) => {
    // 如果第一个参数是事件对象（React onClick 传递的），则忽略它，使用默认值 false
    // 检查是否是 React 事件对象：有 nativeEvent 或 type 属性且不是布尔值
    if (
      retryAfterRefresh &&
      typeof retryAfterRefresh === 'object' &&
      (retryAfterRefresh.nativeEvent || retryAfterRefresh.type === 'click')
    ) {
      retryAfterRefresh = false;
    }
    // 确保 retryAfterRefresh 是布尔值
    retryAfterRefresh = retryAfterRefresh === true;
    console.log("handlePayment 调用，retryAfterRefresh:", retryAfterRefresh);
    // 防止重复点击：如果正在支付中，直接返回
    if (loading || paymentStatus === "paying") {
      return;
    }

    // 检查授权信息，如果没有则先授权
    let cachedOpenId = localStorage.getItem("openid") || "";
    let accessToken = localStorage.getItem("accessToken") || "";

    if (!cachedOpenId || !accessToken) {
      // 尚未登录，先授权
      handleAuthRedirect();
      return;
    }

    // 检查 token 是否过期，如果过期则尝试刷新
    if (!retryAfterRefresh && checkAccessTokenExpired()) {
      try {
        accessToken = await refreshAccessToken();
        // 刷新成功，使用新 token 继续
      } catch (refreshError) {
        // 刷新失败，清除认证信息并重新授权
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("expiresTime");
        localStorage.removeItem("tokenCreateTime");
        localStorage.removeItem("openid");
        handleAuthRedirect();
        return;
      }
    }

    setLoading(true);
    setError("");
    setPaymentStatus("paying");
    setVoicePayResp(null);
    setPayReq(null);
    setPayResp(null);

    try {
      // 使用页面最开始从URL获取的id作为deviceId（不使用授权后的userId）
      const deviceId = initialDeviceId ? Number(initialDeviceId) : 0;

      const payload = {
        deviceId: deviceId,
        openid: cachedOpenId,
      };
      setVoicePayReq(payload);

      // 使用最新的 token（可能已经刷新过）
      const currentToken = localStorage.getItem("accessToken") || accessToken;

      // 调用后端下单接口
      const orderResp = await fetch(`${API_BASE}iot/voice/create-voice-pay`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${currentToken}`,
        },
        body: JSON.stringify(payload),
      });

      // 如果返回 401 或 403，尝试刷新 token 并重试
      if (orderResp.status === 401 || orderResp.status === 403) {
        // 如果已经重试过，说明刷新失败，清除认证信息并重新授权
        if (retryAfterRefresh) {
          localStorage.removeItem("accessToken");
          localStorage.removeItem("refreshToken");
          localStorage.removeItem("expiresTime");
          localStorage.removeItem("tokenCreateTime");
          localStorage.removeItem("openid");
          setLoading(false);
          setPaymentStatus("idle");
          handleAuthRedirect();
          return;
        }

        // 尝试刷新 token
        try {
          await refreshAccessToken();
          // 刷新成功，使用新 token 重试请求
          return handlePayment(true);
        } catch (refreshError) {
          // 刷新失败，清除认证信息并重新授权
          localStorage.removeItem("accessToken");
          localStorage.removeItem("refreshToken");
          localStorage.removeItem("expiresTime");
          localStorage.removeItem("tokenCreateTime");
          localStorage.removeItem("openid");
          setLoading(false);
          setPaymentStatus("idle");
          handleAuthRedirect();
          return;
        }
      }

      // 先尝试解析响应，即使 HTTP 状态码不是 200，也可能包含错误信息
      let orderData;
      try {
        orderData = await orderResp.json();
        console.log("orderData111", orderData);
        setVoicePayResp(orderData);
        console.log("orderData222", orderData);
        
        // 调试日志：检查各个条件
        console.log("调试条件检查:", {
          orderData: !!orderData,
          code: orderData?.code,
          codeType: typeof orderData?.code,
          codeIs500: orderData?.code === 500,
          codeIsString500: orderData?.code === "500",
          retryAfterRefresh: retryAfterRefresh,
          notRetryAfterRefresh: !retryAfterRefresh
        });
        
        // 立即检查 code === 500 的情况（此时只有 msg，没有 data），优先于 HTTP 状态码检查
        // 因为 code 500 需要按 token 过期处理，刷新 token 并重试
        // 只重试一次，避免无限循环
        if (
          orderData &&
          (orderData.code === 500 || orderData.code === "500") &&
          !retryAfterRefresh
        ) {
          console.log("检测到 code 500，开始刷新 token", orderData);
          // code 500 按照 token 过期处理，尝试刷新 token 并重试
          try {
            await refreshAccessToken();
            console.log("token 刷新成功，重试支付请求");
            // 刷新成功，使用新 token 重试请求（只重试一次）
            return handlePayment(true);
          } catch (refreshError) {
            console.log("token 刷新失败", refreshError);
            // 刷新失败，清除认证信息并重新授权
            localStorage.removeItem("accessToken");
            localStorage.removeItem("refreshToken");
            localStorage.removeItem("expiresTime");
            localStorage.removeItem("tokenCreateTime");
            localStorage.removeItem("openid");
            setLoading(false);
            setPaymentStatus("idle");
            handleAuthRedirect();
            return;
          }
        }
        
        // 如果重试后还是 code 500，说明不是 token 问题，直接显示错误
        if (
          orderData &&
          (orderData.code === 500 || orderData.code === "500") &&
          retryAfterRefresh
        ) {
          console.log("重试后仍返回 code 500，显示错误信息");
          const errorMessage =
            orderData?.message ||
            orderData?.msg ||
            `下单失败（错误码: ${orderData?.code || "未知"}）`;
          setLoading(false);
          setPaymentStatus("failed");
          setError(errorMessage);
          return;
        }
      } catch (parseError) {
        console.log("parseError", parseError);
        // JSON 解析失败，使用 HTTP 状态码作为错误信息
        if (!orderResp.ok) {
        console.log("!orderResp.ok", orderResp.ok);
          throw new Error(`下单请求失败: HTTP ${orderResp.status}`);
        }
        console.log("throw new Error");
        throw new Error("下单返回数据解析失败");
      }

      // 如果 HTTP 状态码不是 200，但能解析 JSON，优先使用业务错误信息
      if (!orderResp.ok) {
        const errorMessage =
          orderData?.message ||
          orderData?.msg ||
          `下单请求失败: HTTP ${orderResp.status}`;
        throw new Error(errorMessage);
      }

      // 检查其他错误情况（code 不为 0 或没有 data）
      if (!orderData || orderData.code !== 0 || !orderData.data) {
        // 其他错误码或已经重试过，显示详细的错误信息
        const errorMessage =
          orderData?.message ||
          orderData?.msg ||
          `下单失败（错误码: ${orderData?.code || "未知"}）`;
        throw new Error(errorMessage);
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
          // 设置支付完成标记，允许直接播放
          if (initialDeviceId) {
            localStorage.setItem(`${initialDeviceId}_paid`, "1");
            setHasPaidFlag(true);
          }

          // 支付成功后，重新获取语音详情以获取voiceList
          try {
            // 只使用 initialDeviceId（来自 URL），避免缓存冲突
            const deviceId = initialDeviceId || "";
            if (deviceId) {
              const detailUrl = `${API_BASE}iot/voice/voice-detail?deviceId=${deviceId}`;
              const detailResp = await fetch(detailUrl, {
                method: "GET",
                headers: {
                  "Content-Type": "application/json",
                },
              });

              if (detailResp.ok) {
                const detailData = await detailResp.json();
                if (detailData?.code === 0 && detailData?.data) {
                  setVoiceDetail(detailData);
                  // 支付状态仅从缓存读取，支付成功时已在 onSuccess 中设置 hasPaidFlag 和 localStorage
                  const voiceList = detailData.data.voiceList || [];
                  const voiceUrl =
                    detailData.data.voiceList?.[0]?.voiceUrl ||
                    detailData.data.voiceUrl;

                  // 支付完成：检查是否在语音播放范围内
                  const runLocationCheck = () => {
                    const ok =
                      window.isSecureContext ||
                      window.location.protocol === "https:" ||
                      window.location.hostname === "localhost" ||
                      window.location.hostname === "127.0.0.1";
                    if (!ok || !navigator.geolocation) {
                      if (voiceUrl) handlePlayAudio(voiceUrl);
                      else handlePlayAudio();
                      return;
                    }
                    // 先设置标记，防止 watchPosition 同时触发导致重复弹窗
                    isPromptShowingRef.current = true;
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        const { latitude, longitude } = pos.coords;
                        setCurrentPosition({ latitude, longitude });
                        const allInRange = findAllVoicesInRange(
                          latitude,
                          longitude,
                          voiceList,
                        );
                        if (allInRange.length > 0) {
                          allInRange.forEach((item) => {
                            currentPromptingVoiceKeysRef.current.add(item.key);
                          });
                          setMatchedVoices(
                            allInRange.map((item) => item.voice),
                          );
                          setShowLocationPrompt(true);
                          return;
                        }
                        // 不在范围内，重置标记并播放第一个语音
                        isPromptShowingRef.current = false;
                        if (voiceUrl) handlePlayAudio(voiceUrl);
                        else handlePlayAudio();
                      },
                      () => {
                        // 定位失败，重置标记并播放第一个语音
                        isPromptShowingRef.current = false;
                        if (voiceUrl) handlePlayAudio(voiceUrl);
                        else handlePlayAudio();
                      },
                      {
                        enableHighAccuracy: true,
                        timeout: 10000,
                        maximumAge: 0,
                      },
                    );
                  };

                  if (
                    voiceList.length === 0 ||
                    !voiceList.some(
                      (v) =>
                        v.latitude != null &&
                        v.longitude != null &&
                        v.allowableDistance != null,
                    )
                  ) {
                    if (voiceUrl) handlePlayAudio(voiceUrl);
                    else handlePlayAudio();
                  } else {
                    runLocationCheck();
                  }
                } else {
                  handlePlayAudio();
                }
              } else {
                handlePlayAudio();
              }
            } else {
              handlePlayAudio();
            }
          } catch (err) {
            handlePlayAudio();
          }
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
      // 确保错误时也重置状态，避免按钮一直处于 disabled 状态
      setPaymentStatus("failed");
      setLoading(false);
      setError(err.message || "支付过程中发生错误");
      // 清除请求相关状态
      setVoicePayResp(null);
      setPayReq(null);
      setPayResp(null);
    }
  };

  return (
    <div className="wechat-payment">
      <div className="payment-card">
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
                  alt={voiceDetail.data.deviceName}
                  style={{ maxWidth: "100%", borderRadius: "8px" }}
                />
              </div>
            )}
            {(getVoiceUrl() ||
              (voiceDetail.data.voiceList &&
                voiceDetail.data.voiceList.length > 0)) && (
              <div style={{ marginTop: "0.75rem" }}>
                <div
                  style={{
                    fontSize: "0.95rem",
                    color: "#333",
                    marginBottom: "0.35rem",
                  }}
                >
                  语音
                  {voiceDetail.data.voiceList &&
                    voiceDetail.data.voiceList.length > 1 && (
                      <span
                        style={{
                          fontSize: "0.85rem",
                          color: "#999",
                          marginLeft: "0.5rem",
                        }}
                      >
                        ({voiceDetail.data.voiceList.length}个)
                      </span>
                    )}
                </div>

                {/* 显示语音列表 */}
                {voiceDetail.data.voiceList &&
                Array.isArray(voiceDetail.data.voiceList) &&
                voiceDetail.data.voiceList.length > 0 ? (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.75rem",
                    }}
                  >
                    {voiceDetail.data.voiceList
                      .sort((a, b) => (a.sort || 0) - (b.sort || 0))
                      .map((voice, index) => (
                        <div
                          key={voice.id || index}
                          style={{
                            border: "1px solid #e0e0e0",
                            borderRadius: "8px",
                            padding: "0.75rem",
                            backgroundColor: "#f9f9f9",
                          }}
                        >
                          {/* 显示图片 */}
                          {voice.imageUrl && (
                            <div
                              style={{
                                marginBottom: "0.75rem",
                                borderRadius: "6px",
                                overflow: "hidden",
                              }}
                            >
                              <img
                                src={voice.imageUrl}
                                alt={voice.voiceName || `语音${index + 1}`}
                                style={{
                                  width: "100%",
                                  maxHeight: "200px",
                                  objectFit: "cover",
                                  display: "block",
                                }}
                                onError={(e) => {
                                  // 图片加载失败时隐藏
                                  e.target.style.display = "none";
                                }}
                              />
                            </div>
                          )}
                          {voice.voiceName && (
                            <div
                              style={{
                                fontSize: "0.9rem",
                                color: "#333",
                                marginBottom: "0.5rem",
                                fontWeight: 500,
                              }}
                            >
                              {voice.voiceName}
                            </div>
                          )}
                          <audio
                            controls
                            src={voice.voiceUrl}
                            style={{ width: "100%" }}
                            onPlay={(e) => {
                              // 未支付且当前设备不是免费，则阻止直接播放
                              if (!hasPaidFlag && !isFreeDevice) {
                                e.preventDefault();
                                e.target.pause();
                                handlePlayButtonClick();
                                return;
                              }
                              // 已支付：暂停其他所有正在播放的音频
                              pauseAllOtherAudios(e.target);
                            }}
                          />
                        </div>
                      ))}
                  </div>
                ) : (
                  // 兼容单个语音URL
                  getVoiceUrl() && (
                    <audio
                      controls
                      src={getVoiceUrl()}
                      style={{ width: "100%" }}
                      onPlay={(e) => {
                        // 未支付且当前设备不是免费，则阻止直接播放
                        if (!hasPaidFlag && !isFreeDevice) {
                          e.preventDefault();
                          e.target.pause();
                          handlePlayButtonClick();
                          return;
                        }
                        // 已支付：暂停其他所有正在播放的音频
                        pauseAllOtherAudios(e.target);
                      }}
                    />
                  )
                )}
              </div>
            )}
            {hasPaidFlag && (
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
        {/*         
        {!voiceDetail?.data && (
          <div className="payment-info">
            <h2>商品信息</h2>
            <div className="product-details">
              <p className="product-name">示例商品</p>
              <p className="product-price">¥0.01</p>
            </div>
          </div>
        )} */}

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
                  localStorage.removeItem("loginResp");
                  localStorage.removeItem("accessToken");
                  localStorage.removeItem("refreshToken");
                  localStorage.removeItem("expiresTime");
                  localStorage.removeItem("tokenCreateTime");
                  localStorage.removeItem("openid");
                  localStorage.removeItem(LOCAL_DEVICE_KEY);

                  // 重置状态
                  setHasPaidFlag(false);
                  setLoginResp(null);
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

        {/* 
        <div className="payment-status">
          {paymentStatus === "idle" && (
            <div className="status-idle">
              <p>点击下方按钮开始支付</p>
            </div>
          )}
          {paymentStatus === "paying" && (
            <div className="status-paying">
              <div className="spinner"></div>
              <p>正在支付中...</p>
            </div>
          )}
          {paymentStatus === "success" && (
            <div className="status-success">
              <div className="success-icon">✓</div>
              <p>支付成功！</p>
              <p className="success-note">语音正在播放...</p>
            </div>
          )}
          {paymentStatus === "failed" && (
            <div className="status-failed">
              <div className="error-icon">✗</div>
              <p>支付失败</p>
            </div>
          )}
        </div> */}

        {/* {error && <div className="error-message">{error}</div>}

        <button
          className="pay-button secondary"
          type="button"
          onClick={handleAuthRedirect}
          disabled={authLoading}
        >
          {authLoading ? "请求中..." : "微信登录"}
        </button>

        <button
          className="pay-button"
          onClick={handlePayment}
          disabled={loading || paymentStatus === "paying"}
        >
          {loading || paymentStatus === "paying" ? "支付中..." : "立即支付"}
        </button>

        {paymentStatus === "success" && (
          <button
            className="pay-button secondary"
            onClick={() => {
              setPaymentStatus("idle");
              setError("");
            }}
          >
            重新支付
          </button>
        )} */}
      </div>

      {/* 悬浮在底部的支付按钮（已支付或当前设备免费时不展示） */}
      {(getVoiceUrl() ||
        (voiceDetail?.data?.voiceList &&
          voiceDetail.data.voiceList.length > 0)) &&
        !hasPaidFlag &&
        !isFreeDevice && (
          <>
            {/* 底部背景遮罩层 */}
            <div className="floating-button-backdrop"></div>
            <button
              type="button"
              className="pay-button secondary floating-play-button"
              onClick={handlePayment}
              disabled={loading || paymentStatus === "paying"}
            >
              {loading || paymentStatus === "paying" ? "支付中..." : "立即支付"}
            </button>
          </>
        )}

      <audio ref={audioRef} preload="auto" style={{ display: "none" }}>
        <source src="/audio/success.mp3" type="audio/mpeg" />
        <source src="/audio/success.ogg" type="audio/ogg" />
      </audio>

      {/* 位置提示框 */}
      {showLocationPrompt && matchedVoices.length > 0 && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: "20px",
          }}
          onClick={handleLocationPromptCancel}
        >
          <div
            style={{
              backgroundColor: "#fff",
              borderRadius: "12px",
              padding: "24px",
              maxWidth: "500px",
              width: "100%",
              maxHeight: "80vh",
              overflowY: "auto",
              boxShadow: "0 4px 20px rgba(0, 0, 0, 0.15)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              style={{
                margin: "0 0 16px 0",
                fontSize: "1.2rem",
                color: "#333",
                fontWeight: 600,
              }}
            >
              位置提醒
            </h3>
            <p
              style={{
                margin: "0 0 20px 0",
                fontSize: "1rem",
                color: "#666",
                lineHeight: "1.6",
              }}
            >
              {matchedVoices.length === 1 ? (
                <>
                  当前在
                  {matchedVoices[0].voiceName ? (
                    <span style={{ fontWeight: 600, color: "#333" }}>
                      "{matchedVoices[0].voiceName}"
                    </span>
                  ) : (
                    <span style={{ fontWeight: 600, color: "#333" }}>
                      语音范围
                    </span>
                  )}
                  内，是否播放解说？
                </>
              ) : (
                <>
                  一天 当前在{" "}
                  <span style={{ fontWeight: 600, color: "#333" }}>
                    {matchedVoices.length} 个语音范围
                  </span>{" "}
                  的重叠区域内，请选择要播放的语音：
                </>
              )}
            </p>

            {/* 多个语音时显示列表 */}
            {matchedVoices.length > 1 && (
              <div
                style={{
                  marginBottom: "24px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  maxHeight: "300px",
                  overflowY: "auto",
                }}
              >
                {matchedVoices.map((voice, index) => (
                  <button
                    key={voice.id || voice.voiceUrl || index}
                    type="button"
                    onClick={() => handleLocationPromptConfirm(voice)}
                    style={{
                      padding: "16px",
                      fontSize: "0.95rem",
                      border: "1px solid #e0e0e0",
                      borderRadius: "8px",
                      backgroundColor: "#fff",
                      color: "#333",
                      cursor: "pointer",
                      textAlign: "left",
                      transition: "all 0.2s",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                    onMouseOver={(e) => {
                      e.target.style.backgroundColor = "#f5f5f5";
                      e.target.style.borderColor = "#07c160";
                    }}
                    onMouseOut={(e) => {
                      e.target.style.backgroundColor = "#fff";
                      e.target.style.borderColor = "#e0e0e0";
                    }}
                  >
                    {/* 显示图片 */}
                    {voice.imageUrl && (
                      <div
                        style={{
                          borderRadius: "6px",
                          overflow: "hidden",
                          marginBottom: "4px",
                        }}
                      >
                        <img
                          src={voice.imageUrl}
                          alt={voice.voiceName || `语音${index + 1}`}
                          style={{
                            width: "100%",
                            maxHeight: "120px",
                            objectFit: "cover",
                            display: "block",
                          }}
                          onError={(e) => {
                            // 图片加载失败时隐藏
                            e.target.style.display = "none";
                          }}
                        />
                      </div>
                    )}
                    {voice.voiceName && (
                      <span style={{ fontWeight: 600, color: "#333" }}>
                        {voice.voiceName}
                      </span>
                    )}
                    {!voice.voiceName && (
                      <span style={{ fontWeight: 600, color: "#333" }}>
                        语音 {index + 1}
                      </span>
                    )}
                    {voice.voiceUrl && (
                      <span style={{ fontSize: "0.85rem", color: "#999" }}>
                        点击播放
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div
              style={{
                display: "flex",
                gap: "12px",
                justifyContent: "flex-end",
              }}
            >
              <button
                type="button"
                onClick={handleLocationPromptCancel}
                style={{
                  padding: "10px 20px",
                  fontSize: "0.95rem",
                  border: "1px solid #e0e0e0",
                  borderRadius: "6px",
                  backgroundColor: "#fff",
                  color: "#666",
                  cursor: "pointer",
                  transition: "all 0.2s",
                }}
                onMouseOver={(e) => {
                  e.target.style.backgroundColor = "#f5f5f5";
                }}
                onMouseOut={(e) => {
                  e.target.style.backgroundColor = "#fff";
                }}
              >
                取消
              </button>
              {matchedVoices.length === 1 && (
                <button
                  type="button"
                  onClick={() => handleLocationPromptConfirm(matchedVoices[0])}
                  style={{
                    padding: "10px 20px",
                    fontSize: "0.95rem",
                    border: "none",
                    borderRadius: "6px",
                    backgroundColor: "#07c160",
                    color: "#fff",
                    cursor: "pointer",
                    fontWeight: 500,
                    transition: "all 0.2s",
                  }}
                  onMouseOver={(e) => {
                    e.target.style.backgroundColor = "#06ad56";
                  }}
                  onMouseOut={(e) => {
                    e.target.style.backgroundColor = "#07c160";
                  }}
                >
                  播放
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default WeChatPayment;
