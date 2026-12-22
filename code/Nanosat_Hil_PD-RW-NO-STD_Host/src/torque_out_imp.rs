//! User code of the Output Handler `torque_out`: DEVSForge only overwrites it if confirmed.

use crate::types::Vec3;

/// Columns of `o_torque` in the CSV, after `t_rt`.
pub const HEADER_O_TORQUE: &str = "tx,ty,tz";

/// Formats an `o_torque` value with the columns of `HEADER_O_TORQUE`.
pub fn format_o_torque(torque: &Vec3) -> String {
    format!("{:.6e},{:.6e},{:.6e}", torque.0.x, torque.0.y, torque.0.z)
}
