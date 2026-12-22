//! Hardware test stage 1: WSL → usbipd → probe-rs → ESP32-C6 toolchain.
//!
//! Uses no external peripheral: it only writes a counter over RTT every second.
//! `cargo run --bin test_hello`

#![no_std]
#![no_main]

use embassy_executor::Spawner;
use embassy_time::{Duration, Instant, Timer};
use esp_hal::clock::CpuClock;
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

    rprintln!("=== test_hello: ESP32-C6 responds over RTT ===");

    let mut count: u32 = 0;
    loop {
        rprintln!("[test_hello] {} s since boot (tick {})", Instant::now().as_secs(), count);
        count = count.wrapping_add(1);
        Timer::after(Duration::from_secs(1)).await;
    }
}
