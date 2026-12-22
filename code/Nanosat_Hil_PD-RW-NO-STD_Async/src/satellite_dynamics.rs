use crate::types::{Quaternion, Vec3};
use nalgebra::Matrix3;
use xdevs::*;

#[path = "satellite_dynamics_imp.rs"]
mod satellite_dynamics_imp;

/// Dynamic state of the satellite (rigid body + reaction wheels).
///
/// Models the 3D rotational dynamics, the quaternion kinematics and the
/// coupling with the angular momentum of the wheels.
pub struct SatelliteDynamicsState {
    /// Time until the next integration.
    pub sigma: f64,
    /// Current angular velocity.
    pub w: Vec3,
    /// Current attitude.
    pub q: Quaternion,
    /// Angular velocity derivative.
    pub wdot: Vec3,
    /// Quaternion derivative.
    pub qdot: Quaternion,
    /// Angular momentum of the wheels (external input).
    pub h_rw: Option<Vec3>,
    /// Applied torque.
    pub torque: Option<Vec3>,
    /// Integration step (explicit Euler).
    pub h: f64,
    /// Satellite inertia.
    pub i_sat: Matrix3<f64>,
}

impl SatelliteDynamicsState {
    pub fn new(time: f64, w0: Vec3, q0: Quaternion, h: f64, i_sat: Matrix3<f64>) -> Self {
        Self {
            // Publishes the initial state immediately and starts the loop
            sigma: time,
            w: w0,
            q: q0,
            wdot: Vec3::zeros(),
            qdot: Quaternion::identity(),
            h_rw: None,
            torque: None,
            h,
            i_sat,
        }
    }
}

component! {
    ident = SatelliteDynamics,
    input = {
        i_h_rw<Vec3>,
        i_torque<Vec3>,
    },
    output = {
        o_w<Vec3>,
        o_q<Quaternion>,
    },
    state = SatelliteDynamicsState
}

impl Atomic for SatelliteDynamics {
    fn delta_int(state: &mut Self::State) {
        satellite_dynamics_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        satellite_dynamics_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        satellite_dynamics_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
