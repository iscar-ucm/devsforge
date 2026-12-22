// ------------------ Modules ------------------
#[path = "../satellite_dynamics.rs"]
mod satellite_dynamics;
#[path = "../reaction_wheel.rs"]
mod reaction_wheel;
#[path = "../controller.rs"]
mod controller;
#[path = "../transducer.rs"]
mod transducer;
#[path = "../plotters.rs"]
mod plotters;
#[path = "../types.rs"]
mod types;
// ------------------ Coupled DEVS model ------------------

xdevs::component!(
    ident = PdRwNoStdBlockingSimulation,
    components = {
        satellite_dynamics: satellite_dynamics::SatelliteDynamics,
        reaction_wheel: reaction_wheel::ReactionWheel,
        controller: controller::Controller,
        transducer: transducer::Transducer,
    },
    couplings = {
        satellite_dynamics.o_w -> transducer.i_w,
        satellite_dynamics.o_w -> controller.i_w,
        satellite_dynamics.o_q -> controller.i_q,
        controller.o_torque -> reaction_wheel.i_torque,
        controller.o_torque -> satellite_dynamics.i_torque,
        reaction_wheel.o_h_rw -> satellite_dynamics.i_h_rw,
        reaction_wheel.o_rw_speeds -> transducer.i_rw_speeds,
        controller.o_q_error -> transducer.i_qerror,
    }
);

// ------------------ Main ------------------

use controller::{Controller, ControllerState};
use libm::{cos, sin};
use nalgebra::{Matrix3, Vector3};
use reaction_wheel::{ReactionWheel, ReactionWheelState};
use satellite_dynamics::{SatelliteDynamics, SatelliteDynamicsState};
use transducer::{Transducer, TransducerState};
use types::{Quaternion, Vec3};
use xdevs::simulator::{Config, Simulator};


fn main() {
    // TODO: Configure simulation parameters
    let total_time = 100.0;
    let h = 0.01;
    let time = 0.;
    let margin_ratio = 0.1;

    // Target attitude: identity quaternion
    let q_target = Quaternion::identity();
    // Proportional gain
    let kp = 0.01;
    // Derivative gain
    let kd = 0.1;
    // Maximum torque of each reaction wheel [Nm]
    let max_torque_rw = 0.001;

    // Initial conditions of the reaction wheels
    let rw_speeds_initial = Vec3(Vector3::new(0.0, 0.0, 0.0));
    // Inertia of each reaction wheel
    let i_rw = Matrix3::from_diagonal(&Vector3::new(5.0e-5, 5.0e-5, 5.0e-5));
    // Maximum angular speed of the reaction wheels [rad/s]
    let max_speed_rw = 20.0;

    // Initial conditions of the satellite
    let w0 = Vec3(Vector3::new(0.1, -0.1, 0.2));
    // Initial 45° rotation about the normalized (1,1,1) axis
    let angle_initial = core::f64::consts::FRAC_PI_4;
    let axis_initial = Vector3::new(1.0, 1.0, 1.0).normalize();
    let w = cos(angle_initial / 2.0);
    let v = axis_initial * sin(angle_initial / 2.0);
    let q0 = Quaternion(nalgebra::Quaternion::new(w, v.x, v.y, v.z));

    // Nanosatellite parameters (1U CubeSat of 1.33 kg and 10 cm side,
    // assuming uniform mass distribution): I = M * d^2 / 6
    let i_sat = Matrix3::from_diagonal_element(1.33 * 0.1 * 0.1 / 6.0);

    // ------------------ DEVS Models ------------------

    // Important! Complete parameters for each of the following constructors:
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

    // The history lives outside the model so it can be read after the simulation
    let shared_history = transducer::new_shared_history(margin_ratio);
    let transducer = Transducer::new(TransducerState::new(shared_history.clone()));

    // Component order sets the tie-breaking between simultaneous events
    let coupled_model = PdRwNoStdBlockingSimulation::new(
        satellite_dynamics,
        reaction_wheel,
        controller,
        transducer,
    );

    // ------------------ Simulation ------------------

    let mut simulator = Simulator::new(coupled_model);
    let sim_config = Config::new(0.0, total_time, h, None);

    // Real-time simulation with blocking wait
    simulator.simulate_rt(
        &sim_config,
        xdevs::simulator::std::sleep(&sim_config),
        |_| {},
    );

    plotters::draw(shared_history, total_time);
}
