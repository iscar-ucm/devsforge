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
#[path = "../torque_out.rs"]
mod torque_out;

// ------------------ DEVS coupled model ------------------

use crate::types::{Quaternion, Vec3};

xdevs::component!(
    ident = PdRwHilHostSimulation,
    input = {
        i_w<Vec3>,
        i_q<Quaternion>,
    },
    output = {
        o_torque<Vec3>,
    },
    components = {
        controller: controller::Controller,
        reaction_wheel: reaction_wheel::ReactionWheel,
        satellite_dynamics: satellite_dynamics::SatelliteDynamics,
    },
    couplings = {
        i_w -> controller.i_w,
        i_q -> controller.i_q,
        controller.o_torque -> reaction_wheel.i_torque,
        controller.o_torque -> satellite_dynamics.i_torque,
        reaction_wheel.o_h_rw -> satellite_dynamics.i_h_rw,
        controller.o_torque -> o_torque,
    }
);

// ------------------ Main ------------------

use controller::{Controller, ControllerState};
use libm::{cos, sin};
use nalgebra::{Matrix3, Vector3};
use reaction_wheel::{ReactionWheel, ReactionWheelState};
use satellite_dynamics::{SatelliteDynamics, SatelliteDynamicsState};
use xdevs::simulator::{Config, Simulator};

fn main() {
    let total_time = 20.0;
    let time_scale = 1.0;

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
    let coupled_model = PdRwHilHostSimulation::new(controller, reaction_wheel, satellite_dynamics);

    // ------------------ Simulation ------------------

    let mut simulator = Simulator::new(coupled_model);
    let sim_config = Config::new(0.0, total_time, time_scale, None);

    let mut imu_in = imu_in::InputHandler::new(&sim_config);
    let mut torque_out = torque_out::OutputHandler::new(&sim_config);

    // HIL check: with an external event the coordinator receives t < t_until, and never t > t_until
    let (mut external, mut violations) = (0usize, 0usize);
    let mut wait = xdevs::simulator::std::wait_event(&sim_config, |d, x| imu_in.handle(d, x));

    println!("=== xDEVS No-Std Simulation: PdRwHilHostSimulation ({total_time} s) ===");
    simulator.simulate_rt(
        &sim_config,
        |t, t_until, x| {
            let t_next = wait(t, t_until, x);
            if t_next < t_until {
                external += 1;
            } else if t_next > t_until {
                violations += 1;
            }
            t_next
        },
        |output| torque_out.propagate(output),
    );
    drop(wait);

    println!("--- Summary ---");
    println!("Returns with t < t_until:         {external}");
    println!("Returns with t > t_until:         {violations}");
}
