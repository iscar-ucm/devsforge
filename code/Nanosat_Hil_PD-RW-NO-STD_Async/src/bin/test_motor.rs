//! Hardware test stage 3: BL4825O via MCPWM0 (PWM=GPIO20 at 20 kHz, DIR=GPIO21).
//!
//! Requires the battery (red 11.1 V to the motor VCC and common ground) and a secured wheel.
//! BL4825O logic is inverted: duty 100 % = stopped/slow, duty 0 % = maximum speed.
//! The ramp never goes below `MIN_DUTY`, so the wheel is never driven to maximum speed.
//! `cargo run --bin test_motor`

#![no_std]
#![no_main]

use embassy_executor::Spawner;
use embassy_time::{Duration, Timer};
use esp_hal::clock::CpuClock;
use esp_hal::gpio::{Level, Output, OutputConfig};
use esp_hal::mcpwm::operator::PwmPinConfig;
use esp_hal::mcpwm::timer::PwmWorkingMode;
use esp_hal::mcpwm::{McPwm, PeripheralClockConfig};
use esp_hal::time::Rate;
use esp_hal::timer::timg::TimerGroup;
use rtt_target::rprintln;

/// Duty at which it starts and to which it returns (wheel as slow as possible).
const SLOWEST_DUTY: u16 = 100;
/// Minimum duty of the ramp (50 % ≈ medium speed).
const MIN_DUTY: u16 = 50;
const STEP: u16 = 5;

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

    rprintln!("=== test_motor: PWM=GPIO20 (20 kHz), DIR=GPIO21 ===");

    let _direction = Output::new(peripherals.GPIO21, Level::High, OutputConfig::default());

    let clock_cfg = PeripheralClockConfig::with_frequency(Rate::from_mhz(32)).unwrap();
    let mut mcpwm = McPwm::new(peripherals.MCPWM0, clock_cfg);
    mcpwm.operator0.set_timer(&mcpwm.timer0);
    let mut pwm_pin = mcpwm
        .operator0
        .with_pin_a(peripherals.GPIO20, PwmPinConfig::UP_ACTIVE_HIGH);
    // Before starting the timer, to avoid passing through duty 0 % (maximum speed)
    pwm_pin.set_timestamp(SLOWEST_DUTY);
    let timer_clock_cfg = clock_cfg
        .timer_clock_with_frequency(99, PwmWorkingMode::Increase, Rate::from_khz(20))
        .unwrap();
    mcpwm.timer0.start(timer_clock_cfg);

    rprintln!("[test_motor] duty={} % (slow wheel). Connect the battery now: the ramp starts in 15 s", SLOWEST_DUTY);
    Timer::after(Duration::from_secs(15)).await;

    loop {
        let mut duty = SLOWEST_DUTY;
        while duty > MIN_DUTY {
            duty -= STEP;
            pwm_pin.set_timestamp(duty);
            rprintln!("[test_motor] duty={} %  (lower duty = faster)", duty);
            Timer::after(Duration::from_secs(1)).await;
        }
        Timer::after(Duration::from_secs(3)).await;
        while duty < SLOWEST_DUTY {
            duty += STEP;
            pwm_pin.set_timestamp(duty);
            rprintln!("[test_motor] duty={} %", duty);
            Timer::after(Duration::from_secs(1)).await;
        }
        Timer::after(Duration::from_secs(3)).await;
    }
}
