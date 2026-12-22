//! Controller
//!
//! PD yaw control law of the digital twin: q_target, kp and kd configurable at runtime.

use crate::types::{Quaternion, Vec3};

#[path = "controller_imp.rs"]
mod controller_imp;

pub struct ControllerState {
    /// Last angular velocity received.
    pub w: Option<Vec3>,
    /// Last attitude received.
    pub q: Option<Quaternion>,
    /// Computed torque (z axis only, in PWM duty units).
    pub torque: Option<Vec3>,
    /// Computed attitude error.
    pub q_error: Option<Quaternion>,
    /// Time until the next controller activation.
    pub sigma: f64,
    /// Control period.
    pub time: f64,
    /// Target attitude (configurable via i_q_target).
    pub q_target: Quaternion,
    /// Proportional gain (configurable via i_kp).
    pub kp: f64,
    /// Derivative gain (configurable via i_kd).
    pub kd: f64,
}

impl ControllerState {
    pub fn new(time: f64, q_target: Quaternion, kp: f64, kd: f64) -> Self {
        Self {
            w: None,
            q: None,
            torque: None,
            q_error: None,
            // Passive until attitude and angular velocity arrive
            sigma: f64::INFINITY,
            time,
            q_target,
            kp,
            kd,
        }
    }
}

xdevs::component!(
    ident = Controller,
    input = {
        i_w<Vec3>,
        i_q<Quaternion>,
        i_q_target<Quaternion>,
        i_kp<f64>,
        i_kd<f64>,
    },
    output = {
        o_torque<Vec3>,
        o_q_error<Quaternion>,
    },
    state = ControllerState,
);

impl xdevs::Atomic for Controller {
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
