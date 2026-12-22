//! User code of the Output Handler `telemetry_out`: DEVSForge only overwrites it if confirmed.

#![allow(unused_variables)]

use crate::types::{Quaternion, Vec3};

/// `o_q_error` columns in the CSV, after `t_rt`.
pub const HEADER_O_Q_ERROR: &str = "qw,qx,qy,qz,yaw_err_deg";

/// Formats an `o_q_error` value with the `HEADER_O_Q_ERROR` columns.
pub fn format_o_q_error(value: &Quaternion) -> String {
    let q = value.0;
    format!("{:.6},{:.6},{:.6},{:.6},{:.3}", q.w, q.i, q.j, q.k, value.yaw_deg())
}

/// `o_torque` columns in the CSV, after `t_rt`.
pub const HEADER_O_TORQUE: &str = "tx,ty,tz";

/// Formats an `o_torque` value with the `HEADER_O_TORQUE` columns.
pub fn format_o_torque(value: &Vec3) -> String {
    format!("{:.6e},{:.6e},{:.6e}", value.0.x, value.0.y, value.0.z)
}
