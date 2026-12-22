use crate::satellite_dynamics::SatelliteDynamics;
use crate::types::{Quaternion, Vec3};
use nalgebra::Matrix3;

/// Computes the system derivatives: rigid-body rotational dynamics (Euler
/// equations) and quaternion kinematics.
fn compute_derivatives(satellite_dynamics: &mut SatelliteDynamics) {
    let (Some(h_rw), Some(torque)) = (satellite_dynamics.h_rw, satellite_dynamics.torque) else {
        return;
    };

    let w = satellite_dynamics.w.0;
    // Skew-symmetric matrix equivalent to the cross product w x (.)
    let w_skew = Matrix3::new(0., -w.z, w.y, w.z, 0., -w.x, -w.y, w.x, 0.);
    // Pure angular velocity quaternion for the kinematics
    let omega_q = nalgebra::Quaternion::new(0.0, w.x, w.y, w.z);

    let h_total = satellite_dynamics.i_sat * w + h_rw.0;
    if let Some(i_inv) = satellite_dynamics.i_sat.try_inverse() {
        satellite_dynamics.wdot = Vec3(i_inv * (torque.0 - w_skew * h_total));
    }
    satellite_dynamics.qdot = Quaternion(0.5 * satellite_dynamics.q.0 * omega_q);
}

/// Integrates the system state using explicit Euler.
fn compute_next_state(satellite_dynamics: &mut SatelliteDynamics, h: f64) {
    satellite_dynamics.w = Vec3(satellite_dynamics.w.0 + h * satellite_dynamics.wdot.0);
    satellite_dynamics.q = Quaternion(satellite_dynamics.q.0 + h * satellite_dynamics.qdot.0).normalize();
}

/// Advances the dynamics by one integration step and schedules the next output.
pub fn delta_int(satellite_dynamics: &mut SatelliteDynamics) {
    if satellite_dynamics.h_rw.is_some() && satellite_dynamics.torque.is_some() {
        let h = satellite_dynamics.h;
        compute_derivatives(satellite_dynamics);
        compute_next_state(satellite_dynamics, h);
    }
    satellite_dynamics.sigma = satellite_dynamics.h;
}

/// Stores the received wheel angular momentum and torque.
pub fn delta_ext(satellite_dynamics: &mut SatelliteDynamics, e: f64) {
    satellite_dynamics.sigma -= e;
    // Safety: reading messages on atomic model's input port at delta_ext
    if !unsafe { satellite_dynamics.i_h_rw.is_empty() } {
        satellite_dynamics.h_rw = unsafe { satellite_dynamics.i_h_rw.get_values().first().copied() };
    }
    // Safety: reading messages on atomic model's input port at delta_ext
    if !unsafe { satellite_dynamics.i_torque.is_empty() } {
        satellite_dynamics.torque = unsafe { satellite_dynamics.i_torque.get_values().first().copied() };
    }
}

/// Emits the current attitude and angular velocity of the satellite.
pub fn lambda(satellite_dynamics: &SatelliteDynamics) {
    // Safety: adding message on atomic model's output port at lambda
    unsafe { satellite_dynamics.o_q.add_value(satellite_dynamics.q) };
    // Safety: adding message on atomic model's output port at lambda
    unsafe { satellite_dynamics.o_w.add_value(satellite_dynamics.w) };
}
