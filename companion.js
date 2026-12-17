const dino = String.raw`               _____
             .'     '-.
            /   @      '--.
            |            . )
            |     '-------'
            |   /
        /\  |   |
     /\/  \_/   |__
    /    .       __)
 __/  .          |
(______    ___   /
       |  |   |  |
       |__|   |__|`

const eyes = {
  idle: "o", focus: "o", happy: "^", excited: "*",
  sleeping: "-", drowsy: "O", thinking: ".", error: "x", loading: "-"
}

export function createAsciiCompanion(element) {
  let state = "idle"
  let reduced = false
  let gaze = "o"
  let blink = false
  const preference = matchMedia("(prefers-reduced-motion: reduce)")
  const stage = element.parentElement

  function draw() {
    let eye = eyes[state]
    if (!reduced && !preference.matches && ["idle", "focus"].includes(state)) {
      eye = blink ? "-" : gaze
    }
    const mark = {sleeping: "z Z", drowsy: "!!", excited: "<3", thinking: "..."}[state]
    element.textContent = "                    " + (mark || "") + "\n" + dino.replace("@", eye)
  }

  stage.onpointermove = event => {
    const box = stage.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    gaze = x < 0.3 ? "<" : x > 0.7 ? ">" : "o"
    draw()
  }
  stage.onpointerleave = () => {
    gaze = "o"
    draw()
  }
  setInterval(() => {
    if (reduced || preference.matches) return
    blink = true
    draw()
    setTimeout(() => { blink = false; draw() }, 150)
  }, 4200)
  preference.addEventListener("change", draw)
  draw()
  return {
    setState(next) {
      state = Object.hasOwn(eyes, next) ? next : "idle"
      draw()
    },
    setReducedMotion(value) {
      reduced = value
      draw()
    }
  }
}
