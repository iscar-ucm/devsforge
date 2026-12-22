use core::f64::consts::PI;
use libm::atan2;
use nalgebra::{Quaternion as NalgebraQuaternion, UnitQuaternion, Vector3};

/// Simple wrapper for a 3D vector (f64).
///
/// Used for angular velocity (ω), torque (τ), angular momentum (h) and PWM per wheel.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Vec3(pub Vector3<f64>);

impl Vec3 {
    /// Clamps each vector component between a minimum and a maximum.
    pub fn clamp(&self, min: f64, max: f64) -> Self {
        let v = &self.0;
        Vec3(Vector3::new(
            v.x.clamp(min, max),
            v.y.clamp(min, max),
            v.z.clamp(min, max),
        ))
    }

    /// Vector with all three components equal.
    pub fn splat(value: f64) -> Self {
        Vec3(Vector3::new(value, value, value))
    }

    /// Returns a zero vector (0,0,0).
    pub fn zeros() -> Self {
        Vec3(Vector3::zeros())
    }
}

impl Default for Vec3 {
    fn default() -> Self {
        Self::zeros()
    }
}

/// Wrapper for attitude quaternions.
///
/// Represents the 3D orientation of the satellite.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Quaternion(pub NalgebraQuaternion<f64>);

impl Quaternion {
    /// Identity quaternion (no rotation).
    pub fn identity() -> Self {
        Quaternion(NalgebraQuaternion::identity())
    }

    /// Quaternion normalization.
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

    /// Quaternion of a rotation of `yaw_deg` degrees about z.
    pub fn from_yaw_deg(yaw_deg: f64) -> Self {
        let uq = UnitQuaternion::from_axis_angle(&Vector3::z_axis(), yaw_deg.to_radians());
        Quaternion(uq.into_inner())
    }
}

impl Default for Quaternion {
    fn default() -> Self {
        Self::identity()
    }
}

/// Feedback source that the CCU delivers to the controller.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FeedbackSource {
    /// Real IMU measurements (root ports `i_q`, `i_w`).
    Hardware,
    /// State estimated by the `ImuSw` software twin.
    Simulation,
}
