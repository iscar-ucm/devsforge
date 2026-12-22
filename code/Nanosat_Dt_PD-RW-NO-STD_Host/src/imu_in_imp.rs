//! User code of the Input Handler `imu_in`: DEVSForge only overwrites it if confirmed.

#![allow(unused_variables)]

use super::ImuInMsg;
use crate::types::{Quaternion, Vec3};
use nalgebra::Vector3;

/// Converts a `t,qw,qx,qy,qz,wx,wy,wz` row (w in rad/s) into `(t, batch)`.
/// Root ports: `i_q: Quaternion`, `i_w: Vec3`. Returns `None` if the row is invalid.
pub fn parse_row(fields: &[&str]) -> Option<(f64, ImuInMsg)> {
    let v: Vec<f64> = fields.iter().map(|f| f.parse().ok()).collect::<Option<_>>()?;
    if v.len() != 8 {
        return None;
    }
    let msg = ImuInMsg {
        i_q: Some(Quaternion(nalgebra::Quaternion::new(v[1], v[2], v[3], v[4]))),
        i_w: Some(Vec3(Vector3::new(v[5], v[6], v[7]))),
    };
    Some((v[0], msg))
}
