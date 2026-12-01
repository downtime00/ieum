<template>
  <div class="min-h-screen bg-stone-50">
    <div class="container mx-auto px-4 py-6">
      <div class="ieum-panel rounded-3xl p-4 sm:p-6">
      <h1 class="text-2xl font-bold text-white mb-4">
        {{ $t("culture.mapTitle") }}
      </h1>

      <!-- 지역 검색 -->
      <div class="relative mb-4">
        <div class="flex gap-2">
          <input
            v-model="searchQuery"
            @keyup.enter="searchRegion"
            :placeholder="$t('culture.regionSearchPlaceholder')"
            class="flex-1 min-w-0 border-2 border-slate-300 rounded-full px-5 py-3 text-base focus:outline-none focus:border-sky-400"
          />
          <button
            @click="searchRegion"
            :disabled="searchLoading"
            class="inline-flex items-center justify-center bg-sky-500 text-white font-semibold py-3 px-6 rounded-full hover:bg-sky-400 transition text-base leading-none disabled:opacity-40 shrink-0"
          >
            {{
              searchLoading ? $t("common.loading") : $t("culture.regionSearch")
            }}
          </button>
        </div>
        <div
          v-if="searchResults.length > 0"
          class="absolute left-0 right-0 top-full mt-2 bg-white border border-slate-200 rounded-2xl shadow-lg z-50 overflow-hidden"
        >
          <button
            v-for="(r, i) in searchResults"
            :key="i"
            @click="selectRegion(r)"
            class="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition border-b border-slate-100 last:border-0"
          >
            <p class="font-semibold text-slate-800 text-base">{{ r.name }}</p>
            <p class="text-sm text-slate-500 truncate">{{ r.address }}</p>
          </button>
        </div>
      </div>

      <div class="relative">
        <div
          ref="mapEl"
          class="w-full h-72 sm:h-96 rounded-xl overflow-hidden bg-stone-200"
        ></div>
        <div class="absolute top-3 right-3 z-[1000] flex flex-col gap-2">
          <button
            @click="map && map.setZoom(map.getZoom() + 1)"
            class="w-12 h-12 rounded-full bg-white border-2 border-slate-300 shadow-lg text-2xl font-bold text-slate-700 hover:bg-slate-100 active:bg-slate-200"
            aria-label="확대"
          >
            +
          </button>
          <button
            @click="map && map.setZoom(map.getZoom() - 1)"
            class="w-12 h-12 rounded-full bg-white border-2 border-slate-300 shadow-lg text-2xl font-bold text-slate-700 hover:bg-slate-100 active:bg-slate-200"
            aria-label="축소"
          >
            −
          </button>
        </div>
        <p
          v-if="visibleCount > 0"
          class="absolute bottom-3 left-1/2 -translate-x-1/2 bg-white/90 text-slate-700 text-sm px-4 py-1.5 rounded-full shadow"
        >
          {{ $t("culture.allMarkers", { count: visibleCount }) }}
        </p>
      </div>
      <p v-if="mapError" class="text-sm text-amber-600 mt-3">{{ mapError }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { loadNaverMaps } from "~/utils/naver-maps";

const config = useRuntimeConfig();
const { t } = useI18n();
const mapEl = ref<HTMLElement | null>(null);
const mapError = ref("");
const visibleCount = ref(0);
let map: any = null;
let searchMarker: any = null;
let searchInfoWindow: any = null;
const markers: any[] = [];
const openInfoWindows: any[] = [];
let allItems: {
  id: number;
  title: string;
  latitude?: number | null;
  longitude?: number | null;
  location?: string;
  categoryCd?: string;
  eventDate?: string;
}[] = [];

// 카테고리별 마커 색상
const CATEGORY_COLORS: Record<string, string> = {
  "음악/콘서트": "#e11d48",
  "뮤지컬/오페라": "#c026d3",
  "무용/발레": "#db2777",
  "연극": "#7c3aed",
  "전시": "#d97706",
  "교육/체험": "#0284c7",
  "국악": "#ea580c",
  "아동/가족": "#65a30d",
  "행사/축제": "#dc2626",
  "기타": "#64748b",
};
const markerColor = (cat?: string) =>
  (cat && CATEGORY_COLORS[cat]) || CATEGORY_COLORS["기타"];
declare global {
  interface Window {
    naver: any;
  }
}

const searchQuery = ref("");
const searchResults = ref<
  { name: string; address: string; lng: number; lat: number }[]
>([]);
const searchLoading = ref(false);

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const searchRegion = async () => {
  const q = searchQuery.value.trim();
  if (!q) return;
  searchLoading.value = true;
  searchResults.value = [];
  try {
    const res = await fetch(
      `${config.public.apiBase}/contents/geocode?query=${encodeURIComponent(q)}`,
    );
    if (res.ok) searchResults.value = await res.json();
  } finally {
    searchLoading.value = false;
  }
};

const selectRegion = (r: {
  name: string;
  address: string;
  lng: number;
  lat: number;
}) => {
  searchResults.value = [];
  searchQuery.value = r.name;
  if (!map) return;
  const naverMaps = window.naver.maps;
  const latlng = new naverMaps.LatLng(r.lat, r.lng);
  map.setCenter(latlng);
  map.setZoom(15);
  if (searchMarker) searchMarker.setMap(null);
  searchMarker = new naverMaps.Marker({ position: latlng, map });
  if (searchInfoWindow) searchInfoWindow.close();
  const IW_OPTS = {
    backgroundColor: "transparent",
    borderWidth: 0,
    disableShadow: true,
  };
  searchInfoWindow = new naverMaps.InfoWindow({
    ...IW_OPTS,
    content: `<div style="position:relative;padding:10px 14px;font-size:15px;max-width:220px;word-break:keep-all;background:#fff;border-radius:14px;box-shadow:0 4px 14px rgba(0,0,0,.25)"><span data-iw-close style="position:absolute;top:6px;right:8px;cursor:pointer;color:#94a3b8;font-size:14px;line-height:1">✕</span><b>${esc(r.name)}</b><br/><span style="color:#64748b;font-size:13px">${esc(r.address)}</span></div>`,
  });
  searchInfoWindow.open(map, searchMarker);
  openInfoWindows.push(searchInfoWindow);
};

// 현재 지도 영역 안의 항목만 마커로 표시
const renderMarkers = () => {
  if (!map || !window.naver?.maps) return;
  const naverMaps = window.naver.maps;
  markers.forEach((m) => m.setMap(null));
  markers.length = 0;

  const bounds = map.getBounds();
  if (!bounds) return;

  const inView = allItems.filter((item) => {
    const lat = Number(item.latitude);
    const lng = Number(item.longitude);
    if (isNaN(lat) || isNaN(lng)) return false;
    return bounds.hasLatLng(new naverMaps.LatLng(lat, lng));
  });
  visibleCount.value = inView.length;

  const infoWindow = new naverMaps.InfoWindow({
    backgroundColor: "transparent",
    borderWidth: 0,
    disableShadow: true,
  });
  const PW = 34;
  const PH = 44;
  for (const item of inView) {
    const lat = Number(item.latitude);
    const lng = Number(item.longitude);
    const color = markerColor(item.categoryCd);
    const marker = new naverMaps.Marker({
      map,
      position: new naverMaps.LatLng(lat, lng),
      icon: {
        content: `<div style="position:relative;width:${PW}px;height:${PH}px">
<div style="position:absolute;left:2px;top:0;width:30px;height:30px;background:${color};border:2.5px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(45deg);box-shadow:0 2px 6px rgba(0,0,0,.35);box-sizing:border-box"></div>
<div style="position:absolute;left:13px;top:11px;width:10px;height:10px;border-radius:50%;background:#fff"></div>
</div>`,
        anchor: new naverMaps.Point(PW / 2, 38),
      },
    });
    markers.push(marker);
    naverMaps.Event.addListener(marker, "click", () => {
      infoWindow.setContent(
        `<div style="position:relative;width:240px;padding:10px 12px 10px 12px;margin-top:6px;background:#fff;border-radius:14px;box-shadow:0 4px 14px rgba(0,0,0,.25);word-break:keep-all;line-height:1.5">
<span data-iw-close style="position:absolute;top:6px;right:8px;cursor:pointer;color:#94a3b8;font-size:14px;line-height:1">✕</span>
${item.categoryCd ? `<span style="display:inline-block;background:${markerColor(item.categoryCd)};color:#fff;font-size:11px;font-weight:600;padding:1px 8px;border-radius:999px;margin-bottom:4px">${esc(item.categoryCd)}</span><br/>` : ""}
<b style="font-size:17px">${esc(item.title)}</b><br/>
${item.location ? ` ${esc(item.location)}<br/>` : ""}
${item.eventDate ? ` ${new Date(item.eventDate).toLocaleDateString("ko-KR")}<br/>` : ""}
<a href="/culture/${item.id}" style="color:#2563eb;font-weight:600">${t("culture.viewDetail")} →</a>
</div>`,
      );
      infoWindow.setPosition(new naverMaps.LatLng(lat, lng));
      infoWindow.open(map);
      openInfoWindows.push(infoWindow);
    });
  }
};

onMounted(async () => {
  try {
    await loadNaverMaps(config.public.naverMapsClientId);
  } catch (e: any) {
    mapError.value = e.message || "지도를 불러올 수 없습니다.";
    return;
  }
  if (!mapEl.value || !window.naver?.maps) return;
  map = new window.naver.maps.Map(mapEl.value, {
    center: new window.naver.maps.LatLng(36.5, 127.8),
    zoom: 7,
  });

  // 콘텐츠 로드
  try {
    const res = await fetch(`${config.public.apiBase}/contents?limit=600`);
    const data = await res.json();
    allItems = (data.items || []).filter(
      (c: any) => c.latitude != null && c.longitude != null,
    );
  } catch (e) {
    console.error("지도 데이터 로드 실패:", e);
  }

  window.naver.maps.Event.addListener(map, "idle", renderMarkers);
  renderMarkers();

  // 정보창 안의 ✕ 클릭 시 닫기
  document.addEventListener("click", onInfoCloseClick);
});

const onInfoCloseClick = (e: MouseEvent) => {
  const el = (e.target as HTMLElement | null)?.closest?.("[data-iw-close]");
  if (!el) return;
  openInfoWindows.forEach((w) => w?.close?.());
  openInfoWindows.length = 0;
};

onBeforeUnmount(() => {
  document.removeEventListener("click", onInfoCloseClick);
  markers.forEach((m) => m.setMap(null));
  if (searchMarker) searchMarker.setMap(null);
  if (searchInfoWindow) searchInfoWindow.close();
  map = null;
});
</script>
