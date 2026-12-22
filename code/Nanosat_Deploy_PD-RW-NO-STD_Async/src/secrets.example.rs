//! Template for `secrets.rs`: copy it to `src/secrets.rs` and fill in your own values.
//! `secrets.rs` is in `.gitignore`: credentials are not version-controlled.

/// 2.4 GHz WiFi network (the ESP32-C6 does not support 5 GHz).
pub const WIFI_SSID: &str = "YOUR_WIFI_SSID";
pub const WIFI_PASSWORD: &str = "YOUR_WIFI_PASSWORD";

/// IP of the PC running Mosquitto, on the same network as the board.
pub const BROKER_IP: [u8; 4] = [192, 168, 1, 144];
pub const BROKER_PORT: u16 = 1883;
