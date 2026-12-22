use esp_idf_hal::peripherals::Peripherals;
use esp_idf_hal::rmt::config::TransmitConfig;
use esp_idf_hal::rmt::{FixedLengthSignal, PinState, Pulse, TxRmtDriver};
use esp_idf_hal::temp_sensor::config::Config as TempSensorConfig;
use esp_idf_hal::temp_sensor::TempSensorDriver;
use esp_idf_hal::units::Hertz;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

/// WS2812 LED color
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum LedColor {
    Blue,
    Green,
    Red,
    Off,
}

/// WS2812 LED controller
pub struct LedController {
    tx: TxRmtDriver<'static>,
    ticks_hz: Hertz,
}

/// Temperature sensor
pub struct TempSensor {
    driver: TempSensorDriver<'static>,
}

// Global hardware accessible from the DEVS models
static LED_CONTROLLER: OnceLock<Mutex<LedController>> = OnceLock::new();
static TEMP_SENSOR_HW: OnceLock<Mutex<TempSensor>> = OnceLock::new();

/// Initializes all ESP32-C3 hardware (LED and temperature sensor).
/// Must be called exactly once at program start.
pub fn init_hardware() -> anyhow::Result<()> {
    let peripherals = Peripherals::take()?;

    // Initialize RGB LED (WS2812) via RMT
    log::info!("Initializing RGB LED via RMT...");
    let rmt_config = TransmitConfig::new().clock_divider(1);
    let tx = TxRmtDriver::new(
        peripherals.rmt.channel0,
        peripherals.pins.gpio2,
        &rmt_config,
    )?;
    let ticks_hz = tx.counter_clock()?;
    let led_ctrl = LedController { tx, ticks_hz };

    // Turn the LED off at startup
    LED_CONTROLLER
        .set(Mutex::new(led_ctrl))
        .map_err(|_| anyhow::anyhow!("LED_CONTROLLER already initialized"))?;
    set_led_color(LedColor::Off)?;

    // Initialize internal temperature sensor
    log::info!("Initializing internal temperature sensor...");
    let mut temp_config = TempSensorConfig::new();
    temp_config.range_min = 20;
    temp_config.range_max = 100;
    let mut temp_driver = TempSensorDriver::new(&temp_config, peripherals.temp_sensor)?;
    temp_driver.enable()?;
    let temp_sensor = TempSensor { driver: temp_driver };

    TEMP_SENSOR_HW
        .set(Mutex::new(temp_sensor))
        .map_err(|_| anyhow::anyhow!("TEMP_SENSOR_HW already initialized"))?;

    log::info!("Hardware initialized successfully");
    Ok(())
}

/// Reads the current temperature from the internal sensor (in degrees Celsius).
pub fn read_temperature() -> anyhow::Result<f64> {
    let sensor = TEMP_SENSOR_HW
        .get()
        .ok_or_else(|| anyhow::anyhow!("Sensor not initialized"))?;
    let guard = sensor.lock().unwrap();
    let temp = guard.driver.get_celsius()? as f64;
    Ok(temp)
}

/// Sets the WS2812 LED color.
pub fn set_led_color(color: LedColor) -> anyhow::Result<()> {
    let ctrl = LED_CONTROLLER
        .get()
        .ok_or_else(|| anyhow::anyhow!("LED not initialized"))?;
    let mut guard = ctrl.lock().unwrap();

    let (r, g, b) = match color {
        LedColor::Blue => (0, 0, 255),
        LedColor::Green => (0, 255, 0),
        LedColor::Red => (255, 0, 0),
        LedColor::Off => (0, 0, 0),
    };

    let ticks_hz = guard.ticks_hz;
    ws2812_set_color(&mut guard.tx, ticks_hz, r, g, b)
}

/// Sends an RGB color to the WS2812 LED using the RMT peripheral.
fn ws2812_set_color(
    tx: &mut TxRmtDriver,
    ticks_hz: Hertz,
    r: u8,
    g: u8,
    b: u8,
) -> anyhow::Result<()> {
    // WS2812 uses GRB order
    let color: u32 = ((g as u32) << 16) | ((r as u32) << 8) | (b as u32);

    let t0h = Pulse::new_with_duration(ticks_hz, PinState::High, &Duration::from_nanos(350))?;
    let t0l = Pulse::new_with_duration(ticks_hz, PinState::Low, &Duration::from_nanos(900))?;
    let t1h = Pulse::new_with_duration(ticks_hz, PinState::High, &Duration::from_nanos(900))?;
    let t1l = Pulse::new_with_duration(ticks_hz, PinState::Low, &Duration::from_nanos(350))?;

    let mut signal = FixedLengthSignal::<24>::new();
    for i in 0..24u32 {
        let bit = (color >> (23 - i)) & 1;
        if bit == 1 {
            signal.set(i as usize, &(t1h, t1l))?;
        } else {
            signal.set(i as usize, &(t0h, t0l))?;
        }
    }

    tx.start_blocking(&signal)?;
    Ok(())
}
