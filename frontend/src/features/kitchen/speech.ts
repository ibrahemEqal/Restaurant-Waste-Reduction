import { useEffect, useRef, useState } from 'react'

/** The slice of the Web Speech API we use; not in every TS DOM lib, and prefixed in WebKit. */
type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

type RecognitionCtor = new () => Recognition

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechSupported = typeof window !== 'undefined' && recognitionCtor() !== null

/** Voice input: Palestinian Arabic, falling back to generic Arabic, or US English. */
export function useSpeechInput(lang: 'ar' | 'en', onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState(false)
  const ref = useRef<Recognition | null>(null)
  const onFinalRef = useRef(onFinal)

  useEffect(() => {
    onFinalRef.current = onFinal
  })

  useEffect(() => () => ref.current?.abort(), [])

  const start = (fallback = false) => {
    const Ctor = recognitionCtor()
    if (!Ctor) return
    const rec = new Ctor()
    rec.lang = lang === 'ar' ? (fallback ? 'ar' : 'ar-PS') : 'en-US'
    rec.interimResults = true
    rec.continuous = false
    let finalText = ''
    rec.onresult = (e) => {
      let text = ''
      for (let i = 0; i < e.results.length; i++) {
        const result = e.results[i]
        if (!result) continue
        text += result[0]?.transcript ?? ''
        if (result.isFinal) finalText = text
      }
      setInterim(text)
    }
    rec.onerror = (e) => {
      // Some browsers don't ship ar-PS: retry once with plain Arabic.
      if (e.error === 'language-not-supported' && lang === 'ar' && !fallback) {
        start(true)
        return
      }
      if (e.error !== 'aborted' && e.error !== 'no-speech') setError(true)
    }
    rec.onend = () => {
      setListening(false)
      setInterim('')
      if (finalText.trim()) onFinalRef.current(finalText.trim())
    }
    ref.current = rec
    setError(false)
    setListening(true)
    rec.start()
  }

  const toggle = () => (listening ? ref.current?.stop() : start())
  return { listening, interim, error, toggle }
}
