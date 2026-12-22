//! Async DT Data-Source simulation (ESP32-C6)
//!
//! DT as a data source, running on the board: the `ImuDt` twin of the BNO055 and
//! the CCU combine simulated and real information (PT = BNO055). `pt_in` reads the sensor,
//! `pt_cfg_out` applies the sampling period requested by the CCU and `y_out` emits the Y output over RTT.

#![no_std]
#![no_main]
#![deny(clippy::large_stack_frames)]

// ------------------ Modules ------------------
#[path = "../hardware.rs"]
mod hardware;
#[path = "../imu_dt.rs"]
mod imu_dt;
#[path = "../ccu.rs"]
mod ccu;
#[path = "../types.rs"]
mod types;

// ------------------ Handlers ------------------
#[path = "../pt_in.rs"]
mod pt_in;
#[path = "../pt_cfg_out.rs"]
mod pt_cfg_out;
#[path = "../y_out.rs"]
mod y_out;

// ------------------ DEVS coupled model ------------------

use crate::types::{Quaternion, Vec3, Status};

xdevs::component!(
    ident = AsyncDtDataSourceSimulation,
    input = {
        i_q_pt<Quaternion>,
        i_w_pt<Vec3>,
    },
    output = {
        o_q_y<Quaternion>,
        o_w_y<Vec3>,
        o_status<Status>,
        o_x_pt<f64>,
    },
    components = {
        imu_dt: imu_dt::ImuDt,
        ccu: ccu::Ccu,
    },
    couplings = {
        i_q_pt -> ccu.i_q_pt,
        i_w_pt -> ccu.i_w_pt,
        imu_dt.o_q -> ccu.i_q_dt,
        imu_dt.o_w -> ccu.i_w_dt,
        ccu.o_x_dt -> imu_dt.i_x_dt,
        ccu.o_q -> o_q_y,
        ccu.o_w -> o_w_y,
        ccu.o_status -> o_status,
        ccu.o_x_pt -> o_x_pt,
    }
);

// ------------------ Main ------------------

use bno055::{BNO055OperationMode, Bno055};
use core::sync::atomic::AtomicU32;
use embassy_executor::Spawner;
use embassy_time::{Duration, Instant, Timer};
use esp_hal::clock::CpuClock;
use esp_hal::i2c::master::I2c;
use esp_hal::timer::timg::TimerGroup;
use nalgebra::Vector3;
use rtt_target::rprintln;
use types::{DataSource, FusionConfig};

#[panic_handler]
fn panic(panic_info: &core::panic::PanicInfo) -> ! {
    rprintln!("{}", panic_info);
    loop {}
}

esp_bootloader_esp_idf::esp_app_desc!();

const SIM_TIME: f64 = f64::INFINITY;

/// PT sampling period [ms]: changed by `pt_cfg_out` according to the CCU request (`X_PT^µ`).
static PT_PERIOD_MS: AtomicU32 = AtomicU32::new(100);

#[allow(clippy::large_stack_frames)]
#[esp_rtos::main]
async fn main(_spawner: Spawner) -> ! {
    rtt_target::rtt_init_print!();

    let config = esp_hal::Config::default().with_cpu_clock(CpuClock::max());
    let peripherals = esp_hal::init(config);

    // Initialize timer and runtime
    let timg0 = TimerGroup::new(peripherals.TIMG0);
    let sw_interrupt =
        esp_hal::interrupt::software::SoftwareInterruptControl::new(peripherals.SW_INTERRUPT);
    esp_rtos::start(timg0.timer0, sw_interrupt.software_interrupt0);

    rprintln!("=== xDEVS No-Std Simulation: AsyncDtDataSourceSimulation ===");

    // ------------------ Handlers: init ------------------

    // pt_in: BNO055 on I2C0 (SDA=GPIO18, SCL=GPIO19), NDOF mode
    let i2c = I2c::new(peripherals.I2C0, esp_hal::i2c::master::Config::default())
        .unwrap()
        .with_sda(peripherals.GPIO18)
        .with_scl(peripherals.GPIO19)
        .into_async();
    let mut delay = esp_hal::delay::Delay::new();
    let mut imu = Bno055::new(i2c);
    // Cold start on battery: the BNO055 needs ~650 ms after power-on
    Timer::after(Duration::from_millis(1000)).await;
    let mut attempt = 1;
    while let Err(e) = imu.init(&mut delay) {
        rprintln!("[pt_in] BNO055 init failed (attempt {}): {:?}", attempt, e);
        attempt += 1;
        Timer::after(Duration::from_millis(500)).await;
    }
    imu.set_mode(BNO055OperationMode::NDOF, &mut delay)
        .expect("[pt_in] Failed to set NDOF mode");
    let pt_in_res = pt_in::Resources {
        imu,
        period_ms: &PT_PERIOD_MS,
        failing: false,
        settle_samples: 10,
    };

    let pt_cfg_out_res = pt_cfg_out::Resources {
        period_ms: &PT_PERIOD_MS,
    };

    let y_out_res = y_out::Resources {
        start: Instant::now(),
        count: 0,
        last_src: DataSource::DtOnly,
    };

    // ------------------ Simulation parameters ------------------

    // Twin propagation step: Y is emitted at 100 Hz even if the PT samples at 10 Hz or less
    let h = 0.01;
    let time = 0.;

    // Synthetic twin data: starts rotating at 0.1 rad/s from the identity attitude,
    // without knowing the real sensor motion; the CCU corrects it with the PT readings
    let w0 = Vec3(Vector3::new(0.0, 0.0, 0.1));
    let q0 = Quaternion::identity();

    let fusion = FusionConfig {
        alpha: 0.5,
        k_w: 0.7,
        gate_deg: 30.0,
        lock_deg: 3.0,
        resync_n: 5,
        hold_s: 1.0,
        period_fast_s: 0.1,
        period_slow_s: 0.5,
        calm_deg: 1.0,
        calm_w_dps: 3.0,
        busy_deg: 3.0,
        calm_n: 20,
    };

    // ------------------ DEVS Models ------------------

    let imu_dt_model = imu_dt::ImuDt::new(imu_dt::ImuDtState::new(time, w0, q0, h));
    let ccu_model = ccu::Ccu::new(ccu::CcuState::new(fusion));

    // Create the coupled model
    let coupled_model = AsyncDtDataSourceSimulation::new(imu_dt_model, ccu_model);

    // ------------------ Simulation ------------------

    let mut simulator = xdevs::simulator::Simulator::new(coupled_model);
    let sim_config = xdevs::simulator::Config::new(0.0, SIM_TIME, 1.0, None);

    rprintln!("Starting simulation...");

    // Real-time async simulation (Embassy) with the Input/Output Handlers
    _spawner.spawn(pt_in::task(pt_in_res).unwrap());
    let mut pt_cfg_out = pt_cfg_out::OutputHandler::new(pt_cfg_out_res);
    let mut y_out = y_out::OutputHandler::new(y_out_res);

    simulator
        .simulate_rt_async(
            &sim_config,
            pt_in::InputHandler::new(),
            |output| {
                pt_cfg_out.propagate(output);
                y_out.propagate(output);
            },
        )
        .await;

    rprintln!("Simulation finished!");

    loop {
        Timer::after(Duration::from_secs(1)).await;
    }
}
