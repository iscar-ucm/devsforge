//! ImuSw
//!
//! Software twin of the IMU: rotational dynamics of the satellite (formerly SatelliteDynamics).

use crate::types::{Quaternion, Vec3};
use nalgebra::Matrix3;

#[path = "imu_sw_imp.rs"]
mod imu_sw_imp;

pub struct ImuSwState {
    /// Time until the next integration.
    pub sigma: f64,
    /// Estimated angular velocity.
    pub w: Vec3,
    /// Estimated attitude.
    pub q: Quaternion,
    /// Angular velocity derivative.
    pub wdot: Vec3,
    /// Quaternion derivative.
    pub qdot: Quaternion,
    /// Wheel angular momentum (external input).
    pub h_rw: Option<Vec3>,
    /// Applied torque.
    pub torque: Option<Vec3>,
    /// Integration step (explicit Euler).
    pub h: f64,
    /// Satellite inertia.
    pub i_sat: Matrix3<f64>,
}

impl ImuSwState {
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

xdevs::component!(
    ident = ImuSw,
    input = {
        i_h_rw<Vec3>,
        i_torque<Vec3>,
    },
    output = {
        o_w<Vec3>,
        o_q<Quaternion>,
    },
    state = ImuSwState,
);

impl xdevs::Atomic for ImuSw {
    fn delta_int(state: &mut Self::State) {
        imu_sw_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        imu_sw_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        imu_sw_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
