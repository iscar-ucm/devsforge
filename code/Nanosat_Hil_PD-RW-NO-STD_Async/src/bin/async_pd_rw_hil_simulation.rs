//! Async PD-RW HIL simulation (ESP32-C6)
//!
//! HIL layer: open model with EIC `i_q`/`i_w` and EOC `o_torque`,
//! fed by the Input Handler `imu_in` (BNO055) and consumed by the Output
//! Handler `motor_out` (BL4825O).

#![no_std]
#![no_main]
#![deny(clippy::large_stack_frames)]

// ------------------ Modules ------------------
#[path = "../controller.rs"]
mod controller;
#[path = "../reaction_wheel.rs"]
mod reaction_wheel;
#[path = "../satellite_dynamics.rs"]
mod satellite_dynamics;
#[path = "../types.rs"]
mod types;

// ------------------ Handlers ------------------
#[path = "../imu_in.rs"]
mod imu_in;
#[path = "../motor_out.rs"]
mod motor_out;

// ------------------ DEVS coupled model ------------------

xdevs::component!(
    ident = AsyncPdRwHilSimulation,
    input = {
        i_q<types::Quaternion>,
        i_w<types::Vec3>,
    },
    output = {
        o_torque<types::Vec3>,
    },
    components = {
        controller: controller::Controller,
        reaction_wheel: reaction_wheel::ReactionWheel,
        satellite_dynamics: satellite_dynamics::SatelliteDynamics,
    },
    couplings = {
        i_q -> controller.i_q,
        i_w -> controller.i_w,
        controller.o_torque -> reaction_wheel.i_torque,
        controller.o_torque -> satellite_dynamics.i_torque,
        reaction_wheel.o_h_rw -> satellite_dynamics.i_h_rw,
        controller.o_torque -> o_torque,
    }
);

// ------------------ Main ------------------

use bno055::{BNO055OperationMode, Bno055};
use controller::{Controller, ControllerState};
use embassy_executor::Spawner;
use embassy_time::{Duration, Timer};
use esp_hal::clock::CpuClock;
use esp_hal::gpio::{Level, Output, OutputConfig};
use esp_hal::i2c::master::I2c;
use esp_hal::mcpwm::operator::PwmPinConfig;
use esp_hal::mcpwm::timer::PwmWorkingMode;
use esp_hal::mcpwm::{McPwm, PeripheralClockConfig};
use esp_hal::time::Rate;
use esp_hal::timer::timg::TimerGroup;
use libm::{cos, sin};
use nalgebra::{Matrix3, Vector3};
use reaction_wheel::{ReactionWheel, ReactionWheelState};
use rtt_target::rprintln;
use satellite_dynamics::{SatelliteDynamics, SatelliteDynamicsState};
use types::{Quaternion, Vec3};

#[panic_handler]
fn panic(panic_info: &core::panic::PanicInfo) -> ! {
    rprintln!("{}", panic_info);
    loop {}
}

esp_bootloader_esp_idf::esp_app_desc!();

const SIM_TIME: f64 = f64::INFINITY;

#[allow(clippy::large_stack_frames)]
#[esp_rtos::main]
async fn main(spawner: Spawner) -> ! {
    rtt_target::rtt_init_print!();

    let config = esp_hal::Config::default().with_cpu_clock(CpuClock::max());
    let peripherals = esp_hal::init(config);

    // Initialize timer and runtime
    let timg0 = TimerGroup::new(peripherals.TIMG0);
    let sw_interrupt =
        esp_hal::interrupt::software::SoftwareInterruptControl::new(peripherals.SW_INTERRUPT);
    esp_rtos::start(timg0.timer0, sw_interrupt.software_interrupt0);

    rprintln!("=== xDEVS No-Std Simulation: AsyncPdRwHilSimulation ===");

    // ------------------ Handlers: init ------------------

    // imu_in: BNO055 on I2C0 (SDA=GPIO18, SCL=GPIO19), NDOF mode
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
        period: Duration::from_secs(1),
    };

    // motor_out: BL4825O via MCPWM0 (PWM=GPIO20 at 20 kHz, direction=GPIO21)
    let clock_cfg = PeripheralClockConfig::with_frequency(Rate::from_mhz(32)).unwrap();
    let mut mcpwm = McPwm::new(peripherals.MCPWM0, clock_cfg);
    mcpwm.operator0.set_timer(&mcpwm.timer0);
    let mut pwm_pin = mcpwm
        .operator0
        .with_pin_a(peripherals.GPIO20, PwmPinConfig::UP_ACTIVE_HIGH);
    // Initial duty before starting the timer, to avoid passing through 0 % (maximum speed)
    let pwm_initial = Vec3(Vector3::new(50.0, 50.0, 50.0));
    pwm_pin.set_timestamp(pwm_initial.0.z as u16);
    let timer_clock_cfg = clock_cfg
        .timer_clock_with_frequency(99, PwmWorkingMode::Increase, Rate::from_khz(20))
        .unwrap();
    mcpwm.timer0.start(timer_clock_cfg);
    let motor_out_res = motor_out::Resources {
        pwm_pin,
        _direction: Output::new(peripherals.GPIO21, Level::High, OutputConfig::default()),
        pwm: pwm_initial,
    };

    // ------------------ Simulation parameters ------------------

    let h = 0.01;
    let time = 0.;

    // Target attitude: identity quaternion
    let q_target = Quaternion::identity();
    let kp = 0.01;
    let kd = 0.1;
    // Maximum torque of each reaction wheel [Nm]
    let max_torque_rw = 0.001;

    let rw_speeds_initial = Vec3(Vector3::new(0.0, 0.0, 0.0));
    let i_rw = Matrix3::from_diagonal(&Vector3::new(5.0e-5, 5.0e-5, 5.0e-5));
    // Maximum angular speed of the reaction wheels [rad/s]
    let max_speed_rw = 20.0;

    let w0 = Vec3(Vector3::new(0.1, -0.1, 0.2));
    // Initial rotation of 45° about the normalized (1,1,1) axis
    let angle_initial = core::f64::consts::FRAC_PI_4;
    let axis_initial = Vector3::new(1.0, 1.0, 1.0).normalize();
    let v = axis_initial * sin(angle_initial / 2.0);
    let q0 = Quaternion(nalgebra::Quaternion::new(cos(angle_initial / 2.0), v.x, v.y, v.z));
    // 1U CubeSat of 1.33 kg and 10 cm side: I = M * d^2 / 6
    let i_sat = Matrix3::from_diagonal_element(1.33 * 0.1 * 0.1 / 6.0);

    // ------------------ DEVS Models ------------------

    let controller = Controller::new(ControllerState::new(
        time,
        q_target,
        kp,
        kd,
        max_torque_rw,
    ));
    let reaction_wheel = ReactionWheel::new(ReactionWheelState::new(
        time,
        rw_speeds_initial,
        i_rw,
        max_speed_rw,
        h,
    ));
    let satellite_dynamics =
        SatelliteDynamics::new(SatelliteDynamicsState::new(time, w0, q0, h, i_sat));

    // Component order sets the tie-breaking between simultaneous events
    let coupled_model = AsyncPdRwHilSimulation::new(controller, reaction_wheel, satellite_dynamics);

    // ------------------ Simulation ------------------

    spawner.spawn(imu_in::task(imu_in_res).unwrap());
    let mut motor_out = motor_out::OutputHandler::new(motor_out_res);

    let mut simulator = xdevs::simulator::Simulator::new(coupled_model);
    let sim_config = xdevs::simulator::Config::new(0.0, SIM_TIME, 1.0, None);

    rprintln!("Starting async simulation...");

    simulator
        .simulate_rt_async(&sim_config, imu_in::InputHandler::new(), |output| {
            motor_out.propagate(output)
        })
        .await;

    rprintln!("Simulation finished!");

    loop {
        Timer::after(Duration::from_secs(1)).await;
    }
}
