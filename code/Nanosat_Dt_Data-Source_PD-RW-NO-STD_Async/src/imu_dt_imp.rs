#![allow(unused_variables)]
use super::{ImuDtInput, ImuDtOutput, ImuDtState};
use crate::types::{Quaternion, Vec3};

/// Internal transition: propagates with constant angular velocity, `q <- q * exp(w h)`.
pub fn delta_int(state: &mut ImuDtState) {
    let step = Quaternion::from_rotation_vector(Vec3(state.w.0 * state.h));
    state.q = Quaternion(state.q.0 * step.0).normalize();
    state.sigma = state.h;
}

/// External transition: applies the `X_DT^µ` correction from the CCU.
pub fn delta_ext(state: &mut ImuDtState, input: &ImuDtInput, e: f64) {
    state.sigma -= e;
    if let Some(x) = input.i_x_dt.get_values().first() {
        let correction = Quaternion::from_rotation_vector(x.dtheta);
        state.q = Quaternion(correction.0 * state.q.0).normalize();
        state.w = Vec3(state.w.0 + x.dw.0);
    }
}

/// Output function: emits the twin attitude and angular velocity (`Y_DT`).
pub fn lambda(state: &ImuDtState, output: &mut ImuDtOutput) {
    output.o_q.add_value(state.q).unwrap();
    output.o_w.add_value(state.w).unwrap();
}
