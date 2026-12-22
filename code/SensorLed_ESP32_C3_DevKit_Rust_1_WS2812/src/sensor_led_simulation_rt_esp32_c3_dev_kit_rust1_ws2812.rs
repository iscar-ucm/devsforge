/*
 * DEVS Board-Level Model: Sensor and LED System with ESP32_C3_DevKit_Rust_1_WS2812
 */

use xdevs::{impl_coupled, modeling::Coupled};

pub mod hardware;
pub mod rt;
pub mod led;
pub mod led_imp;
pub mod sensor;
pub mod sensor_imp;

pub use led::Led;
pub use sensor::Sensor;

pub struct SensorLedSimulationRtEsp32C3DevKitRust1Ws2812 {
    coupled: Coupled,
}

impl SensorLedSimulationRtEsp32C3DevKitRust1Ws2812 {
    /// Creates the coupled system with configurable parameters.
    pub fn new(name: &str, sensor_period: f64, threshold_warm: f64, threshold_hot: f64) -> Self {
        let mut coupled = Coupled::new(name);

        // Important! Complete parameters for each of the following constructors:
        let led = Led::new("led", threshold_warm, threshold_hot);
        let sensor = Sensor::new("sensor", sensor_period);

        coupled.add_component(Box::new(led));
        coupled.add_component(Box::new(sensor));

        // Internal couplings
        coupled.add_ic("sensor", "o_tmp", "led", "i_tmp");

        Self { coupled }
    }
}

impl_coupled!(SensorLedSimulationRtEsp32C3DevKitRust1Ws2812);

fn main() -> anyhow::Result<()> {
    // Initialize ESP-IDF runtime (logger, allocator, etc.)
    esp_idf_svc::sys::link_patches();
    esp_idf_svc::log::EspLogger::initialize_default();

    log::info!("=== xDEVS RT Simulation: SensorLedSimulationRtEsp32C3DevKitRust1Ws2812 ===");
    log::info!("Initializing hardware...");

    // Initialize hardware
    hardware::init_hardware()?;

    // Simulation parameters (configurable)
    let time_scale = 1.0;          // 1.0 = real time
    let sensor_period = 1.0;       // Read every 1 second
    let threshold_warm = 29.5;     // °C: below = Blue
    let threshold_hot = 30.5;      // °C: above = Red, in between = Green

    log::info!("Parameters:");
    log::info!("  Time scale: {time_scale}x");
    log::info!("  Sensor period: {sensor_period} s");
    log::info!("  Warm threshold: {threshold_warm} °C");
    log::info!("  Hot threshold: {threshold_hot} °C");
    
    // Create DEVS coupled model
    // TODO: Complete constructor parameters
    let system = SensorLedSimulationRtEsp32C3DevKitRust1Ws2812::new(
        "sensor_led_simulation_rt_esp32_c3_dev_kit_rust1_ws2812",
        sensor_period,
        threshold_warm,
        threshold_hot,
    );
    let coupled: Coupled = system.into();

    // Create simple RT coordinator (uses std::thread::sleep instead of tokio)
    let mut simulator = rt::SimpleRtCoordinator::new(coupled, time_scale);

    // Run simulation
    log::info!("Starting simulation loop...");
    //simulator.simulate(f64::INFINITY);
    simulator.simulate(120.0); // Simulate for 120 seconds for testing

    Ok(())
}