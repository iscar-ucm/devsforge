//! ImuDt
//!
//! Digital twin (DT) of the BNO055: propagates the sensor attitude and angular velocity and accepts corrections from the CCU.

use crate::types::{DtUpdate, Quaternion, Vec3};

#[path = "imu_dt_imp.rs"]
mod imu_dt_imp;

pub struct ImuDtState {
    /// Time until the next propagation step.
    pub sigma: f64,
    /// Twin attitude.
    pub q: Quaternion,
    /// Twin angular velocity (sensor frame).
    pub w: Vec3,
    /// Propagation step.
    pub h: f64,
}

impl ImuDtState {
    pub fn new(time: f64, w0: Vec3, q0: Quaternion, h: f64) -> Self {
        Self {
            // Publishes the initial state immediately and starts the loop
            sigma: time,
            q: q0,
            w: w0,
            h,
        }
    }
}

xdevs::component!(
    ident = ImuDt,
    input = {
        i_x_dt<DtUpdate>,
    },
    output = {
        o_q<Quaternion>,
        o_w<Vec3>,
    },
    state = ImuDtState,
);

impl xdevs::Atomic for ImuDt {
    fn delta_int(state: &mut Self::State) {
        imu_dt_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        imu_dt_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        imu_dt_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
