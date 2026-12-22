use core::f64::consts::PI;
use libm::atan2;
use nalgebra::{Quaternion as NalgebraQuaternion, UnitQuaternion, Vector3};

/// Simple wrapper for a 3D vector (f64): angular velocity (rad/s) or rotation vector (rad).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Vec3(pub Vector3<f64>);

/// Wrapper for attitude quaternions.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Quaternion(pub NalgebraQuaternion<f64>);

impl Quaternion {
    /// Identity quaternion (no rotation).
    pub fn identity() -> Self {
        Quaternion(NalgebraQuaternion::identity())
    }

    /// Quaternion normalisation.
    pub fn normalize(self) -> Self {
        Quaternion(self.0.normalize())
    }

    /// Error quaternion: `q_error = q_current * conjugate(q_target)`.
    pub fn error(q_current: Quaternion, q_target: Quaternion) -> Quaternion {
        Quaternion(q_current.0 * q_target.0.conjugate())
    }

    /// Yaw (rotation about z) in degrees, in the range [-180, 180].
    pub fn yaw_deg(self) -> f64 {
        let q = self.0;
        let siny_cosp = 2.0 * (q.w * q.k + q.i * q.j);
        let cosy_cosp = 1.0 - 2.0 * (q.j * q.j + q.k * q.k);
        atan2(siny_cosp, cosy_cosp) * (180.0 / PI)
    }

    /// Rotation vector (axis times angle, in rad) along the shortest path.
    pub fn rotation_vector(self) -> Vec3 {
        let q = if self.0.w < 0.0 { -self.0 } else { self.0 };
        Vec3(UnitQuaternion::from_quaternion(q).scaled_axis())
    }

    /// Quaternion of the rotation described by a rotation vector (rad).
    pub fn from_rotation_vector(v: Vec3) -> Self {
        Quaternion(UnitQuaternion::from_scaled_axis(v.0).into_inner())
    }
}

/// `X_DT^µ`: incremental correction that the CCU sends to the twin.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DtUpdate {
    /// Rotation composed with the twin attitude (rad, inertial frame).
    pub dtheta: Vec3,
    /// Increment of the twin angular velocity (rad/s).
    pub dw: Vec3,
}

/// Origin of the CCU output `Y`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DataSource {
    /// No PT readings (or they were lost): `Y` is the twin alone.
    DtOnly,
    /// The PT responds but the twin has not converged to it yet.
    Acquiring,
    /// Twin and PT locked: `Y` is the twin corrected with each reading.
    Fused,
    /// The last PT reading was discarded as an outlier.
    Gated,
}

/// Fusion state accompanying each `Y`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Status {
    pub src: DataSource,
    /// Attitude difference between the last PT reading and the twin prediction [°].
    pub residual_deg: f64,
    /// Yaw of the last PT reading [°] (NaN if there is none yet).
    pub yaw_pt_deg: f64,
    /// PT readings discarded so far.
    pub n_gated: u32,
    /// Time since the last PT reading [s].
    pub pt_age_s: f64,
    /// Sampling period the CCU requests from the PT [s].
    pub period_s: f64,
}

/// CCU fusion parameters.
#[derive(Debug, Clone, Copy)]
pub struct FusionConfig {
    /// Fraction of the attitude residual corrected on each PT reading.
    pub alpha: f64,
    /// Fraction of the angular velocity difference corrected on each reading.
    pub k_w: f64,
    /// Residual above which a reading is discarded [°].
    pub gate_deg: f64,
    /// Residual below which the twin is considered locked [°].
    pub lock_deg: f64,
    /// Consecutive discards after which the twin locks on again.
    pub resync_n: u32,
    /// PT silence after which only the twin is used [s].
    pub hold_s: f64,
    /// Fast and slow sampling periods requested from the PT [s].
    pub period_fast_s: f64,
    pub period_slow_s: f64,
    /// Residual below which the twin is accurate (allows slow sampling) [°].
    pub calm_deg: f64,
    /// Angular velocity below which the sensor is considered still [°/s]: while moving
    /// the twin extrapolates and a velocity change would go unnoticed until the next reading.
    pub calm_w_dps: f64,
    /// Residual above which fast sampling resumes [°].
    pub busy_deg: f64,
    /// Consecutive accurate readings before requesting the slow period.
    pub calm_n: u32,
}
