# PICO Mini 🦖

**English** · [한국어](#한국어)

A study-focus desk companion. A website watches your eyes through the webcam and runs a focus timer. A small dino-shaped device on your desk shows the timer, lights up, and warns you when you look drowsy.

School project: 창의 IT 프로젝트 (Creative IT Project)

**Live site:** https://serin30.github.io/pico/ (open in **Chrome or Edge on a computer**)

---

## English

### What it does

- **Website (runs in Chrome):** MediaPipe Face Landmarker finds your face and eyes, shows the live camera with an inspection overlay, and gives an eye-closed score. Eyes closed for more than 2 seconds triggers an alert. It also has a focus timer and study history. The face model runs locally; your video never leaves your computer.
- **Device (ESP32-C5):** a 128x64 OLED shows an animated dino, the timer, a progress bar and a status text. 3 LEDs show the state. 2 buttons control the timer.
- **Link:** one USB-C cable carries power and data. The website talks to the board with Web Serial.

### System overview

![System diagram](docs/2_system_diagram.png)

### How to use

1. Plug the device into your computer with the USB-C cable (use the right-hand "USB" port of the board).
2. Open https://serin30.github.io/pico/ in Chrome or Edge.
3. Allow camera access.
4. Click the connect button and choose the board's serial port.
5. Start a study session. The device shows the timer and the LEDs follow the state.

Button 1 (tap) = start / pause. Button 2 (hold) = finish.

| State | LED | Meaning |
|---|---|---|
| STUDY | solid green | focus time |
| REST | solid blue | break |
| ALERT | flashing red | eyes closed too long |
| DONE | slow green blink | session finished |

The link times out after 10 seconds without data; LEDs only work while the website is connected.

### Hardware

| Part | Notes |
|---|---|
| ESP32-C5 board | DOIT ESPC5-32 H4 |
| OLED | SSD1306 128x64, I2C address 0x3C |
| 2 push buttons | |
| 3 LEDs | green, blue, red |
| 3 resistors | 330 Ω, one per LED |
| mini breadboard + jumper wires | |
| USB-C cable | power + data |

**Pin map**

| Function | Pin |
|---|---|
| OLED VCC / GND | 3V3 / GND |
| OLED SCL | GPIO24 |
| OLED SDA | GPIO23 |
| Button 1 (tap) | GPIO4 to GND (INPUT_PULLUP) |
| Button 2 (hold) | GPIO5 to GND (INPUT_PULLUP) |
| Green LED | GPIO3 |
| Blue LED | GPIO0 |
| Red LED | GPIO1 |

Each LED: GPIO → 330 Ω resistor → LED anode (long leg); cathode (short leg) → GND.

![Wiring diagram](docs/1_wiring_diagram.png)

### Firmware

1. Install **Arduino IDE** and the board support for ESP32.
2. In Library Manager install **Adafruit GFX Library** and **Adafruit SSD1306** (choose "Install all" for dependencies).
3. Open `PicoAnim/PicoAnim.ino`.
4. Settings: Board **ESP32C5 Dev Module**, **USB CDC On Boot: Enabled**, Upload Speed **115200**.
5. Select the port of the right-hand USB connector and upload. If upload fails, hold BOOT, tap RESET, then release BOOT (download mode).

### Serial protocol (115200 baud)

The website sends `PICO,<STATE>,<seconds>[,<total>]`, for example `PICO,STUDY,1500`.

The board replies `PICO_READY`, `PICO_OK`, `PICO_BAD`, and sends `PICO_TAP` (button 1) and `PICO_HOLD` (button 2).

### Case (3D print)

Three parts: body, face plate, back cover. Printed on a Creality Ender-3 V3 SE, 0.4 mm nozzle, PLA, 0.20 mm layers, no supports. Body is 76 x 80 x 90 mm.

![Case structure](docs/3_case_structure.png)

### Website files

`index.html`, `app.js`, `companion.js`, `eye.js`, `usb.js`, `style.css`, plus the MediaPipe files (`vision_bundle.mjs`, `face.task`, `vision_wasm_*`). It is hosted with GitHub Pages from the `main` branch, root folder. To run locally, serve the folder (for example `python3 -m http.server`) and open `http://localhost:8000`; Web Serial needs https or localhost.

---

## 한국어

### 소개

공부 집중을 도와주는 책상 위 친구입니다. 웹사이트가 웹캠으로 눈을 살피며 집중 타이머를 돌리고, 책상 위의 작은 공룡 기기가 타이머를 보여 주고 LED를 켜며 졸면 경고를 줍니다.

학교 프로젝트: 창의 IT 프로젝트

**웹사이트:** https://serin30.github.io/pico/ (**컴퓨터의 Chrome 또는 Edge**에서 여세요)

### 기능

- **웹사이트(Chrome):** MediaPipe Face Landmarker가 얼굴과 눈을 찾고, 카메라 화면 위에 검사 표시를 그리며, 눈 감김 점수를 계산합니다. 눈을 2초 넘게 감으면 경고합니다. 집중 타이머와 공부 기록도 있습니다. 얼굴 모델은 내 컴퓨터에서만 실행되며 영상은 밖으로 나가지 않습니다.
- **기기(ESP32-C5):** 128x64 OLED에 움직이는 공룡, 타이머, 진행 막대, 상태 글자를 보여 줍니다. LED 3개가 상태를 알려 주고, 버튼 2개로 타이머를 조작합니다.
- **연결:** USB-C 케이블 하나로 전원과 데이터를 모두 보냅니다. 웹사이트는 Web Serial로 보드와 통신합니다.

### 시스템 구조

![시스템 구조](docs/2_system_diagram_ko.png)

### 사용 방법

1. USB-C 케이블로 기기를 컴퓨터에 연결합니다 (보드 오른쪽 "USB" 포트 사용).
2. Chrome 또는 Edge에서 https://serin30.github.io/pico/ 를 엽니다.
3. 카메라 접근을 허용합니다.
4. 연결 버튼을 누르고 보드의 시리얼 포트를 선택합니다.
5. 공부를 시작하면 기기에 타이머가 나타나고 LED가 상태를 따라갑니다.

버튼 1(짧게) = 시작 / 일시정지, 버튼 2(길게) = 종료.

| 상태 | LED | 의미 |
|---|---|---|
| STUDY | 초록 켜짐 | 집중 시간 |
| REST | 파랑 켜짐 | 휴식 |
| ALERT | 빨강 깜빡임 | 눈을 너무 오래 감음 |
| DONE | 초록 천천히 깜빡임 | 세션 종료 |

10초 동안 데이터가 없으면 연결이 끊긴 것으로 처리하며, LED는 웹사이트와 연결된 동안에만 동작합니다.

### 하드웨어

| 부품 | 비고 |
|---|---|
| ESP32-C5 보드 | DOIT ESPC5-32 H4 |
| OLED | SSD1306 128x64, I2C 주소 0x3C |
| 푸시 버튼 2개 | |
| LED 3개 | 초록, 파랑, 빨강 |
| 저항 3개 | 330 Ω, LED마다 하나 |
| 미니 브레드보드 + 점퍼선 | |
| USB-C 케이블 | 전원 + 데이터 |

**핀 연결**

| 기능 | 핀 |
|---|---|
| OLED VCC / GND | 3V3 / GND |
| OLED SCL | GPIO24 |
| OLED SDA | GPIO23 |
| 버튼 1 (짧게) | GPIO4 → GND (INPUT_PULLUP) |
| 버튼 2 (길게) | GPIO5 → GND (INPUT_PULLUP) |
| 초록 LED | GPIO3 |
| 파랑 LED | GPIO0 |
| 빨강 LED | GPIO1 |

LED마다: GPIO → 330 Ω 저항 → LED 애노드(긴 다리), 캐소드(짧은 다리) → GND.

![회로 연결도](docs/1_wiring_diagram_ko.png)

### 펌웨어

1. **Arduino IDE**와 ESP32 보드 지원을 설치합니다.
2. 라이브러리 매니저에서 **Adafruit GFX Library**와 **Adafruit SSD1306**을 설치합니다 (의존 라이브러리도 "Install all").
3. `PicoAnim/PicoAnim.ino`를 엽니다.
4. 설정: 보드 **ESP32C5 Dev Module**, **USB CDC On Boot: Enabled**, Upload Speed **115200**.
5. 오른쪽 USB 단자의 포트를 선택하고 업로드합니다. 실패하면 BOOT를 누른 채 RESET을 눌렀다 놓고, BOOT를 놓으세요 (다운로드 모드).

### 시리얼 프로토콜 (115200 baud)

웹사이트가 `PICO,<STATE>,<초>[,<전체>]` 형식으로 보냅니다. 예: `PICO,STUDY,1500`

보드는 `PICO_READY`, `PICO_OK`, `PICO_BAD`로 응답하고, 버튼을 누르면 `PICO_TAP`(버튼 1), `PICO_HOLD`(버튼 2)를 보냅니다.

### 케이스 (3D 프린트)

몸통, 얼굴판, 뒷덮개 3개 부품입니다. Creality Ender-3 V3 SE, 노즐 0.4 mm, PLA, 층 높이 0.20 mm, 서포트 없음으로 출력합니다. 몸통 크기는 76 x 80 x 90 mm입니다.

![케이스 구조](docs/3_case_structure_ko.png)

### 웹사이트 파일

`index.html`, `app.js`, `companion.js`, `eye.js`, `usb.js`, `style.css`와 MediaPipe 파일(`vision_bundle.mjs`, `face.task`, `vision_wasm_*`)로 이루어져 있습니다. GitHub Pages의 `main` 브랜치, 루트 폴더로 배포합니다. 내 컴퓨터에서 실행하려면 폴더를 서버로 띄우고(예: `python3 -m http.server`) `http://localhost:8000`을 여세요. Web Serial은 https 또는 localhost에서만 동작합니다.
