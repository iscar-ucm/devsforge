#![allow(unused_variables)]

use super::{SatelliteDynamicsInput, SatelliteDynamicsOutput, SatelliteDynamicsState};
use crate::types::{Quaternion, Vec3};
use nalgebra::Matrix3;

/// Computes the system derivatives: rigid-body rotational dynamics (Euler
/// equations) and quaternion kinematics.
fn compute_derivatives(state: &mut SatelliteDynamicsState) {
    let (Some(h_rw), Some(torque)) = (state.h_rw, state.torque) else {
        return;
    };

    let w = state.w.0;
    // Skew-symmetric matrix equivalent to the cross product w x (.)
    let w_skew = Matrix3::new(0., -w.z, w.y, w.z, 0., -w.x, -w.y, w.x, 0.);
    // Pure angular velocity quaternion for the kinematics
    let omega_q = nalgebra::Quaternion::new(0.0, w.x, w.y, w.z);

    let h_total = state.i_sat * w + h_rw.0;
    if let Some(i_inv) = state.i_sat.try_inverse() {
        state.wdot = Vec3(i_inv * (torque.0 - w_skew * h_total));
    }
    state.qdot = Quaternion(0.5 * state.q.0 * omega_q);
}

/// Integrates the system state using explicit Euler.
fn compute_next_state(state: &mut SatelliteDynamicsState, h: f64) {
    state.w = Vec3(state.w.0 + h * state.wdot.0);
    state.q = Quaternion(state.q.0 + h * state.qdot.0).normalize();
}

/// Internal transition: advances the dynamics one step and schedules the next output.
pub fn delta_int(state: &mut SatelliteDynamicsState) {
    if state.h_rw.is_some() && state.torque.is_some() {
        compute_derivatives(state);
        compute_next_state(state, state.h);
    }
    state.sigma = state.h;
}

/// External transition: stores the received wheel angular momentum and torque.
pub fn delta_ext(state: &mut SatelliteDynamicsState, input: &SatelliteDynamicsInput, e: f64) {
    state.sigma -= e;
    if !input.i_h_rw.is_empty() {
        state.h_rw = input.i_h_rw.get_values().first().copied();
    }
    if !input.i_torque.is_empty() {
        state.torque = input.i_torque.get_values().first().copied();
    }
}

/// Output function: emits the current attitude and angular velocity.
pub fn lambda(state: &SatelliteDynamicsState, output: &mut SatelliteDynamicsOutput) {
    output.o_q.add_value(state.q).unwrap();
    output.o_w.add_value(state.w).unwrap();
}
