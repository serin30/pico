const video = document.querySelector("video")
const camView = document.querySelector("#camView")
const overlay = document.querySelector("#overlay")
const badge = document.querySelector("#camBadge")
const ctx = overlay.getContext("2d")

// MediaPipe face-mesh landmark numbers that outline each eye
const EYE_A = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]
const EYE_B = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]

function setBadge(text, level = "") {
  badge.textContent = text
  badge.className = "cam-badge " + level
}

function clearOverlay() {
  ctx.clearRect(0, 0, overlay.width, overlay.height)
}

// Draw what the camera "sees": mesh dots, face box and the two eye outlines.
// closed = how closed the eyes are (0 open ... 1 shut)
function drawInspection(points, closed) {
  const w = video.videoWidth || 640
  const h = video.videoHeight || 480
  if (overlay.width !== w || overlay.height !== h) {
    overlay.width = w
    overlay.height = h
  }
  ctx.clearRect(0, 0, w, h)
  if (!points) return

  const color = closed > 0.55 ? "#FF6262" : closed > 0.35 ? "#FFAE57" : "#2BC7DD"

  // mesh dots
  ctx.fillStyle = "#2BC7DD66"
  for (const p of points) ctx.fillRect(p.x * w - 1, p.y * h - 1, 2, 2)

  // face box with corner brackets
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0
  for (const p of points) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y)
  }
  x0 *= w; x1 *= w; y0 *= h; y1 *= h
  const L = Math.min(x1 - x0, y1 - y0) * 0.18
  ctx.strokeStyle = color
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(x0, y0 + L); ctx.lineTo(x0, y0); ctx.lineTo(x0 + L, y0)
  ctx.moveTo(x1 - L, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + L)
  ctx.moveTo(x0, y1 - L); ctx.lineTo(x0, y1); ctx.lineTo(x0 + L, y1)
  ctx.moveTo(x1 - L, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - L)
  ctx.stroke()

  // eye outlines
  ctx.lineWidth = 2.5
  ctx.fillStyle = color + "33"
  for (const eye of [EYE_A, EYE_B]) {
    ctx.beginPath()
    eye.forEach((index, i) => {
      const p = points[index]
      if (i) ctx.lineTo(p.x * w, p.y * h)
      else ctx.moveTo(p.x * w, p.y * h)
    })
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
}

const button = document.querySelector("#cam")
const status = document.querySelector("#status")

let stream
let model
let loop

function stop(
  message = "꺼짐 · 영상은 이 기기에서만 처리됩니다"
) {
  clearInterval(loop)

  stream?.getTracks().forEach(track => {
    track.stop()
  })

  stream = null
  video.srcObject = null

  model?.close()
  model = null

  clearOverlay()
  camView.hidden = true

  button.textContent = "[ 카메라 켜기 ]"
  status.textContent = message
}

window.addEventListener("pagehide", () => stop())

export async function camera(active, notify) {
  if (stream) return stop()

  button.disabled = true
  status.textContent = "카메라 연결 중…"

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: 640,
        height: 480
      },
      audio: false
    })

    video.srcObject = stream

    await video.play()

    camView.hidden = false
    setBadge("얼굴 찾는 중…")

    status.textContent = "눈 감김 감지 모델을 불러오는 중…"

    const {
      FilesetResolver,
      FaceLandmarker
    } = await import("./vision_bundle.mjs")

    const files = await FilesetResolver.forVisionTasks(
      new URL(".", location.href).href.replace(/\/$/, "")
    )

    model = await FaceLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: "./face.task",
        delegate: "CPU"
      },
      runningMode: "VIDEO",
      numFaces: 2,
      outputFaceBlendshapes: true
    })

    if (!stream) return stop()

    button.textContent = "[ 카메라 끄기 ]"

    let since = 0
    let last = 0
    let nextAlert = 0
    let frame = -1

    function check() {
      if (!stream?.active) {
        return stop("카메라 연결이 끊겼습니다")
      }

      const now = performance.now()

      if (now - last > 500) {
        since = 0
        status.textContent = "영상 대기 중"
      }

      if (frame === video.currentTime) return

      frame = video.currentTime
      last = now

      const result = model.detectForVideo(video, now)
      const faces = result.faceBlendshapes
      const marks = result.faceLandmarks

      if (faces.length !== 1) {
        drawInspection(null)
        setBadge(
          faces.length > 1 ? "얼굴이 여러 명 보입니다" : "얼굴이 보이지 않습니다",
          "warn"
        )
      }

      if (faces.length !== 1 || !active()) {
        since = 0

        if (faces.length === 1) {
          const sc = n => faces[0].categories.find(i => i.categoryName === n)?.score || 0
          const c = Math.min(sc("eyeBlinkLeft"), sc("eyeBlinkRight"))
          drawInspection(marks[0], c)
          setBadge(`눈 열림 ${Math.round((1 - c) * 100)}% · 타이머 대기`)
        }

        status.textContent = !faces.length
          ? "얼굴이 보이지 않습니다"
          : faces.length > 1
            ? "얼굴이 여러 명 보입니다"
            : "카메라 준비 완료"

        return
      }

      const score = name =>
        faces[0].categories.find(
          item => item.categoryName === name
        )?.score || 0

      const left = score("eyeBlinkLeft")
      const right = score("eyeBlinkRight")
      const closed = Math.min(left, right)

      drawInspection(marks[0], closed)

      if (closed <= 0.55) {
        since = 0
        status.textContent = "눈 상태 확인 중"
        setBadge(`눈 열림 ${Math.round((1 - closed) * 100)}%`, closed > 0.35 ? "warn" : "")
        return
      }

      since ||= now

      const seconds = ((now - since) / 1000).toFixed(1)

      status.textContent = `눈 감김 ${seconds}초`
      setBadge(`눈 감김 ${seconds}초`, "bad")

      if (
        now - since >= 2000 &&
        now >= nextAlert
      ) {
        notify()
        nextAlert = now + 15000
      }
    }

    loop = setInterval(() => {
      try {
        check()
      } catch (error) {
        console.error(error)

        stop("감지가 중단됐습니다. 다시 시도해 주세요.")
      }
    }, 90)

  } catch (error) {
    console.error(error)

    stop(
      error.name === "NotAllowedError"
        ? "카메라 접근 권한이 없습니다"
        : "카메라를 사용할 수 없습니다"
    )

  } finally {
    button.disabled = false
  }
}