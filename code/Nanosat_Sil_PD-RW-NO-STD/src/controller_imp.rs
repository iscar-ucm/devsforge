#![allow(unused_variables)]
use super::{ControllerInput, ControllerOutput, ControllerState};
use crate::types::{Quaternion, Vec3};

/// Computes the attitude error: `q_error = q_current * conjugate(q_target)`.
fn quaternion_error(q_current: Quaternion, q_target: Quaternion) -> Quaternion {
    Quaternion(q_current.0 * q_target.0.conjugate())
}

/// Internal transition: after emitting the control action it returns to the idle state.
pub fn delta_int(state: &mut ControllerState) {
    state.w = None;
    state.q = None;
    state.sigma = f64::INFINITY;
}

/// External transition: once attitude and angular velocity are available it computes the
/// error, applies the PD law, saturates the torque and schedules the output.
pub fn delta_ext(state: &mut ControllerState, input: &ControllerInput, e: f64) {
    state.sigma -= e;

    if !input.i_w.is_empty() {
        state.w = input.i_w.get_values().first().copied();
    }
    if !input.i_q.is_empty() {
        state.q = input.i_q.get_values().first().copied();
    }

    let (Some(q), Some(w)) = (state.q, state.w) else {
        return;
    };

    // 1. Error quaternion with respect to the reference
    let q_error = quaternion_error(q, state.q_target);
    state.q_error = Some(q_error);

    // 2. PD control law: imag() takes the vector part (x,y,z) of the quaternion
    let torque = Vec3(-state.kp * q_error.0.imag() - state.kd * w.0);

    // 3. Control torque saturation
    state.torque = Some(torque.clamp(-state.max_torque_rw, state.max_torque_rw));

    // 4. Schedule an immediate output
    state.sigma = state.time;
}

/// Output function: emits the control torque and the associated attitude error.
pub fn lambda(state: &ControllerState, output: &mut ControllerOutput) {
    if let (Some(q_error), Some(torque)) = (state.q_error, state.torque) {
        output.o_q_error.add_value(q_error).unwrap();
        output.o_torque.add_value(torque).unwrap();
    }
}
