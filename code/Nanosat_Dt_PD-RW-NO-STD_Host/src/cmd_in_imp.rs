//! User code of the Input Handler `cmd_in`: DEVSForge only overwrites it if confirmed.

#![allow(unused_variables)]

use super::CmdInMsg;
use crate::types::{Quaternion, Vec3};

/// Converts a `t,yaw_target_deg,kp,kd,pwm` row into `(t, batch)`; an empty cell
/// sends nothing to its port (the model keeps the previous value).
/// Root ports: `i_q_target: Quaternion`, `i_kp: f64`, `i_kd: f64`, `i_pwm: Vec3`. Returns `None` if the row is invalid.
pub fn parse_row(fields: &[&str]) -> Option<(f64, CmdInMsg)> {
    if fields.len() != 5 {
        return None;
    }
    let cell = |i: usize| -> Option<Option<f64>> {
        match fields[i] {
            "" => Some(None),
            text => text.parse().ok().map(Some),
        }
    };
    let t = cell(0)??;
    let msg = CmdInMsg {
        i_q_target: cell(1)?.map(Quaternion::from_yaw_deg),
        i_kp: cell(2)?,
        i_kd: cell(3)?,
        i_pwm: cell(4)?.map(Vec3::splat),
    };
    Some((t, msg))
}
