//! PD-RW DT simulation (host, replay CSV)
//!
//! Digital twin on a PC: the CCU selects the feedback (real IMU or `ImuSw` twin), the
//! controller accepts configuration commands and the DPC converts the torque into PWM
//! within the safe range. `imu_in` and `cmd_in` replay CSV files; `motor_out` and
//! `telemetry_out` log the PWM and the telemetry in `output/`.

// ------------------ Modules ------------------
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
    ident = PdRwDtHostSimulation,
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

use nalgebra::{Matrix3, Vector3};
use types::FeedbackSource;
use xdevs::simulator::{Config, Simulator};

// Feedback source: Hardware (IMU from data/imu_dt.csv) or Simulation (ImuSw twin)
const FEEDBACK: FeedbackSource = FeedbackSource::Hardware;

fn main() {
    let source = FEEDBACK;

    // Hardware: 20 s with all the commands in data/commands.csv.
    // Simulation: 6 s, before the first command (its gains are the test-bench ones).
    let total_time = match source {
        FeedbackSource::Hardware => 20.0,
        FeedbackSource::Simulation => 6.0,
    };
    let time_scale = 1.0;

    // ------------------ Simulation parameters ------------------

    let h = 0.01;
    let time = 0.;

    // PD yaw law (error in degrees, torque in PWM duty units).
    // Hardware: test-bench gains (kd < 0 because of the BL4825O inverted logic).
    // Simulation: equivalent gains for the ImuSw physical dynamics (wn = 1 rad/s, zeta = 1).
    let (q_target, kp, kd) = match source {
        FeedbackSource::Hardware => (Quaternion::from_yaw_deg(-180.0), 0.1, -0.5),
        FeedbackSource::Simulation => (Quaternion::identity(), 3.9e-5, 4.4e-3),
    };

    let rw_speeds_initial = Vec3::zeros();
    let i_rw = Matrix3::from_diagonal(&Vector3::new(5.0e-5, 5.0e-5, 5.0e-5));
    // Maximum reaction wheel angular speed [rad/s]
    let max_speed_rw = 20.0;

    // ImuSw twin: same initial condition as the IMU replay (spin about z at 0.1 rad/s)
    let w0 = Vec3(Vector3::new(0.0, 0.0, 0.1));
    let q0 = Quaternion::identity();
    // 1U CubeSat of 1.33 kg and 10 cm side: I = M * d^2 / 6
    let i_sat = Matrix3::from_diagonal_element(1.33 * 0.1 * 0.1 / 6.0);

    // Initial duty and safe BL4825O range measured on the HIL [%]
    let (pwm0, pwm_min, pwm_max) = (50.0, 10.0, 75.0);

    // ------------------ DEVS Models ------------------

    let controller = controller::Controller::new(controller::ControllerState::new(time, q_target, kp, kd));
    let rw = reaction_wheel::ReactionWheel::new(reaction_wheel::ReactionWheelState::new(
        time,
        rw_speeds_initial,
        i_rw,
        max_speed_rw,
        h,
    ));
    let imu_sw = imu_sw::ImuSw::new(imu_sw::ImuSwState::new(time, w0, q0, h, i_sat));
    let ccu = ccu::Ccu::new(ccu::CcuState::new(time, source));
    let dpc = dpc::Dpc::new(dpc::DpcState::new(time, pwm0, pwm_min, pwm_max));

    // The component order decides the tie-break between simultaneous events
    let coupled_model = PdRwDtHostSimulation::new(controller, rw, imu_sw, ccu, dpc);

    // ------------------ Simulation ------------------

    let mut simulator = Simulator::new(coupled_model);
    let sim_config = Config::new(0.0, total_time, time_scale, None);

    // Real-time simulation on the host with the Input/Output Handlers
    let mut input_handler = input_handler::InputHandler::new(&sim_config, imu_in::Source::new(), cmd_in::Source::new());
    let mut motor_out = motor_out::OutputHandler::new(&sim_config);
    let mut telemetry_out = telemetry_out::OutputHandler::new(&sim_config);

    println!("=== xDEVS No-Std Simulation: PdRwDtHostSimulation ({total_time} s, feedback {source:?}) ===");
    simulator.simulate_rt(
        &sim_config,
        xdevs::simulator::std::wait_event(&sim_config, |d, x| input_handler.handle(d, x)),
        |output| {
            motor_out.propagate(output);
            telemetry_out.propagate(output);
        },
    );
    println!("=== Done: results in output/ ===");
}
