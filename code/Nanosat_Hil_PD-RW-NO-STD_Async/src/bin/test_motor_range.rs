//! Hardware test stage 3b: usable duty range of the BL4825O (PWM=GPIO20 at 20 kHz, DIR=GPIO21).
//!
//! Same wiring and precautions as `test_motor`. Single pass:
//! 1. Duty 100 % for 15 s to connect the battery (the wheel starts slow).
//! 2. Drops to 50 % and holds it for 5 s (wheel spinning).
//! 3. Increases by 1 up to 100 % (2 s per step): note the duty at which the wheel stops.
//! 4. Decreases by 1 down to `RESTART_LIMIT` without touching the wheel: note whether it restarts and at which duty.
//! 5. Stays at 50 %: disconnect the battery.
//! `cargo run --bin test_motor_range`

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

const SLOWEST_DUTY: u16 = 100;
const RUNNING_DUTY: u16 = 50;
/// Lowest duty (fastest wheel) tried while searching for the restart point.
const RESTART_LIMIT: u16 = 20;
const STEP_TIME: Duration = Duration::from_secs(2);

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

    rprintln!("=== test_motor_range: PWM=GPIO20 (20 kHz), DIR=GPIO21 ===");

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

    rprintln!("[1/5] duty={} %. Connect the battery now (15 s)", SLOWEST_DUTY);
    Timer::after(Duration::from_secs(15)).await;

    pwm_pin.set_timestamp(RUNNING_DUTY);
    rprintln!("[2/5] duty={} %: the wheel should spin (5 s)", RUNNING_DUTY);
    Timer::after(Duration::from_secs(5)).await;

    rprintln!("[3/5] Increasing by 1: note the duty at which the wheel STOPS");
    for duty in RUNNING_DUTY + 1..=SLOWEST_DUTY {
        pwm_pin.set_timestamp(duty);
        rprintln!("  up    duty={} %", duty);
        Timer::after(STEP_TIME).await;
    }

    rprintln!("[4/5] Decreasing by 1 without touching the wheel: note whether it RESTARTS and at which duty");
    for duty in (RESTART_LIMIT..SLOWEST_DUTY).rev() {
        pwm_pin.set_timestamp(duty);
        rprintln!("  down  duty={} %", duty);
        Timer::after(STEP_TIME).await;
    }

    pwm_pin.set_timestamp(RUNNING_DUTY);
    rprintln!("[5/5] Done: duty={} %. Disconnect the battery (red first, then black).", RUNNING_DUTY);
    loop {
        Timer::after(Duration::from_secs(60)).await;
    }
}
