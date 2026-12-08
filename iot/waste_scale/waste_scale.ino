/*
 * WASTE smart scale: ESP32 + HX711 load cell.
 *
 * Put waste on the scale. When the weight holds steady, the scale sends one
 * reading to the backend (POST /iot/readings, contract §6). The kitchen screen
 * shows it as "pending" and staff choose the ingredient and reason.
 * Lift the waste off before the next reading.
 *
 * Libraries: "HX711" by Bogdan Necula (bogde), ArduinoJson 7.
 * Board: any ESP32 dev board. Wiring and calibration: see iot/README.md.
 */
#include <Arduino.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <HX711.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

#include "secrets.h"

// ---- pins ----
constexpr int HX711_DOUT = 16;
constexpr int HX711_SCK = 4;
constexpr int TARE_BUTTON = 0;  // the BOOT button on most dev boards
constexpr int STATUS_LED = 2;

// ---- calibration ----
// Raw units per kilogram. Find it with the steps in README.md and replace this value.
constexpr float CALIBRATION_FACTOR = 21500.0f;

// ---- reading rules ----
constexpr float MIN_WEIGHT_KG = 0.02f;     // below this the scale counts as empty
constexpr float STABLE_BAND_KG = 0.005f;   // weight must stay within ±5 g ...
constexpr unsigned long STABLE_MS = 1500;  // ... for this long before it is sent
constexpr unsigned long WIFI_RETRY_MS = 10000;

HX711 scale;
bool sentForThisLoad = false;
float stableWeight = 0;
unsigned long stableSince = 0;
unsigned long lastWifiTry = 0;

void blink(int times, int ms) {
  for (int i = 0; i < times; i++) {
    digitalWrite(STATUS_LED, HIGH);
    delay(ms);
    digitalWrite(STATUS_LED, LOW);
    delay(ms);
  }
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - lastWifiTry < WIFI_RETRY_MS && lastWifiTry != 0) return;
  lastWifiTry = millis();
  Serial.printf("Connecting to Wi-Fi %s\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  for (int i = 0; i < 20 && WiFi.status() != WL_CONNECTED; i++) delay(500);
  Serial.println(WiFi.status() == WL_CONNECTED ? "Wi-Fi connected" : "Wi-Fi not connected yet");
}

/** Sends one reading. Returns true when the backend answers 201. */
bool sendReading(float weightKg) {
  if (WiFi.status() != WL_CONNECTED) return false;

  JsonDocument body;
  body["device_id"] = DEVICE_ID;
  body["weight_kg"] = roundf(weightKg * 1000.0f) / 1000.0f;  // grams precision
  String payload;
  serializeJson(body, payload);

  const String url = String(API_BASE_URL) + "/iot/readings";
  HTTPClient http;
  WiFiClientSecure secure;
  WiFiClient plain;
  if (url.startsWith("https://")) {
#ifdef ROOT_CA
    secure.setCACert(ROOT_CA);
#else
    secure.setInsecure();  // local demo only: define ROOT_CA in secrets.h for real use
#endif
    http.begin(secure, url);
  } else {
    http.begin(plain, url);
  }
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Token", DEVICE_TOKEN);
  const int status = http.POST(payload);
  Serial.printf("POST %s -> %d\n", payload.c_str(), status);
  http.end();
  return status == 201;
}

void setup() {
  Serial.begin(115200);
  pinMode(STATUS_LED, OUTPUT);
  pinMode(TARE_BUTTON, INPUT_PULLUP);

  scale.begin(HX711_DOUT, HX711_SCK);
  scale.set_scale(CALIBRATION_FACTOR);
  Serial.println("Taring: keep the scale empty");
  scale.tare(20);

  connectWifi();
  blink(2, 150);
}

void loop() {
  connectWifi();

  if (digitalRead(TARE_BUTTON) == LOW) {
    Serial.println("Tare");
    scale.tare(20);
    sentForThisLoad = false;
    delay(400);
    return;
  }

  if (!scale.wait_ready_timeout(500)) return;
  const float weight = scale.get_units(5);

  // Scale emptied: ready for the next load.
  if (weight < MIN_WEIGHT_KG) {
    sentForThisLoad = false;
    stableSince = 0;
    return;
  }
  if (sentForThisLoad) return;

  // Wait until the weight stops moving, then send it once.
  if (stableSince == 0 || fabsf(weight - stableWeight) > STABLE_BAND_KG) {
    stableWeight = weight;
    stableSince = millis();
    return;
  }
  if (millis() - stableSince < STABLE_MS) return;

  if (sendReading(stableWeight)) {
    sentForThisLoad = true;
    blink(1, 400);
  } else {
    blink(3, 100);  // failed: it retries while the weight stays on the scale
    delay(2000);
  }
}
