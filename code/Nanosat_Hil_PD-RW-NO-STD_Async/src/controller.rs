use crate::types::{Quaternion, Vec3};
use xdevs::*;

#[path = "controller_imp.rs"]
mod controller_imp;

/// Internal state of the attitude controller.
///
/// Implements a PD control in quaternion space for a nanosatellite.
pub struct ControllerState {
    /// Last angular velocity received.
    pub w: Option<Vec3>,
    /// Last attitude received.
    pub q: Option<Quaternion>,
    /// Torque computed by the controller.
    pub torque: Option<Vec3>,
    /// Computed attitude error.
    pub q_error: Option<Quaternion>,
    /// Time until the controller's next activation.
    pub sigma: f64,
    /// Control period.
    pub time: f64,
    /// Target attitude (reference).
    pub q_target: Quaternion,
    /// Proportional gain (PD).
    pub kp: f64,
    /// Derivative gain (PD).
    pub kd: f64,
    /// Maximum torque saturation (reaction wheels).
    pub max_torque_rw: f64,
}

impl ControllerState {
    pub fn new(time: f64, q_target: Quaternion, kp: f64, kd: f64, max_torque_rw: f64) -> Self {
        Self {
            w: None,
            q: None,
            torque: None,
            q_error: None,
            // Passive state until attitude and angular velocity are received
            sigma: f64::INFINITY,
            time,
            q_target,
            kp,
            kd,
            max_torque_rw,
        }
    }
}

component! {
    ident = Controller,
    input = {
        i_w<Vec3>,
        i_q<Quaternion>,
    },
    output = {
        o_torque<Vec3>,
        o_q_error<Quaternion>,
    },
    state = ControllerState
}

impl Atomic for Controller {
    fn delta_int(state: &mut Self::State) {
        controller_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        controller_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        controller_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
