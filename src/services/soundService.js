const STORAGE_KEY = 'sounds.preferences'

export const soundDefaults = {
  enabled: true,
  volume: 0.45,
}

const patterns = {
  complete: [
    { frequency: 523.25, at: 0, duration: 0.1, gain: 0.42 },
    { frequency: 659.25, at: 0.08, duration: 0.12, gain: 0.38 },
    { frequency: 783.99, at: 0.17, duration: 0.18, gain: 0.34 },
  ],
  delete: [
    { frequency: 330, at: 0, duration: 0.1, gain: 0.26 },
    { frequency: 220, at: 0.07, duration: 0.16, gain: 0.22 },
  ],
  notification: [
    { frequency: 659.25, at: 0, duration: 0.12, gain: 0.26 },
    { frequency: 880, at: 0.13, duration: 0.2, gain: 0.3 },
  ],
  start: [
    { frequency: 440, at: 0, duration: 0.08, gain: 0.25 },
    { frequency: 587.33, at: 0.07, duration: 0.13, gain: 0.28 },
  ],
}

let audioContext

export const loadSoundPreferences = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return {
      ...soundDefaults,
      ...(saved || {}),
      volume: Math.min(1, Math.max(0, Number(saved?.volume ?? soundDefaults.volume))),
    }
  } catch {
    return soundDefaults
  }
}

export const saveSoundPreferences = preferences => {
  const next = {
    enabled: Boolean(preferences.enabled),
    volume: Math.min(1, Math.max(0, Number(preferences.volume))),
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  window.dispatchEvent(new CustomEvent('sound-preferences-change', { detail: next }))
  return next
}

const getAudioContext = () => {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return null
    audioContext = new AudioContextClass()
  }
  return audioContext
}

export const playSound = async name => {
  const preferences = loadSoundPreferences()
  const pattern = patterns[name]
  if (!preferences.enabled || preferences.volume <= 0 || !pattern) return false

  try {
    const context = getAudioContext()
    if (!context) return false
    if (context.state === 'suspended') await context.resume()
    const startAt = context.currentTime + 0.015

    pattern.forEach(note => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const noteStart = startAt + note.at
      const noteEnd = noteStart + note.duration
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(note.frequency, noteStart)
      gain.gain.setValueAtTime(0.0001, noteStart)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, note.gain * preferences.volume), noteStart + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(noteStart)
      oscillator.stop(noteEnd + 0.02)
    })
    return true
  } catch (error) {
    console.warn(`Could not play ${name} sound:`, error)
    return false
  }
}
