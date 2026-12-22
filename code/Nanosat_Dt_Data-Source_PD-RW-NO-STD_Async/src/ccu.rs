//! Ccu
//!
//! Control and Calibration Unit (CCU) of the DT data source: compares Y_DT with Y_PT, corrects the twin (X_DT), adjusts the sensor sampling (X_PT) and delivers the Y output.

use crate::types::{DataSource, DtUpdate, FusionConfig, Quaternion, Status, Vec3};

#[path = "ccu_imp.rs"]
mod ccu_imp;

pub struct CcuState {
    /// Time until the next internal event.
    pub sigma: f64,
    /// Fusion parameters.
    pub cfg: FusionConfig,
    /// Accumulated virtual time.
    pub t: f64,
    /// Last twin attitude, already corrected.
    pub q_dt: Option<Quaternion>,
    /// Last twin angular velocity, already corrected.
    pub w_dt: Option<Vec3>,
    /// Instant of the last PT reading.
    pub t_pt: Option<f64>,
    /// Twin locked onto the PT: only then are outlier readings discarded.
    pub locked: bool,
    /// Consecutive discarded readings.
    pub n_rejected: u32,
    /// Total discarded readings.
    pub n_gated: u32,
    /// Consecutive readings in which the twin was accurate.
    pub calm: u32,
    /// Sampling period requested from the PT [s].
    pub period_s: f64,
    /// Current origin of Y.
    pub src: DataSource,
    /// Residual of the last PT reading [°].
    pub residual_deg: f64,
    /// Yaw of the last PT reading [°].
    pub yaw_pt_deg: f64,
    /// Y pending to be emitted.
    pub out_y: bool,
    /// X_DT pending to be emitted.
    pub out_x_dt: Option<DtUpdate>,
    /// X_PT pending to be emitted.
    pub out_x_pt: Option<f64>,
}

impl CcuState {
    pub fn new(cfg: FusionConfig) -> Self {
        Self {
            // Passive until the first event arrives
            sigma: f64::INFINITY,
            cfg,
            t: 0.0,
            q_dt: None,
            w_dt: None,
            t_pt: None,
            locked: false,
            n_rejected: 0,
            n_gated: 0,
            calm: 0,
            period_s: cfg.period_fast_s,
            src: DataSource::DtOnly,
            residual_deg: 0.0,
            yaw_pt_deg: f64::NAN,
            out_y: false,
            out_x_dt: None,
            out_x_pt: None,
        }
    }
}

xdevs::component!(
    ident = Ccu,
    input = {
        i_q_dt<Quaternion>,
        i_w_dt<Vec3>,
        i_q_pt<Quaternion>,
        i_w_pt<Vec3>,
    },
    output = {
        o_x_dt<DtUpdate>,
        o_x_pt<f64>,
        o_q<Quaternion>,
        o_w<Vec3>,
        o_status<Status>,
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
