use crate::controller::Controller;
use crate::types::{Quaternion, Vec3};

/// Computes the attitude error: `q_error = q_current * conjugate(q_target)`.
fn quaternion_error(q_current: Quaternion, q_target: Quaternion) -> Quaternion {
    Quaternion(q_current.0 * q_target.0.conjugate())
}

/// After emitting the control action, the controller returns to the idle state.
pub fn delta_int(controller: &mut Controller) {
    controller.w = None;
    controller.q = None;
    controller.sigma = f64::INFINITY;
}

/// Receives new measurements and, once attitude and angular velocity are available,
/// computes the error, applies the PD law, saturates the torque and schedules the output.
pub fn delta_ext(controller: &mut Controller, e: f64) {
    controller.sigma -= e;

    // Safety: reading messages on atomic model's input port at delta_ext
    if !unsafe { controller.i_w.is_empty() } {
        controller.w = unsafe { controller.i_w.get_values().first().copied() };
    }
    // Safety: reading messages on atomic model's input port at delta_ext
    if !unsafe { controller.i_q.is_empty() } {
        controller.q = unsafe { controller.i_q.get_values().first().copied() };
    }

    let (Some(q), Some(w)) = (controller.q, controller.w) else {
        return;
    };

    // 1. Error quaternion with respect to the reference
    let q_error = quaternion_error(q, controller.q_target);
    controller.q_error = Some(q_error);

    // 2. PD control law: imag() takes the vector part (x,y,z) of the quaternion
    let torque = Vec3(-controller.kp * q_error.0.imag() - controller.kd * w.0);

    // 3. Control torque saturation
    controller.torque = Some(torque.clamp(-controller.max_torque_rw, controller.max_torque_rw));

    // 4. Schedule an immediate output
    controller.sigma = controller.time;
}

pub fn lambda(controller: &Controller) {
    if let (Some(q_error), Some(torque)) = (controller.q_error, controller.torque) {
        // Safety: adding message on atomic model's output port at lambda
        unsafe { controller.o_q_error.add_value(q_error) };
        // Safety: adding message on atomic model's output port at lambda
        unsafe { controller.o_torque.add_value(torque) };
    }
}
