//! User code of the Output Handler `motor_out`: DEVSForge only overwrites it if confirmed.

#![allow(unused_variables)]

use crate::types::Vec3;

/// `o_pwm` columns in the CSV, after `t_rt`.
pub const HEADER_O_PWM: &str = "pwm_x,pwm_y,pwm_z";

/// Formats an `o_pwm` value with the `HEADER_O_PWM` columns.
pub fn format_o_pwm(value: &Vec3) -> String {
    format!("{:.3},{:.3},{:.3}", value.0.x, value.0.y, value.0.z)
}
