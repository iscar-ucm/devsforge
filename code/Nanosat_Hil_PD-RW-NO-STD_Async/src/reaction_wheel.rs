use crate::types::Vec3;
use nalgebra::Matrix3;
use xdevs::*;

#[path = "reaction_wheel_imp.rs"]
mod reaction_wheel_imp;

/// State of the reaction wheels.
///
/// Models the angular velocity of each wheel, its dynamics under the applied
/// torque and the resulting angular momentum.
pub struct ReactionWheelState {
    /// Current wheel speeds.
    pub rw_speeds: Vec3,
    /// Derivative of the wheel speeds (angular acceleration).
    pub rw_speeds_dot: Vec3,
    /// Current angular momentum of the wheels.
    pub h_rw: Vec3,
    /// Torque received from the controller.
    pub torque: Option<Vec3>,
    /// Time until the next update.
    pub sigma: f64,
    /// Model integration period.
    pub time: f64,
    /// Inertia of the reaction wheels.
    pub inertia_rw: Matrix3<f64>,
    /// Maximum allowed wheel speed.
    pub max_speed_rw: f64,
    /// Integration step (explicit Euler).
    pub h: f64,
}

impl ReactionWheelState {
    pub fn new(
        time: f64,
        rw_speeds_initial: Vec3,
        i_rw: Matrix3<f64>,
        max_speed_rw: f64,
        h: f64,
    ) -> Self {
        Self {
            rw_speeds: rw_speeds_initial,
            rw_speeds_dot: Vec3::zeros(),
            // Initial angular momentum of the reaction wheels
            h_rw: Vec3(i_rw * rw_speeds_initial.0),
            torque: None,
            // Passive state until a torque is received
            sigma: f64::INFINITY,
            time,
            inertia_rw: i_rw,
            max_speed_rw,
            h,
        }
    }
}

component! {
    ident = ReactionWheel,
    input = {
        i_torque<Vec3>,
    },
    output = {
        o_h_rw<Vec3>,
        o_rw_speeds<Vec3>,
    },
    state = ReactionWheelState
}

impl Atomic for ReactionWheel {
    fn delta_int(state: &mut Self::State) {
        reaction_wheel_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        reaction_wheel_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        reaction_wheel_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
