/*
 * Simulation Rust PD-RW
 */
use nalgebra::{Matrix3, Vector3};
use xdevs::{
    impl_coupled,
    modeling::Coupled,
    simulation::RootCoordinator,
};

pub mod controller;
pub mod controller_imp;
pub mod reaction_wheel;
pub mod reaction_wheel_imp;
pub mod satellite_dynamics;
pub mod satellite_dynamics_imp;
pub mod transducer;
pub mod transducer_imp;
pub mod plotters;
pub mod types;

pub use controller::Controller;
pub use reaction_wheel::ReactionWheel;
pub use satellite_dynamics::SatelliteDynamics;
pub use transducer::Transducer;

use transducer::SharedHistory;
use types::{Quaternion, Vec3};

pub struct PdRwSimulationSequential {
    coupled: Coupled,
}

impl PdRwSimulationSequential {
    pub fn new(name: &str, h: f64, history: SharedHistory) -> Self {
        let mut coupled = Coupled::new(name);
		
        let time = 0.;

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
        let angle_initial = std::f64::consts::FRAC_PI_4;
        let axis_initial = Vector3::new(1.0, 1.0, 1.0).normalize();
        let w = (angle_initial / 2.0).cos();
        let v = axis_initial * (angle_initial / 2.0).sin();
        let q0 = Quaternion(nalgebra::Quaternion::new(w, v.x, v.y, v.z));

        // Nanosatellite parameters (1U CubeSat of 1.33 kg and 10 cm side,
        // assuming uniform mass distribution): I = M * d^2 / 6
        let i_sat = Matrix3::from_diagonal_element(1.33 * 0.1 * 0.1 / 6.0);
        
        // Important! Complete parameters for each of the following constructors:
        let controller = Controller::new("controller", time, q_target, kp, kd, max_torque_rw);
        let reaction_wheel = ReactionWheel::new("reaction_wheel", time, rw_speeds_initial, i_rw, max_speed_rw, h);
        let satellite_dynamics = SatelliteDynamics::new("satellite_dynamics", time, w0, q0, h, i_sat);
        let transducer = Transducer::new("transducer", history);

        coupled.add_component(Box::new(controller));
        coupled.add_component(Box::new(reaction_wheel));
        coupled.add_component(Box::new(satellite_dynamics));
        coupled.add_component(Box::new(transducer));

        coupled.add_ic("satellite_dynamics", "o_q", "controller", "i_q");
        coupled.add_ic("satellite_dynamics", "o_w", "controller", "i_w");
        coupled.add_ic("controller", "o_torque", "satellite_dynamics", "i_torque");
        coupled.add_ic("controller", "o_torque", "reaction_wheel", "i_torque");
        coupled.add_ic("reaction_wheel", "o_h_rw", "satellite_dynamics", "i_h_rw");
        coupled.add_ic("controller", "o_q_error", "transducer", "i_qerror");
        coupled.add_ic("reaction_wheel", "o_rw_speeds", "transducer", "i_rw_speeds");
        coupled.add_ic("satellite_dynamics", "o_w", "transducer", "i_w");

        Self { coupled }
    }
}

impl_coupled!(PdRwSimulationSequential);

fn main() {
    // TODO: Configure simulation parameters
    let total_time = 100.0;
    let h = 0.01;
    let margin_ratio = 0.1;

    // The history lives outside the model so it can be read after the simulation
    let history = transducer::new_shared_history(margin_ratio);
    
    let pd_rw_simulation_sequential = PdRwSimulationSequential::new("pd_rw_simulation_sequential", h, history.clone());
    let coupled: Coupled = pd_rw_simulation_sequential.into();
    let mut simulator = RootCoordinator::new(coupled);
    simulator.simulate(total_time);

    plotters::draw(&history.borrow(), total_time);
}
