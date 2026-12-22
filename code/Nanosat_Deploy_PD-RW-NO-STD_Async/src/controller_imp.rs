#![allow(unused_variables)]
use super::{ControllerInput, ControllerOutput, ControllerState};
use crate::types::{Quaternion, Vec3};
use nalgebra::Vector3;

/// Internal transition: after emitting the control action, go back to the waiting state.
pub fn delta_int(state: &mut ControllerState) {
    state.w = None;
    state.q = None;
    state.sigma = f64::INFINITY;
}

/// External transition: applies configuration commands and, once attitude and
/// angular velocity are available, computes the error and the yaw PD law.
pub fn delta_ext(state: &mut ControllerState, input: &ControllerInput, e: f64) {
    state.sigma -= e;

    // Dynamic configuration: the received value is kept until the next one arrives
    if let Some(&q_target) = input.i_q_target.get_values().first() {
        state.q_target = q_target;
    }
    if let Some(&kp) = input.i_kp.get_values().first() {
        state.kp = kp;
    }
    if let Some(&kd) = input.i_kd.get_values().first() {
        state.kd = kd;
    }

    if let Some(&w) = input.i_w.get_values().first() {
        state.w = Some(w);
    }
    if let Some(&q) = input.i_q.get_values().first() {
        state.q = Some(q);
    }

    let (Some(q), Some(w)) = (state.q, state.w) else {
        return;
    };

    // 1. Error quaternion with respect to the reference
    let q_error = Quaternion::error(q, state.q_target);
    state.q_error = Some(q_error);

    // 2. Yaw PD law: error in degrees and torque on z only, unsaturated.
    //    The DPC integrates it as a duty increment and clamps it to the safe range.
    let torque_z = -state.kp * q_error.yaw_deg() - state.kd * w.0.z;
    state.torque = Some(Vec3(Vector3::new(0.0, 0.0, torque_z)));

    // 3. Schedule an immediate output
    state.sigma = state.time;
}

/// Output function: emits the control torque and the associated attitude error.
pub fn lambda(state: &ControllerState, output: &mut ControllerOutput) {
    if let (Some(q_error), Some(torque)) = (state.q_error, state.torque) {
        output.o_q_error.add_value(q_error).unwrap();
        output.o_torque.add_value(torque).unwrap();
    }
}
