use nalgebra::{Quaternion as NalgebraQuaternion, Vector3};
use std::str::FromStr;

/// Three-dimensional vector used in orbital dynamics and attitude control.
///
/// Represents physical quantities such as angular velocity, torque or angular momentum.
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

impl std::fmt::Display for Vec3 {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let v = &self.0;
        write!(f, "({},{},{})", v.x, v.y, v.z)
    }
}

/// Parse error for `Vec3`.
#[derive(Debug, PartialEq, Eq)]
pub struct ParseVec3Error;

impl FromStr for Vec3 {
    type Err = ParseVec3Error;

    /// Converts a "(x,y,z)" string into a `Vec3`.
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let s = s.trim().trim_start_matches('(').trim_end_matches(')');
        let parts: Vec<_> = s.split(',').collect();
        if parts.len() != 3 {
            return Err(ParseVec3Error);
        }
        let x = parts[0].trim().parse::<f64>().map_err(|_| ParseVec3Error)?;
        let y = parts[1].trim().parse::<f64>().map_err(|_| ParseVec3Error)?;
        let z = parts[2].trim().parse::<f64>().map_err(|_| ParseVec3Error)?;
        Ok(Vec3(Vector3::new(x, y, z)))
    }
}

/// Quaternion used to represent the satellite attitude.
///
/// Relies on `nalgebra` for the mathematical computations.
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
}

impl Default for Quaternion {
    fn default() -> Self {
        Self::identity()
    }
}

impl std::fmt::Display for Quaternion {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let q = &self.0;
        write!(f, "(w: {}, x: {}, y: {}, z: {})", q.w, q.i, q.j, q.k)
    }
}

/// Parse error for `Quaternion`.
#[derive(Debug, PartialEq, Eq)]
pub struct ParseQuaternionError;

impl FromStr for Quaternion {
    type Err = ParseQuaternionError;

    /// Converts a "(w,x,y,z)" string into a `Quaternion`.
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let s = s.trim().trim_start_matches('(').trim_end_matches(')');
        let parts: Vec<_> = s.split(',').collect();
        if parts.len() != 4 {
            return Err(ParseQuaternionError);
        }
        let w = parts[0]
            .trim()
            .parse::<f64>()
            .map_err(|_| ParseQuaternionError)?;
        let x = parts[1]
            .trim()
            .parse::<f64>()
            .map_err(|_| ParseQuaternionError)?;
        let y = parts[2]
            .trim()
            .parse::<f64>()
            .map_err(|_| ParseQuaternionError)?;
        let z = parts[3]
            .trim()
            .parse::<f64>()
            .map_err(|_| ParseQuaternionError)?;
        Ok(Quaternion(NalgebraQuaternion::new(w, x, y, z)))
    }
}
