//! Hardware test stage 2: BNO055 on I2C0 (SDA=GPIO18, SCL=GPIO19), NDOF mode.
//!
//! USB power is enough (the BNO055 is powered from the 5V pin). Prints every 0.5 s the
//! calibration status (0..3 per subsystem), the quaternion and the angular velocity in deg/s.
//! `cargo run --bin test_bno055`

#![no_std]
#![no_main]

use bno055::{BNO055OperationMode, Bno055};
use embassy_executor::Spawner;
use embassy_time::{Duration, Timer};
use esp_hal::clock::CpuClock;
use esp_hal::i2c::master::I2c;
use esp_hal::timer::timg::TimerGroup;
use rtt_target::rprintln;

#[panic_handler]
fn panic(panic_info: &core::panic::PanicInfo) -> ! {
    rprintln!("{}", panic_info);
    loop {}
}

esp_bootloader_esp_idf::esp_app_desc!();

#[esp_rtos::main]
async fn main(_spawner: Spawner) -> ! {
    rtt_target::rtt_init_print!();

    let config = esp_hal::Config::default().with_cpu_clock(CpuClock::max());
    let peripherals = esp_hal::init(config);
    let timg0 = TimerGroup::new(peripherals.TIMG0);
    let sw_interrupt =
        esp_hal::interrupt::software::SoftwareInterruptControl::new(peripherals.SW_INTERRUPT);
    esp_rtos::start(timg0.timer0, sw_interrupt.software_interrupt0);

    rprintln!("=== test_bno055: SDA=GPIO18, SCL=GPIO19 ===");

    let i2c = I2c::new(peripherals.I2C0, esp_hal::i2c::master::Config::default())
        .unwrap()
        .with_sda(peripherals.GPIO18)
        .with_scl(peripherals.GPIO19)
        .into_async();
    let mut delay = esp_hal::delay::Delay::new();
    let mut imu = Bno055::new(i2c);

    // `new` uses 0x29; if it does not respond, try 0x28 with `.with_alternative_address()`
    if let Err(e) = imu.init(&mut delay) {
        panic!("[test_bno055] BNO055 does not respond on I2C (check wiring and address): {:?}", e);
    }
    imu.set_mode(BNO055OperationMode::NDOF, &mut delay)
        .expect("[test_bno055] Failed to set NDOF mode");
    rprintln!("[test_bno055] BNO055 initialized in NDOF. Move the board to calibrate.");

    loop {
        match imu.get_calibration_status() {
            Ok(c) => {
                rprintln!("calib sys={} gyr={} acc={} mag={}", c.sys, c.gyr, c.acc, c.mag);
            }
            Err(e) => {
                rprintln!("calib: error {:?}", e);
            }
        }
        match (imu.quaternion(), imu.gyro_data()) {
            (Ok(q), Ok(w)) => {
                rprintln!(
                    "q=({:.3}, {:.3}, {:.3}, {:.3})  w[deg/s]=({:.2}, {:.2}, {:.2})",
                    q.s, q.v.x, q.v.y, q.v.z, w.x, w.y, w.z
                );
            }
            _ => {
                rprintln!("[test_bno055] Read error");
            }
        }
        Timer::after(Duration::from_millis(500)).await;
    }
}
