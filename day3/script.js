// =========================================================
//  암호화폐 가격 변동 추적기
//  - Binance 24hr Ticker API를 1초마다 요청(GET)
//  - USDT 마켓만 표시
//  - 검색 / LocalStorage 관심항목 / 전체·관심 탭
// =========================================================

const API_URL = "https://api4.binance.com/api/v3/ticker/24hr";
const REFRESH_MS = 1000; // 1초
const STORAGE_KEY = "crypto-favorites";

// ---------- 상태(State) ----------
let coins = []; // API에서 받아 가공한 USDT 코인 목록
let favorites = loadFavorites(); // 관심항목 심볼 배열 (예: ["BTCUSDT"])
let currentTab = "all"; // "all" | "favorites"
let searchKeyword = ""; // 검색어
const prevPrices = {}; // 직전 가격 (가격 상승/하락 깜빡임 효과용)

// ---------- DOM 요소 ----------
const coinList = document.getElementById("coin-list");
const searchInput = document.getElementById("search-input");
const tabs = document.querySelectorAll(".tab");
const favCount = document.getElementById("fav-count");
const emptyMessage = document.getElementById("empty-message");
const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");

// =========================================================
// 1. LocalStorage: 관심항목 저장/불러오기
// =========================================================
function loadFavorites() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (e) {
    return [];
  }
}

function saveFavorites() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites));
}

function toggleFavorite(symbol) {
  if (favorites.includes(symbol)) {
    favorites = favorites.filter((s) => s !== symbol); // 이미 있으면 제거
  } else {
    favorites.push(symbol); // 없으면 추가
  }
  saveFavorites();
  render();
}

// =========================================================
// 2. API 요청 (fetch + async/await)
// =========================================================
async function fetchPrices() {
  try {
    const response = await fetch(API_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json(); // 약 2,000~3,000개 코인의 배열

    coins = data
      // USDT 마켓만 남기기 (예: BTCUSDT, ETHUSDT)
      .filter((item) => item.symbol.endsWith("USDT"))
      // 거래가 없는(상장폐지 등) 항목 제외
      .filter((item) => Number(item.lastPrice) > 0)
      // 필요한 값만 뽑아 숫자로 변환
      .map((item) => ({
        symbol: item.symbol,
        base: item.symbol.replace(/USDT$/, ""),
        price: Number(item.lastPrice),
        changePercent: Number(item.priceChangePercent),
        high: Number(item.highPrice),
        low: Number(item.lowPrice),
        quoteVolume: Number(item.quoteVolume),
      }))
      // 거래대금이 큰 순서로 정렬
      .sort((a, b) => b.quoteVolume - a.quoteVolume);

    setStatus("live", `실시간 업데이트 중 · ${new Date().toLocaleTimeString()}`);
    render();
  } catch (error) {
    console.error("가격 정보를 불러오지 못했습니다:", error);
    setStatus("error", "연결 오류 — 다시 시도 중...");
  } finally {
    // 응답이 끝난 뒤 1초 후에 다음 요청 → 요청이 겹치지 않음
    setTimeout(fetchPrices, REFRESH_MS);
  }
}

function setStatus(type, text) {
  statusDot.className = `dot ${type}`;
  statusText.textContent = text;
}

// =========================================================
// 3. 화면 그리기 (렌더링)
// =========================================================
function render() {
  // (1) 탭에 따라 1차 필터
  let list = currentTab === "favorites"
    ? coins.filter((c) => favorites.includes(c.symbol))
    : coins;

  // (2) 검색어로 2차 필터 (대소문자 무시)
  if (searchKeyword) {
    list = list.filter((c) => c.base.includes(searchKeyword));
  }

  // (3) 표 내용 만들기
  coinList.innerHTML = list.map(createRow).join("");

  // (4) 직전 가격 기억 (다음 렌더 때 비교용)
  list.forEach((c) => (prevPrices[c.symbol] = c.price));

  // (5) 관심항목 개수, 빈 목록 안내
  favCount.textContent = favorites.length;
  showEmptyMessage(list.length === 0);
}

function createRow(coin) {
  const isFav = favorites.includes(coin.symbol);
  const changeClass = coin.changePercent > 0 ? "up" : coin.changePercent < 0 ? "down" : "";

  // 직전 가격과 비교해서 깜빡임 효과 결정
  const prev = prevPrices[coin.symbol];
  let flash = "";
  if (prev !== undefined && prev !== coin.price) {
    flash = coin.price > prev ? "flash-up" : "flash-down";
  }

  const sign = coin.changePercent > 0 ? "+" : "";

  return `
    <tr>
      <td class="col-star">
        <button class="star-btn ${isFav ? "on" : ""}" data-symbol="${coin.symbol}"
          title="${isFav ? "관심항목 해제" : "관심항목 추가"}">${isFav ? "★" : "☆"}</button>
      </td>
      <td class="symbol">${coin.base}<small> / USDT</small></td>
      <td class="num ${flash}">${formatPrice(coin.price)}</td>
      <td class="num ${changeClass}">${sign}${coin.changePercent.toFixed(2)}%</td>
      <td class="num hide-mobile">${formatPrice(coin.high)}</td>
      <td class="num hide-mobile">${formatPrice(coin.low)}</td>
      <td class="num hide-mobile">${formatVolume(coin.quoteVolume)}</td>
    </tr>`;
}

function showEmptyMessage(isEmpty) {
  if (!isEmpty) {
    emptyMessage.classList.add("hidden");
    return;
  }
  if (coins.length === 0) {
    emptyMessage.textContent = "데이터를 불러오는 중입니다...";
  } else if (currentTab === "favorites" && favorites.length === 0) {
    emptyMessage.textContent = "☆ 버튼을 눌러 관심항목을 추가해 보세요.";
  } else {
    emptyMessage.textContent = "검색 결과가 없습니다.";
  }
  emptyMessage.classList.remove("hidden");
}

// ---------- 숫자 보기 좋게 ----------
function formatPrice(n) {
  // 가격이 작을수록 소수점 자리를 더 보여줌
  const digits = n >= 1000 ? 2 : n >= 1 ? 4 : 8;
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
}

function formatVolume(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(2) + "K";
  return n.toFixed(2);
}

// =========================================================
// 4. 이벤트 연결
// =========================================================

// 검색: 입력할 때마다 바로 필터링
searchInput.addEventListener("input", (e) => {
  searchKeyword = e.target.value.trim().toUpperCase();
  render();
});

// 탭 전환
tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    currentTab = tab.dataset.tab;
    render();
  });
});

// 관심항목 버튼: 이벤트 위임 (표가 매초 다시 그려져도 동작)
coinList.addEventListener("click", (e) => {
  const button = e.target.closest(".star-btn");
  if (!button) return;
  toggleFavorite(button.dataset.symbol);
});

// =========================================================
// 5. 시작!
// =========================================================
render();
fetchPrices();
