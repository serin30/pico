import { createAsciiCompanion } from "./companion.js"
import { send, connect } from "./usb.js"
import { camera } from "./eye.js"

const $ = selector => document.querySelector(selector)
const companion = createAsciiCompanion($("#companion-art"))
const storageKey = "pico.study.v1"
const allowedPresets = [...document.querySelectorAll("[data-time]")]
const eventList = $("#eventLog")
const commandInput = $("#command")
const commandHistory = []

const sessionNames = { focus: "공부", break: "휴식", demo: "데모" }
const moodNames = {
  idle: "대기 중", focus: "집중 중", sleeping: "휴식 중", happy: "신남",
  drowsy: "졸림", excited: "반가워!", thinking: "생각 중", error: "오류", loading: "불러오는 중"
}
const commands = new Map(Object.entries({
  도움말: "help", 시작: "start", 일시정지: "pause", 이어서: "resume", 재개: "resume",
  종료: "finish", 휴식: "break", 과목: "subject", 소리: "sound", 알림: "alert", 지우기: "clear"
}))
function timeLabel() {
  return sessionType === "demo" ? "30초" : minutes + "분"
}

let minutes = 25
let sessionType = "focus"
let state = "idle"
let left = minutes * 60_000
let deadline = 0
let tick
let warningUntil = 0
let alertCount = 0
let sound = false
let audio
let records = []
let topicFocused = false
let commandFocused = false
let companionOverrideUntil = 0
let lastCompanionState = ""
let historyIndex = 0
let eventCount = 0

function timestamp(date = new Date()) {
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(value => String(value).padStart(2, "0"))
    .join(":")
}

function logEvent(message, level = "info") {
  const row = document.createElement("li")
  const time = document.createElement("time")
  const content = document.createElement("span")
  time.textContent = timestamp()
  content.textContent = message
  if (level !== "info") content.className = `event-${level}`
  row.append(time, content)
  eventList.append(row)
  while (eventList.children.length > 40) eventList.firstElementChild.remove()
  eventCount++
  $("#eventCount").textContent = `${eventCount}건`
  eventList.scrollTop = eventList.scrollHeight
}

function duration(seconds) {
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const minutesPart = Math.floor(safeSeconds / 60)
  const secondsPart = safeSeconds % 60
  return [minutesPart, secondsPart].map(value => String(value).padStart(2, "0")).join(":")
}

function updateClock() {
  $("#systemTime").textContent = timestamp()
}

function historyView() {
  const today = new Date().toDateString()
  const total = records.reduce((sum, record) => (
    sum + (new Date(record.end).toDateString() === today ? record.seconds : 0)
  ), 0)
  $("#total").textContent = `오늘 ${Math.floor(total / 60)}분`
  $("#log").replaceChildren()

  if (!records.length) {
    $("#log").textContent = "아직 공부 기록이 없습니다"
    return
  }

  for (const record of records.slice(0, 8)) {
    const row = document.createElement("div")
    row.textContent = [
      timestamp(new Date(record.end)),
      record.topic,
      duration(record.seconds),
      `눈 감김 알림 ${record.alerts}회`,
    ].join("  ·  ")
    $("#log").append(row)
  }
}

function exportCsv() {
  const csv = [
    "종료 시각,과목,공부 시간(초),눈 감김 알림(회)",
    ...records.map(record => [
      record.end,
      `"${record.topic.replace(/^\s*[=+@-]/, "'$&").replaceAll('"', '""')}"`,
      record.seconds,
      record.alerts,
    ].join(",")),
  ].join("\r\n")
  const link = document.createElement("a")
  link.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv" }))
  link.download = "피코-공부기록.csv"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function beep() {
  if (!sound || !audio) return
  const oscillator = audio.createOscillator()
  const gain = audio.createGain()
  oscillator.connect(gain).connect(audio.destination)
  oscillator.frequency.value = 660
  gain.gain.value = 0.06
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.22)
  oscillator.start()
  oscillator.stop(audio.currentTime + 0.22)
}

async function setSound(enabled) {
  if (enabled) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) {
      logEvent("이 브라우저에서는 알림음을 사용할 수 없습니다", "warning")
      return
    }
    audio ||= new AudioContextClass()
    try {
      await audio.resume()
    } catch (error) {
      logEvent(`알림음을 켤 수 없습니다`, "error")
      return
    }
  }
  sound = enabled
  $("#sound").textContent = `소리 ${sound ? "켜짐" : "꺼짐"}`
  $("#sound").setAttribute("aria-pressed", String(sound))
  logEvent(`소리 ${sound ? "켜짐" : "꺼짐"}`)
  if (sound) beep()
}

function setPreset(value, type = Number(value) === 5 ? "break" : Number(value) === 0.5 ? "demo" : "focus") {
  minutes = Number(value)
  sessionType = type
  left = minutes * 60_000
  state = "idle"
  warningUntil = 0
  render()
}

function startTimer() {
  left = minutes * 60_000
  alertCount = 0
  state = "running"
  deadline = Date.now() + left
  logEvent(`${sessionNames[sessionType]} 시작 · ${timeLabel()}`)
  render()
}

function toggleTimer() {
  if (state === "running") {
    left = Math.max(0, deadline - Date.now())
    if (left === 0) return finishTimer()
    state = "paused"
    warningUntil = 0
    logEvent("타이머 일시정지")
  } else if (state === "paused") {
    state = "running"
    deadline = Date.now() + left
    logEvent("타이머 다시 시작")
  } else {
    startTimer()
    return
  }
  render()
}

function finishTimer() {
  if (!["running", "paused"].includes(state)) return
  if (state === "running") left = Math.max(0, deadline - Date.now())
  const elapsed = Math.floor((minutes * 60_000 - left) / 1000)

  if (sessionType === "focus" && elapsed > 0) {
    records.unshift({
      end: new Date().toISOString(),
      topic: $("#topic").value.trim() || "공부",
      seconds: elapsed,
      alerts: alertCount,
    })
    try {
      localStorage.setItem(storageKey, JSON.stringify(records))
      historyView()
      logEvent(`공부 기록 저장 · ${duration(elapsed)}`)
    } catch (error) {
      logEvent(`공부 기록을 저장할 수 없습니다`, "error")
      $("#notice").textContent = "저장 공간을 사용할 수 없습니다. 공부 기록을 CSV로 저장해 주세요."
    }
  } else {
    logEvent(`${sessionNames[sessionType]} 종료`)
  }

  if (left <= 0) beep()
  state = "done"
  warningUntil = 0
  render()
}

function triggerAlert(test = false) {
  if (!test) alertCount++
  warningUntil = Date.now() + 3500
  logEvent(test ? "알림 테스트" : "눈 감김 감지", "warning")
  beep()
  render()
}

function moodForState() {
  if (Date.now() < warningUntil) return "drowsy"
  if (state === "running") return sessionType === "break" ? "sleeping" : "focus"
  if (state === "paused") return "thinking"
  if (state === "done") return "happy"
  if (sessionType === "break") return "sleeping"
  if (topicFocused || commandFocused) return "thinking"
  return "idle"
}

function render() {
  if (state === "running") {
    left = Math.max(0, deadline - Date.now())
    if (left === 0) return finishTimer()
  }

  const seconds = Math.ceil(left / 1000)
  clearTimeout(tick)
  const now = Date.now()
  const nextSecond = state === "running" ? left - (seconds - 1) * 1000 : Infinity
  const nextAlert = warningUntil > now ? warningUntil - now : Infinity
  const nextMood = companionOverrideUntil > now ? companionOverrideUntil - now : Infinity
  const delay = Math.min(nextSecond, nextAlert, nextMood)
  if (Number.isFinite(delay)) tick = setTimeout(render, Math.max(1, delay))

  const mood = moodForState()
  const active = state === "running" || state === "paused"
  const progress = Math.max(0, Math.min(1, 1 - left / (minutes * 60_000)))
  const filled = Math.round(progress * 16)
  const modeText = state === "running"
    ? sessionType === "break" ? "휴식 중" : "공부 중"
    : state === "paused" ? "일시정지"
      : state === "done" ? "완료" : sessionType === "break" ? "휴식 준비" : "준비 완료"
  const dinoState =
    Date.now() < companionOverrideUntil ? "excited"
      : mood

  $("#clock").textContent = duration(seconds)
  const deviceMood = Date.now() < warningUntil ? "ALERT"
    : state === "running" ? sessionType === "break" ? "REST" : "STUDY"
      : state === "paused" ? "PAUSED" : state === "done" ? "DONE" : "IDLE"
  const packet = `${deviceMood},${seconds}`
  send(packet)
  $("#clock").classList.toggle("long", seconds >= 6000)
  $("#bar").value = progress
  $("#progressText").textContent = `[${"█".repeat(filled)}${"░".repeat(16 - filled)}]`
  $("#mode").textContent = sessionType === "demo" && state === "running" ? "데모 진행 중" : modeText
  $("#companionState").textContent = moodNames[dinoState]
  $("#companion").dataset.state = dinoState
  document.body.classList.toggle("drowsy", mood === "drowsy")
  if (dinoState !== lastCompanionState) {
    companion.setState(dinoState)
    lastCompanionState = dinoState
  }

  $("#start").textContent = state === "running" ? "[ 일시정지 ]"
    : state === "paused" ? "[ 이어서 하기 ]"
      : `[ ${sessionType === "focus" ? "" : sessionNames[sessionType] + " "}${timeLabel()} 시작 ]`
  $("#finish").disabled = !active
  $("#topic").disabled = active
  for (const option of allowedPresets) {
    const selected = Number(option.dataset.time) === minutes && (minutes !== 5 || sessionType === "break")
    option.disabled = active
    option.classList.toggle("selected", selected)
    option.setAttribute("aria-pressed", String(selected))
  }


}

function setMotionReduced(value) {
  document.body.classList.toggle("reduce-motion", value)
  companion.setReducedMotion(value)
  try {
    localStorage.setItem("pico.reduceMotion", String(value))
  } catch (error) {
    logEvent(`움직임 설정을 저장할 수 없습니다`, "warning")
  }
}

function closeSettings() {
  $("#settingsPanel").hidden = true
  $("#settings").setAttribute("aria-expanded", "false")
}


function runCommand(raw) {
  const input = raw.trim()
  if (!input) return
  const [command, ...parts] = input.split(/\s+/)
  const argument = parts.join(" ")
  const name = commands.get(command) || command.toLowerCase()

  if (name === "clear") {
    eventList.replaceChildren()
    eventCount = 0
    $("#eventCount").textContent = "0건"
    return
  }

  logEvent(`> ${input}`)
  if (name === "help") {
    logEvent("시작 [분] · 일시정지 · 이어서 · 종료 · 휴식 [분]")
    logEvent("과목 [과목명] · 소리 켜기/끄기 · 알림 · 도움말 · 지우기")
  } else if (name === "start") {
    if (state === "paused" && !argument) {
      toggleTimer()
      return
    }
    if (state === "running" || state === "paused") {
      logEvent("현재 타이머를 먼저 종료해 주세요", "warning")
      return
    }
    if (argument) {
      const requested = Number(argument)
      if (!Number.isInteger(requested) || requested <= 0 || requested > 180) {
        logEvent("공부 시간은 1~180분으로 입력해 주세요. 예) 시작 25", "warning")
        return
      }
      setPreset(requested, "focus")
    }
    startTimer()
  } else if (name === "break") {
    const requested = Number(argument || 5)
    if (!Number.isInteger(requested) || requested <= 0 || requested > 60) {
      logEvent("휴식 시간은 1~60분으로 입력해 주세요. 예) 휴식 5", "warning")
      return
    }
    if (state === "running" || state === "paused") {
      logEvent("현재 타이머를 먼저 종료해 주세요", "warning")
      return
    }
    setPreset(requested, "break")
    startTimer()
  } else if (name === "pause") {
    if (state === "running") toggleTimer()
    else logEvent("실행 중인 타이머가 없습니다", "warning")
  } else if (name === "resume") {
    if (state === "paused") toggleTimer()
    else logEvent("일시정지한 타이머가 없습니다", "warning")
  } else if (name === "finish" || name === "stop") {
    if (state === "running" || state === "paused") finishTimer()
    else logEvent("종료할 타이머가 없습니다", "warning")
  } else if (name === "subject") {
    if (!argument) logEvent("과목을 입력해 주세요. 예) 과목 수학", "warning")
    else if (state === "running" || state === "paused") logEvent("현재 타이머를 먼저 종료해 주세요", "warning")
    else {
      $("#topic").value = argument.slice(0, 48)
      logEvent(`과목 설정 · ${argument}`)
    }
  } else if (name === "sound" && ["on", "off", "켜기", "끄기"].includes(argument.toLowerCase())) {
    void setSound(["on", "켜기"].includes(argument.toLowerCase()))
  } else if (name === "alert") {
    triggerAlert(true)
  } else {
    logEvent(`알 수 없는 명령어입니다. ‘도움말’을 입력해 주세요.`, "warning")
  }
  render()
}

$("#start").addEventListener("click", toggleTimer)
$("#finish").addEventListener("click", finishTimer)
$("#test").addEventListener("click", () => triggerAlert(true))
$("#sound").addEventListener("click", () => { void setSound(!sound) })
$("#export").addEventListener("click", exportCsv)
$("#clearLog").addEventListener("click", () => runCommand("clear"))
$("#cam").addEventListener("click", () => {
  void camera(() => state === "running" && sessionType !== "break", () => triggerAlert())
})
$("#usb").addEventListener("click", () => {
  void connect(toggleTimer, finishTimer, render)
})

for (const option of allowedPresets) {
  option.addEventListener("click", () => {
    const value = Number(option.dataset.time)
    setPreset(value)
  })
}

$("#topic").addEventListener("focus", () => { topicFocused = true; render() })
$("#topic").addEventListener("blur", () => { topicFocused = false; render() })
$("#command").addEventListener("focus", () => { commandFocused = true; render() })
$("#command").addEventListener("blur", () => { commandFocused = false; render() })

$("#commandForm").addEventListener("submit", event => {
  event.preventDefault()
  const value = commandInput.value.trim()
  if (!value) return
  commandHistory.push(value)
  historyIndex = commandHistory.length
  runCommand(value)
  commandInput.value = ""
})

commandInput.addEventListener("keydown", event => {
  if (event.key === "ArrowUp") {
    event.preventDefault()
    historyIndex = Math.max(0, historyIndex - 1)
    commandInput.value = commandHistory[historyIndex] || ""
  } else if (event.key === "ArrowDown") {
    event.preventDefault()
    historyIndex = Math.min(commandHistory.length, historyIndex + 1)
    commandInput.value = commandHistory[historyIndex] || ""
  } else if (event.key === "Escape") {
    commandInput.value = ""
    commandInput.blur()
  }
})

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !$("#settingsPanel").hidden) {
    closeSettings()
    $("#settings").focus()
  }
  if (event.code !== "Space" || event.repeat) return
  if (event.target.closest("input, button, summary, textarea, select, [contenteditable='true']")) return
  event.preventDefault()
  toggleTimer()
})

$("#settings").addEventListener("click", () => {
  const panel = $("#settingsPanel")
  panel.hidden = !panel.hidden
  $("#settings").setAttribute("aria-expanded", String(!panel.hidden))
  if (!panel.hidden) $("#reduceMotion").focus()
})
$("#reduceMotion").addEventListener("change", event => setMotionReduced(event.target.checked))
$("#companion").addEventListener("click", () => {
  companionOverrideUntil = Date.now() + 900
  render()
})

updateClock()
setInterval(updateClock, 1000)
try {
  const savedRecords = localStorage.getItem(storageKey)
  if (savedRecords) {
    const parsedRecords = JSON.parse(savedRecords)
    if (Array.isArray(parsedRecords)) records = parsedRecords.filter(r => r && Number.isFinite(r.seconds) && typeof r.topic === "string")
    else logEvent("공부 기록 형식이 올바르지 않습니다", "warning")
  }
} catch (error) {
  logEvent(`공부 기록을 불러올 수 없습니다`, "error")
}
render()
historyView()
document.addEventListener("visibilitychange", render)

try {
  $("#reduceMotion").checked = localStorage.getItem("pico.reduceMotion") === "true"
} catch (error) {
  logEvent(`움직임 설정을 불러올 수 없습니다`, "warning")
}
document.body.classList.toggle("reduce-motion", $("#reduceMotion").checked)
companion.setReducedMotion($("#reduceMotion").checked)

window.onbeforeunload = event => {
  if (state === "running" || state === "paused") {
    event.preventDefault()
    event.returnValue = true
  }
}