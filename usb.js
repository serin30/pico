const button = document.querySelector("#usb")
const label = document.querySelector("#connectionLabel")
const notice = document.querySelector("#notice")
let packet = "IDLE,1500"
let session = null

function status(text, message = "") {
  label.textContent = "USB " + text
  label.parentElement.classList.toggle("connected", text === "동기화됨")
  notice.textContent = message
}

async function write(s) {
  if (!s || s !== session || s.closing || s.busy) return
  s.busy = true
  const data = packet
  try {
    await s.writer.write(new TextEncoder().encode("PICO," + data + "\n"))
    if (s === session && !s.closing && Date.now() - s.lastOK > 4000) {
      status("응답 대기 중", "보낸 횟수 " + (++s.count) + " · " + data + " · " + s.reply)
    }
  } catch (e) {
    if (s === session) status("전송 실패", e.name + " · USB 연결을 확인해 주세요")
  } finally {
    s.busy = false
    if (data !== packet) void write(s)
  }
}

export function send(next) {
  if (next === packet) return
  packet = next
  void write(session)
}

export async function connect(toggle, finish, refresh) {
  if (!navigator.serial) return status("사용 불가", "컴퓨터에서 Chrome으로 열어 주세요")
  button.disabled = true
  if (session) {
    session.closing = true
    await session.reader.cancel().catch(() => { })
    return
  }

  let port, reader, writer, timer
  let message = "USB 연결이 해제됐습니다"
  try {
    port = await navigator.serial.requestPort()
    await port.open({ baudRate: 115200, flowControl: "none" })
    try { await port.setSignals({ dataTerminalReady: true, requestToSend: false }) } catch { }
    try { await port.setSignals({ dataTerminalReady: false, requestToSend: false }) } catch { }
    reader = port.readable.getReader()
    writer = port.writable.getWriter()
    const s = { reader, writer, count: 0, lastOK: 0, reply: "수신 없음" }
    session = s
    button.disabled = false
    button.textContent = "[ USB 연결 해제 ]"
    status("응답 대기 중")
    refresh()
    void write(s)
    timer = setInterval(() => write(s), 1200)
    const decoder = new TextDecoder()
    let buffer = ""
    while (!s.closing) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop().slice(-120)
      for (const raw of lines) {
        const line = raw.trim()
        if (!line) continue
        s.reply = line.slice(0, 50)
        if (line === "PICO_OK") {
          s.lastOK = Date.now()
          s.count = 0
          s.reply = "최근 응답 없음"
          status("동기화됨")
        } else if (line === "PICO_READY") {
          s.lastOK = 0
          void write(s)
        } else if (line === "PICO_BAD" || line === "OLED NOT FOUND") {
          s.lastOK = 0
          status("확인 필요", line + " · " + packet)
        } else if (line === "PICO_TAP") toggle()
        else if (line === "PICO_HOLD") finish()
      }
    }
  } catch (e) {
    message = e.name === "NotFoundError" ? "선택 취소" : e.name + " · " + e.message
  } finally {
    clearInterval(timer)
    session = null
    button.disabled = true
    reader?.releaseLock()
    writer?.releaseLock()
    try { await port?.close() } catch { }
    status("연결 대기", message)
    button.textContent = "[ USB 연결 ]"
    button.disabled = false
  }
}