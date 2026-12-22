//! Ccu
//!
//! Control and Calibration Unit (CCU): feeds the controller with either the real IMU (Hardware) or the ImuSw twin (Simulation).

use crate::types::{FeedbackSource, Quaternion, Vec3};

#[path = "ccu_imp.rs"]
mod ccu_imp;

pub struct CcuState {
    /// Time until the next internal event.
    pub sigma: f64,
    /// Control period.
    pub time: f64,
    /// Selected feedback source.
    pub source: FeedbackSource,
    /// Angular velocity pending to be forwarded.
    pub w: Option<Vec3>,
    /// Attitude pending to be forwarded.
    pub q: Option<Quaternion>,
}

impl CcuState {
    pub fn new(time: f64, source: FeedbackSource) -> Self {
        Self {
            // Passive until attitude and angular velocity arrive from the selected source
            sigma: f64::INFINITY,
            time,
            source,
            w: None,
            q: None,
        }
    }
}

xdevs::component!(
    ident = Ccu,
    input = {
        i_q_hw<Quaternion>,
        i_w_hw<Vec3>,
        i_q_sw<Quaternion>,
        i_w_sw<Vec3>,
    },
    output = {
        o_w<Vec3>,
        o_q<Quaternion>,
    },
    state = CcuState,
);

impl xdevs::Atomic for Ccu {
    fn delta_int(state: &mut Self::State) {
        ccu_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        ccu_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        ccu_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
