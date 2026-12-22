use nalgebra::{Quaternion as NalgebraQuaternion, Vector3};

/// Simple wrapper for a 3D vector (f64).
///
/// Used for angular velocity (ω), torque (τ) and angular momentum (h).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Vec3(pub Vector3<f64>);

impl Vec3 {
    /// Clamps each component of the vector between a minimum and a maximum.
    pub fn clamp(&self, min: f64, max: f64) -> Self {
        let v = &self.0;
        Vec3(Vector3::new(
            v.x.clamp(min, max),
            v.y.clamp(min, max),
            v.z.clamp(min, max),
        ))
    }

    /// Returns the zero vector (0,0,0).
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

    /// Normalizes the quaternion.
    pub fn normalize(self) -> Self {
        Quaternion(self.0.normalize())
    }
}

impl Default for Quaternion {
    fn default() -> Self {
        Self::identity()
    }
}
