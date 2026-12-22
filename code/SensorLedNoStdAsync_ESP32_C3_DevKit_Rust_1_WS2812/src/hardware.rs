//! Hardware module: utilities for the ESP32-C3 WS2812 LED.
//!
//! Hardware initialization (RMT, I2C) is done directly in main
//! because esp-hal peripherals have lifetimes tied to the scope of main.

#![allow(dead_code)]

use esp_hal::gpio::Level;
use esp_hal::rmt::PulseCode;

// WS2812 timing at 80MHz RMT clock (1 tick = 12.5ns)
const T0H: u16 = 28; // 350ns
const T0L: u16 = 72; // 900ns
const T1H: u16 = 72; // 900ns
const T1L: u16 = 28; // 350ns

/// WS2812 LED color
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum LedColor {
    Blue,
    Green,
    Red,
    Off,
}

impl LedColor {
    /// Returns the RGB values of the color.
    pub fn to_rgb(self) -> (u8, u8, u8) {
        match self {
            LedColor::Blue => (0, 0, 255),
            LedColor::Green => (0, 255, 0),
            LedColor::Red => (255, 0, 0),
            LedColor::Off => (0, 0, 0),
        }
    }
}

/// Encodes an RGB color into WS2812 pulses (GRB order, 24 bits + end marker).
pub fn ws2812_encode(r: u8, g: u8, b: u8) -> [PulseCode; 25] {
    let color: u32 = ((g as u32) << 16) | ((r as u32) << 8) | (b as u32);
    let mut data = [PulseCode::default(); 25];
    for i in 0..24 {
        let bit = (color >> (23 - i)) & 1;
        data[i] = if bit == 1 {
            PulseCode::new(Level::High, T1H, Level::Low, T1L)
        } else {
            PulseCode::new(Level::High, T0H, Level::Low, T0L)
        };
    }
    data[24] = PulseCode::end_marker();
    data
}
