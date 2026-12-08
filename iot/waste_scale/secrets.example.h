// Copy this file to secrets.h (git-ignored) and fill in your values.
#pragma once

#define WIFI_SSID "your-wifi-name"
#define WIFI_PASSWORD "your-wifi-password"

// Backend base URL, without a trailing slash.
#define API_BASE_URL "https://your-backend.example.com/api/v1"

// Must match the device token the backend expects in X-Device-Token.
#define DEVICE_TOKEN "replace-with-device-token"
#define DEVICE_ID "kitchen-scale-1"

// Optional: PEM root certificate of the backend's TLS chain.
// Leave it undefined only for a local demo; then TLS is not verified.
// #define ROOT_CA "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----\n"
