"use client"

import { useCallback, useEffect, useRef } from "react"
import styles from "./home-screen.module.css"

function playStarChime(context: AudioContext) {
  const start = context.currentTime + 0.01
  const notes = [
    { frequency: 1046.5, delay: 0, volume: 0.07 },
    { frequency: 1568, delay: 0.058, volume: 0.034 },
    { frequency: 2093, delay: 0.104, volume: 0.018 },
  ]

  for (const { frequency, delay, volume } of notes) {
    const time = start + delay
    const note = context.createOscillator()
    const envelope = context.createGain()
    note.frequency.value = frequency
    envelope.gain.setValueAtTime(0, time)
    envelope.gain.linearRampToValueAtTime(volume, time + 0.012)
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.32)
    note.connect(envelope).connect(context.destination)
    note.start(time)
    note.stop(time + 0.33)
  }
}

export default function HomeSplash() {
  const audioContext = useRef<AudioContext | null>(null)

  const closeAudio = useCallback(() => {
    const context = audioContext.current
    audioContext.current = null
    if (context) void context.close().catch(() => {})
  }, [])

  useEffect(() => closeAudio, [closeAudio])

  function handleStarAppearance() {
    try {
      if (!audioContext.current && window.AudioContext && navigator.userActivation?.hasBeenActive) {
        audioContext.current = new window.AudioContext()
      }

      const context = audioContext.current
      if (context?.state !== "running") return
      playStarChime(context)
    } catch {
      closeAudio()
    }
  }

  return (
    <div
      id="home-splash"
      aria-hidden="true"
      className={styles.splash}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) closeAudio()
      }}
    >
      <svg className={styles.splashLogo} width="49" height="59" viewBox="0 0 49 59" fill="none">
        <path
          className={styles.splashStroke}
          d="M7.03149 36.7698C2.10269 40.6028 -4.79764 48.3539 7.03149 48.6946C18.8606 49.0354 28.6754 16.4692 32.1041 0.143497C26.5324 18.7406 20.6607 54.9126 41.7474 50.8241C62.8342 46.7356 29.5326 35.7761 10.2459 30.8074L40.7831 32.5109"
          pathLength={1}
          stroke="black"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <g className={styles.splashSparkle} stroke="#BC8700" strokeWidth="0.6" strokeLinecap="round">
          <circle cx="9.5" cy="35" r="4.6" />
          <path d="M9.5 27v2m0 12v2M1.5 35h2m12 0h2M3.85 29.35l1.4 1.4m8.5 8.5 1.4 1.4m0-11.3-1.4 1.4m-8.5 8.5-1.4 1.4" />
        </g>
        <path
          className={styles.splashStar}
          d="M9.50002 32.1435L10.4522 33.8329L12.3532 34.2164L11.0407 35.6441L11.2634 37.5705L9.50002 36.7635L7.73666 37.5705L7.9593 35.6441L6.64685 34.2164L8.5478 33.8329L9.50002 32.1435Z"
          fill="#FFE600"
          onAnimationStart={handleStarAppearance}
        />
        <g className={styles.splashWordmark} fill="black">
          <path d="M15.51 56.1435L17.11 52.6435H17.475L19.075 56.1435H18.685L17.215 52.8585H17.365L15.895 56.1435H15.51ZM16.14 55.2085L16.25 54.9085H18.285L18.395 55.2085H16.14Z" />
          <path d="M20.07 57.1435V53.6435H21.38C21.6767 53.6435 21.9317 53.6918 22.145 53.7885C22.3583 53.8818 22.5217 54.0185 22.635 54.1985C22.7517 54.3752 22.81 54.5902 22.81 54.8435C22.81 55.0902 22.7517 55.3035 22.635 55.4835C22.5217 55.6602 22.3583 55.7968 22.145 55.8935C21.9317 55.9868 21.6767 56.0335 21.38 56.0335H20.275L20.44 55.8635V57.1435H20.07ZM22.46 57.1435L21.56 55.8735H21.96L22.865 57.1435H22.46ZM20.44 55.8935L20.275 55.7185H21.37C21.72 55.7185 21.985 55.6418 22.165 55.4885C22.3483 55.3352 22.44 55.1202 22.44 54.8435C22.44 54.5635 22.3483 54.3468 22.165 54.1935C21.985 54.0402 21.72 53.9635 21.37 53.9635H20.275L20.44 53.7885V55.8935Z" />
          <path d="M24.75 56.1435V52.9635H23.52V52.6435H26.35V52.9635H25.12V56.1435H24.75Z" />
          <path d="M27.4 55.2085H29.25V55.5235H27.4V55.2085ZM27.44 56.8235H29.545V57.1435H27.07V53.6435H29.47V53.9635H27.44V56.8235Z" />
        </g>
      </svg>
    </div>
  )
}
