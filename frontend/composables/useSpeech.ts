import { ref, onMounted } from 'vue'
import { translate } from '~/utils/i18n'

const STORAGE_KEY = 'voiceGuide'
const enabled = ref(false)
let voice: SpeechSynthesisVoice | null = null
let listenerAdded = false
let audioEl: HTMLAudioElement | null = null
let audioUrl: string | null = null

const pickKoreanVoice = () => {
  if (!import.meta.client || !window.speechSynthesis) return
  const voices = window.speechSynthesis.getVoices()
  // 고품질 신경망 음성 우선 (Google/Microsoft/Samsung 등), 없으면 아무 한국어 음성
  voice =
    voices.find((v) => v.lang === 'ko-KR' && /google|microsoft|samsung|natural|neural/i.test(v.name)) ||
    voices.find((v) => v.lang === 'ko-KR') ||
    voices.find((v) => v.lang.startsWith('ko')) ||
    null
}

const stopAudio = () => {
  if (audioEl) {
    audioEl.pause()
    audioEl.currentTime = 0
  }
  if (audioUrl) {
    URL.revokeObjectURL(audioUrl)
    audioUrl = null
  }
}

// 서버 AI 음성(Microsoft Neural) → 실패 시 브라우저 speechSynthesis 폴백
const speakServer = async (apiBase: string, text: string): Promise<boolean> => {
  const res = await fetch(
    `${apiBase}/voice/speak?text=${encodeURIComponent(text)}`,
  )
  if (!res.ok) return false
  const blob = await res.blob()
  if (!blob.size) return false
  stopAudio()
  audioUrl = URL.createObjectURL(blob)
  audioEl = new Audio(audioUrl)
  audioEl.onended = stopAudio
  await audioEl.play()
  return true
}

const speakLocal = (text: string) => {
  if (!import.meta.client || !window.speechSynthesis) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'ko-KR'
  utterance.rate = 0.85
  utterance.pitch = 1
  if (voice) utterance.voice = voice
  window.speechSynthesis.speak(utterance)
}

export const useSpeech = () => {
  const apiBase = useRuntimeConfig().public.apiBase

  if (import.meta.client) {
    pickKoreanVoice()
    if (!listenerAdded && window.speechSynthesis?.addEventListener) {
      listenerAdded = true
      window.speechSynthesis.addEventListener('voiceschanged', pickKoreanVoice)
    }
  }

  // localStorage는 마운트 후에 읽어야 SSR/CSR 첫 렌더가 일치함 (hydration mismatch 방지)
  onMounted(() => {
    if (import.meta.client) {
      enabled.value = localStorage.getItem(STORAGE_KEY) === 'true'
    }
  })

  const speak = (text: string) => {
    if (!enabled.value || !import.meta.client) return
    window.speechSynthesis?.cancel()
    // AI 음성 우선, 실패(네트워크/미배포/404) 시 기존 음성으로 폴백
    speakServer(apiBase, text)
      .then((ok) => {
        if (!ok) speakLocal(text)
      })
      .catch(() => speakLocal(text))
  }

  const toggle = () => {
    enabled.value = !enabled.value
    localStorage.setItem(STORAGE_KEY, String(enabled.value))
    if (!enabled.value) {
      if (import.meta.client) {
        window.speechSynthesis?.cancel()
        stopAudio()
      }
      return
    }
    // 켜는 순간 사용자 제스처 안에서 확인 멘트를 읽어줌 (브라우저 자동재생 정책 대응)
    speak(translate('senior.voiceOnDone'))
  }

  return { enabled, speak, toggle }
}
