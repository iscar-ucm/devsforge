//! Async PD-RW DT simulation (ESP32-C6)
//!
//! Digital twin on the board: `imu_in` reads the BNO055, `cmd_in` replays the
//! command script, `motor_out` writes the BL4825O duty and `telemetry_out` emits the
//! telemetry over RTT.

#![no_std]
#![no_main]
#![deny(clippy::large_stack_frames)]

// ------------------ Modules ------------------
#[path = "../hardware.rs"]
mod hardware;
#[path = "../controller.rs"]
mod controller;
#[path = "../reaction_wheel.rs"]
mod reaction_wheel;
#[path = "../imu_sw.rs"]
mod imu_sw;
#[path = "../ccu.rs"]
mod ccu;
#[path = "../dpc.rs"]
mod dpc;
#[path = "../types.rs"]
mod types;

// ------------------ Handlers ------------------
#[path = "../imu_in.rs"]
mod imu_in;
#[path = "../cmd_in.rs"]
mod cmd_in;
#[path = "../motor_out.rs"]
mod motor_out;
#[path = "../telemetry_out.rs"]
mod telemetry_out;
#[path = "../input_handler.rs"]
mod input_handler;

// ------------------ DEVS coupled model ------------------

use crate::types::{Quaternion, Vec3};

xdevs::component!(
    ident = AsyncPdRwDtSimulation,
    input = {
        i_q<Quaternion>,
        i_w<Vec3>,
        i_q_target<Quaternion>,
        i_kp<f64>,
        i_kd<f64>,
        i_pwm<Vec3>,
    },
    output = {
        o_q_error<Quaternion>,
        o_pwm<Vec3>,
        o_torque<Vec3>,
    },
    components = {
        controller: controller::Controller,
        rw: reaction_wheel::ReactionWheel,
        imu_sw: imu_sw::ImuSw,
        ccu: ccu::Ccu,
        dpc: dpc::Dpc,
    },
    couplings = {
        i_q -> ccu.i_q_hw,
        i_w -> ccu.i_w_hw,
        i_q_target -> controller.i_q_target,
        i_kp -> controller.i_kp,
        i_kd -> controller.i_kd,
        i_pwm -> dpc.i_pwm,
        controller.o_torque -> rw.i_torque,
        controller.o_torque -> imu_sw.i_torque,
        controller.o_torque -> dpc.i_torque,
        rw.o_h_rw -> imu_sw.i_h_rw,
        imu_sw.o_w -> ccu.i_w_sw,
        imu_sw.o_q -> ccu.i_q_sw,
        ccu.o_w -> controller.i_w,
        ccu.o_q -> controller.i_q,
        controller.o_q_error -> o_q_error,
        dpc.o_pwm -> o_pwm,
        controller.o_torque -> o_torque,
    }
);

// ------------------ Main ------------------

use bno055::{BNO055OperationMode, Bno055};
use embassy_executor::Spawner;
use embassy_time::{Duration, Instant, Timer};
use esp_hal::clock::CpuClock;
use esp_hal::gpio::{Level, Output, OutputConfig};
use esp_hal::i2c::master::I2c;
use esp_hal::mcpwm::operator::PwmPinConfig;
use esp_hal::mcpwm::timer::PwmWorkingMode;
use esp_hal::mcpwm::{McPwm, PeripheralClockConfig};
use esp_hal::time::Rate;
use esp_hal::timer::timg::TimerGroup;
use nalgebra::{Matrix3, Vector3};
use rtt_target::rprintln;
use types::FeedbackSource;

#[panic_handler]
fn panic(panic_info: &core::panic::PanicInfo) -> ! {
    rprintln!("{}", panic_info);
    loop {}
}

esp_bootloader_esp_idf::esp_app_desc!();

const SIM_TIME: f64 = f64::INFINITY;

/// CCU feedback source: `Simulation` uses the `ImuSw` twin.
const FEEDBACK: FeedbackSource = FeedbackSource::Hardware;

/// Initial duty and safe BL4825O range measured on the HIL [%] (same range as `motor_out_imp.rs`).
const PWM0: f64 = 50.0;
const PWM_MIN: f64 = 10.0;
const PWM_MAX: f64 = 75.0;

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

    rprintln!("=== xDEVS No-Std Simulation: AsyncPdRwDtSimulation (feedback {:?}) ===", FEEDBACK);

    // ------------------ Handlers: init ------------------

    // imu_in: BNO055 on I2C0 (SDA=GPIO18, SCL=GPIO19), NDOF mode, 10 Hz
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
        rprintln!("[imu_in] BNO055 init failed (attempt {}): {:?}", attempt, e);
        attempt += 1;
        Timer::after(Duration::from_millis(500)).await;
    }
    imu.set_mode(BNO055OperationMode::NDOF, &mut delay)
        .expect("[imu_in] Failed to set NDOF mode");
    let calib = imu.calibration_profile(&mut delay).unwrap();
    imu.set_calibration_profile(calib, &mut delay).unwrap();
    let imu_in_res = imu_in::Resources {
        imu,
        period: Duration::from_millis(100),
    };

    let cmd_in_res = cmd_in::Resources {
        start: None,
        next: 0,
        send_gains: FEEDBACK == FeedbackSource::Hardware,
    };

    // motor_out: BL4825O via MCPWM0 (PWM=GPIO20 at 20 kHz, direction=GPIO21)
    let clock_cfg = PeripheralClockConfig::with_frequency(Rate::from_mhz(32)).unwrap();
    let mut mcpwm = McPwm::new(peripherals.MCPWM0, clock_cfg);
    mcpwm.operator0.set_timer(&mcpwm.timer0);
    let mut pwm_pin = mcpwm
        .operator0
        .with_pin_a(peripherals.GPIO20, PwmPinConfig::UP_ACTIVE_HIGH);
    // Initial duty before starting the timer, to avoid passing through 0 % (maximum speed)
    pwm_pin.set_timestamp(PWM0 as u16);
    let timer_clock_cfg = clock_cfg
        .timer_clock_with_frequency(99, PwmWorkingMode::Increase, Rate::from_khz(20))
        .unwrap();
    mcpwm.timer0.start(timer_clock_cfg);
    let motor_out_res = motor_out::Resources {
        pwm_pin,
        _direction: Output::new(peripherals.GPIO21, Level::High, OutputConfig::default()),
    };

    // ------------------ Simulation parameters ------------------

    let h = 0.01;
    let time = 0.;

    // PD yaw law (error in degrees, torque in PWM duty units).
    // Hardware: test-bench gains (kd < 0 because of the BL4825O inverted logic).
    // Simulation: equivalent gains for the ImuSw physical dynamics (wn = 1 rad/s, zeta = 1).
    let (q_target, kp, kd) = match FEEDBACK {
        FeedbackSource::Hardware => (Quaternion::from_yaw_deg(-180.0), 0.1, -0.5),
        FeedbackSource::Simulation => (Quaternion::identity(), 3.9e-5, 4.4e-3),
    };

    let rw_speeds_initial = Vec3::zeros();
    let i_rw = Matrix3::from_diagonal(&Vector3::new(5.0e-5, 5.0e-5, 5.0e-5));
    // Maximum reaction wheel angular speed [rad/s]
    let max_speed_rw = 20.0;

    let w0 = Vec3(Vector3::new(0.0, 0.0, 0.1));
    let q0 = Quaternion::identity();
    // 1U CubeSat of 1.33 kg and 10 cm side: I = M * d^2 / 6
    let i_sat = Matrix3::from_diagonal_element(1.33 * 0.1 * 0.1 / 6.0);

    // ------------------ DEVS Models ------------------

    let controller_model = controller::Controller::new(controller::ControllerState::new(time, q_target, kp, kd));
    let rw_model = reaction_wheel::ReactionWheel::new(reaction_wheel::ReactionWheelState::new(
        time,
        rw_speeds_initial,
        i_rw,
        max_speed_rw,
        h,
    ));
    let imu_sw_model = imu_sw::ImuSw::new(imu_sw::ImuSwState::new(time, w0, q0, h, i_sat));
    let ccu_model = ccu::Ccu::new(ccu::CcuState::new(time, FEEDBACK));
    let dpc_model = dpc::Dpc::new(dpc::DpcState::new(time, PWM0, PWM_MIN, PWM_MAX));

    // Create the coupled model
    let coupled_model = AsyncPdRwDtSimulation::new(
        controller_model,
        rw_model,
        imu_sw_model,
        ccu_model,
        dpc_model,
    );

    // ------------------ Simulation ------------------

    let mut simulator = xdevs::simulator::Simulator::new(coupled_model);
    let sim_config = xdevs::simulator::Config::new(0.0, SIM_TIME, 1.0, None);

    rprintln!("Starting simulation...");

    // Real-time async simulation (Embassy) with the Input/Output Handlers
    _spawner.spawn(imu_in::task(imu_in_res).unwrap());
    let mut motor_out = motor_out::OutputHandler::new(motor_out_res);
    let mut telemetry_out = telemetry_out::OutputHandler::new(telemetry_out::Resources { start: Instant::now() });

    simulator
        .simulate_rt_async(
            &sim_config,
            input_handler::InputHandler::new(imu_in::Source::new(), cmd_in::Source::new(cmd_in_res)),
            |output| {
                motor_out.propagate(output);
                telemetry_out.propagate(output);
            },
        )
        .await;

    rprintln!("Simulation finished!");

    loop {
        Timer::after(Duration::from_secs(1)).await;
    }
}
