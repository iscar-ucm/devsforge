#![allow(unused_variables)]

use super::{ReactionWheelInput, ReactionWheelOutput, ReactionWheelState};
use crate::types::Vec3;

/// Computes the wheel speed derivative from the received torque.
fn compute_derivatives(state: &mut ReactionWheelState) {
    let Some(torque) = state.torque else {
        return;
    };
    if let Some(inertia_inv) = state.inertia_rw.try_inverse() {
        // The torque on the wheels is opposite to the control torque applied to the satellite
        state.rw_speeds_dot = Vec3(inertia_inv * -torque.0);
    }
}

/// Integrates the wheel state with explicit Euler, applies the
/// speed saturation and updates the angular momentum.
fn compute_next_state(state: &mut ReactionWheelState, h: f64) {
    state.rw_speeds = Vec3(state.rw_speeds.0 + h * state.rw_speeds_dot.0);
    state.rw_speeds = state.rw_speeds.clamp(-state.max_speed_rw, state.max_speed_rw);
    state.h_rw = Vec3(state.inertia_rw * state.rw_speeds.0);
}

/// Internal transition: updates the physical state after integration.
pub fn delta_int(state: &mut ReactionWheelState) {
    compute_next_state(state, state.h);
    state.sigma = f64::INFINITY;
}

/// External transition: receives the torque from the controller and recomputes the derivatives.
pub fn delta_ext(state: &mut ReactionWheelState, input: &ReactionWheelInput, e: f64) {
    state.sigma -= e;
    state.torque = input.i_torque.get_values().first().copied();
    compute_derivatives(state);
    state.sigma = state.time;
}

/// Output function: emits the angular momentum and the speeds of the wheels.
pub fn lambda(state: &ReactionWheelState, output: &mut ReactionWheelOutput) {
    output.o_h_rw.add_value(state.h_rw).unwrap();
    output.o_rw_speeds.add_value(state.rw_speeds).unwrap();
}
