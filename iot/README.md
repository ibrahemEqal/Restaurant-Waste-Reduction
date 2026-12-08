# WASTE smart scale (ESP32 + HX711)

A kitchen scale that sends each weighed portion of waste to the backend. Staff then pick the ingredient and reason on the kitchen **Scale** screen (`/kitchen/scale`). Bonus task FE-7.4; the app works without it (the Scale screen has a "simulate" button).

## Parts
- ESP32 dev board (any with Wi-Fi)
- Load cell (5 kg or 10 kg bar type) + HX711 amplifier board
- A flat plate on top and a base, plus jumper wires and USB power

## Wiring
| HX711 | ESP32 |
|---|---|
| VCC | 3V3 |
| GND | GND |
| DT (DOUT) | GPIO 16 |
| SCK | GPIO 4 |

Load cell to HX711: red → E+, black → E−, white → A−, green → A+ (if the weight reads negative, swap A− and A+).

The BOOT button (GPIO 0) tares the scale. The on-board LED (GPIO 2) blinks once when a reading is sent and three times when sending fails.

## Setup
1. Arduino IDE 2: add the ESP32 boards package, then install the libraries **HX711** (Bogdan Necula) and **ArduinoJson** 7.
2. Copy `waste_scale/secrets.example.h` to `waste_scale/secrets.h` and fill in Wi-Fi, `API_BASE_URL`, `DEVICE_ID` and `DEVICE_TOKEN` (ask BE for the token). `secrets.h` is git-ignored: never commit it.
3. For a deployed backend, paste its root certificate into `ROOT_CA` so TLS is verified.
4. Upload `waste_scale/waste_scale.ino` and open the Serial Monitor at 115200.

## Calibration
1. Upload with `CALIBRATION_FACTOR = 1`, empty scale, let it tare.
2. Put a known weight on it (e.g. a 1 kg bag of rice) and note the number printed by `get_units` (add `Serial.println(weight)` in `loop()` while calibrating).
3. `CALIBRATION_FACTOR` = that number ÷ the known weight in kg. Put it back in the sketch and upload again.

## What it sends
`POST {API_BASE_URL}/iot/readings` with header `X-Device-Token` and body:
```json
{ "device_id": "kitchen-scale-1", "weight_kg": 0.742 }
```
One reading per load: the weight must stay within ±5 g for 1.5 s, and the scale must be emptied before the next reading. Contract: `docs/API_CONTRACT.md` §6.
