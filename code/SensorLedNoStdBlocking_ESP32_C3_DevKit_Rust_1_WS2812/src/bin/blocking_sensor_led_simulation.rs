//! Blocking Sensor-Led simulation

#![no_std]
#![no_main]
#![deny(clippy::large_stack_frames)]

// ------------------ Modules ------------------
#[path = "../hardware.rs"]
mod hardware;
#[path = "../led.rs"]
mod led;
#[path = "../sensor.rs"]
mod sensor;

// ------------------ DEVS coupled model ------------------

xdevs::component!(
    ident = BlockingSensorLedSimulation,
    components = {
        led: led::Led,
        sensor: sensor::Sensor,
    },
    couplings = {
        sensor.o_tmp -> led.i_tmp,
    }
);

// ------------------ Main ------------------

use esp_hal::clock::CpuClock;
use esp_hal::time::Rate;
use esp_hal::timer::timg::TimerGroup;
use esp_hal::time::Instant;
use rtt_target::rprintln;
// Added: Libraries exclusively for SensorLed. I2C for the SHTC3 sensor and RMT for the WS2812 LED
use esp_hal::i2c::master::I2c;
use esp_hal::rmt::{Rmt, TxChannelConfig, TxChannelCreator};

#[panic_handler]
fn panic(panic_info: &core::panic::PanicInfo) -> ! {
    rprintln!("{}", panic_info);
    loop {}
}

esp_bootloader_esp_idf::esp_app_desc!();

#[allow(clippy::large_stack_frames)]
#[esp_hal::main]
fn main() -> ! {
    rtt_target::rtt_init_print!();

    let config = esp_hal::Config::default().with_cpu_clock(CpuClock::max());
    let peripherals = esp_hal::init(config);

    // Added: Reserve GPIOs used by SPI flash (not available for general use)
    let _ = peripherals.GPIO11;
    let _ = peripherals.GPIO12;
    let _ = peripherals.GPIO13;
    let _ = peripherals.GPIO14;
    let _ = peripherals.GPIO15;
    let _ = peripherals.GPIO16;
    let _ = peripherals.GPIO17;
    
    // Initialize timer and runtime
    let timg0 = TimerGroup::new(peripherals.TIMG0);
    let sw_interrupt =
        esp_hal::interrupt::software::SoftwareInterruptControl::new(peripherals.SW_INTERRUPT);
    esp_rtos::start(timg0.timer0, sw_interrupt.software_interrupt0);

    rprintln!("=== xDEVS No-Std Simulation: BlockingSensorLedSimulation ===");

    // ------------------ Hardware initialization ------------------

	// Added: Configuration
    const SIM_TIME: f64 = 30.0; // Simulation time in seconds
    const MEASURE_PERIOD: f64 = 1.0; // Sensor sampling period (seconds)

    rprintln!("Parameters:");
    rprintln!("  Simulation time: {} s", SIM_TIME);
    rprintln!("  Sensor period: {} s", MEASURE_PERIOD);
    
	// Added: Initialization
    rprintln!("Initializing hardware...");

    // I2C for the SHTC3 sensor (SDA=GPIO10, SCL=GPIO8)
    let i2c = I2c::new(peripherals.I2C0, esp_hal::i2c::master::Config::default())
        .unwrap()
        .with_sda(peripherals.GPIO10)
        .with_scl(peripherals.GPIO8);
    let sensor_hw = shtcx::shtc3(i2c);
    let delay = esp_hal::delay::Delay::new();

    // RMT for the WS2812 LED on GPIO2 (ESP32-C3-DevKitC-RUST-1)
    let rmt = Rmt::new(peripherals.RMT, Rate::from_mhz(80)).unwrap();
    let channel = rmt
        .channel0
        .configure_tx(&TxChannelConfig::default().with_clk_divider(1))
        .unwrap()
        .with_pin(peripherals.GPIO2);

    rprintln!("Hardware initialized successfully");

    // ------------------ DEVS Models ------------------

	// Added: Models
    let led_model = led::Led::new(led::LedState {
        channel: Some(channel),
        sigma: f64::INFINITY,
    });
    let sensor_model = sensor::Sensor::new(sensor::SensorState {
        temperature_prev: 0.0,
        sensor: sensor_hw,
        delay,
        period: MEASURE_PERIOD,
        sigma: MEASURE_PERIOD,
    });
    let coupled_model = BlockingSensorLedSimulation::new(led_model, sensor_model);

    // ------------------ Simulation ------------------

    // Added: Simulator
    let mut simulator = xdevs::simulator::Simulator::new(coupled_model);
    let sim_config = xdevs::simulator::Config::new(0.0, SIM_TIME, 1.0, None);

    rprintln!("Simulation configured! (SIM_TIME={}s)", SIM_TIME);
    rprintln!("Starting simulation loop...");
	
    // Added: Simulation
    // Real-time simulation with busy-wait (blocking)
    simulator.simulate_rt(
        &sim_config,
        |t, t_until, _| {
            let t_wait = if t_until > t { t_until - t } else { 0.0 };
            let now = Instant::now();
            while now.elapsed().as_millis() < (t_wait * 1000.0) as u64 {}
            t_until
        },
        |_| {},
    );

    rprintln!("Simulation finished!");

    loop {
        let now = Instant::now();
        while now.elapsed().as_millis() < 5000 {}
    }
}
